import http from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { controllerPath } from "@mercuryworkshop/scramjet-controller/path";
import net from "node:net";
import { WebSocketServer } from "ws";
import { isBlockedAddress, resolveAndCheck } from "./netguard.js";
import { handleLearny, LEARNY_UPSTREAM } from "./learny.js";
import { handleSounds } from "./sounds.js";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const ORIGIN = "https://cdn.jsdelivr.net";
// epoxy-transport has no path export; its CJS entry sits in the same dist folder as the ESM build.
const epoxyPath = path.dirname(require.resolve("@mercuryworkshop/epoxy-transport"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".map": "application/json" };
// Order matters: the catch-all "/" mount must stay last. Paths here match Scramjet controller defaults.
const MOUNTS = [["/scramjet/", scramjetPath], ["/controller/", controllerPath], ["/epoxy/", epoxyPath], ["/", path.join(here, "public")]];

// Wisp hardening. Wisp already refuses private/loopback/link-local/CGNAT/reserved targets by IP after DNS;
// we turn that on explicitly, disable UDP, and route every DNS lookup through netguard so the address
// that gets checked is the exact address that gets connected to (no rebinding gap).
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;
wisp.options.allow_udp_streams = false;
wisp.options.stream_limit_per_host = 50;
wisp.options.stream_limit_total = 400;
// Public proxy: web ports only, so it can't relay mail spam or reach other services.
wisp.options.port_whitelist = [80, 443];
// wisp tests each hostname_blacklist entry with entry.test(hostname); a duck-typed entry lets netguard
// vet literal-IP targets too (this covers ranges wisp's own list lacks, such as NAT64 64:ff9b::/96).
// Ad networks: their full-page ads and "ad recovery" scripts break pages through the proxy (grey vignettes,
// scrambled stylesheets), so the proxy refuses them like an ad blocker would.
export const AD_HOSTS = /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|adservice\.google\.com|googletagservices\.com|html-load\.cc|html-load\.com|content-loader\.com|amazon-adsystem\.com|adnxs\.com|pubmatic\.com|rubiconproject\.com|criteo\.com|criteo\.net|taboola\.com|outbrain\.com|id5-sync\.com|confiant-integrations\.net|casalemedia\.com|openx\.net|3lift\.com|sharethrough\.com|adsrvr\.org|moatads\.com|fuseplatform\.net|ezoic\.net|ezojs\.com|media\.net|smartadserver\.com|yieldmo\.com|33across\.com|gumgum\.com|teads\.tv|sovrn\.com|lijit\.com|indexww\.com|bidswitch\.net|adform\.net|quantserve\.com|scorecardresearch\.com)$/i;
wisp.options.hostname_blacklist = [{ test: (host) => net.isIP(host) !== 0 && isBlockedAddress(host) }, { test: (host) => AD_HOSTS.test(host) }];
wisp.options.dns_method = async (host) => {
  const r = await resolveAndCheck(host);
  if (!r.ok) throw new Error(`blocked or unresolvable host: ${host}`);
  return r.address;
};

async function serveStatic(req, res) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { pathname = null; }
  if (pathname !== null && !pathname.includes("\0") && !pathname.includes("\\")) {
    for (const [prefix, dir] of MOUNTS) {
      if (!pathname.startsWith(prefix)) continue;
      const rel = pathname.slice(prefix.length) || "index.html";
      const root = path.resolve(dir);
      const file = path.resolve(root, rel);
      if (!file.startsWith(root + path.sep)) break;
      try {
        const body = await readFile(file);
        const headers = { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
        if (prefix === "/" && rel === "index.html") headers["Content-Security-Policy"] = `frame-ancestors ${ORIGIN}`;
        if (prefix === "/" && rel === "sw.js") headers["Service-Worker-Allowed"] = "/";
        res.writeHead(200, headers).end(body);
        return;
      } catch { /* fall through to the next mount */ }
    }
  }
  res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
}

// Letters, digits, hyphens and dots; max 253 chars; at least one dot; no empty, leading-hyphen or hyphen-trailing labels.
const HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
export function isValidFaviconHost(host) { return typeof host === "string" && HOST_RE.test(host); }
const FAVICON_MAX = 100 * 1024;

// GET /favicon?host=<hostname>: fetches DuckDuckGo's icon server-side so the browser never contacts a third party.
async function serveFavicon(req, res) {
  const host = new URL(req.url, "http://x").searchParams.get("host");
  const notFound = () => res.writeHead(404, { "Content-Type": "text/plain", "Access-Control-Allow-Origin": ORIGIN }).end("Not found");
  if (!isValidFaviconHost(host)) return notFound();
  try {
    // No cookies or credentials are sent, and none of the caller's headers are forwarded.
    const up = await fetch(`https://icons.duckduckgo.com/ip3/${host.toLowerCase()}.ico`, { signal: AbortSignal.timeout(5000), headers: { "User-Agent": "stxry-proxy" }, credentials: "omit" });
    const type = up.headers.get("content-type") ?? "";
    if (!up.ok || !/^image\//i.test(type) || !up.body) return notFound();
    const chunks = []; let total = 0;
    for await (const c of up.body) {
      total += c.length;
      if (total > FAVICON_MAX) { up.body.cancel?.().catch(() => {}); return notFound(); }
      chunks.push(c);
    }
    res.writeHead(200, { "Content-Type": type, "Cache-Control": "public, max-age=86400", "Access-Control-Allow-Origin": ORIGIN, "X-Content-Type-Options": "nosniff" }).end(Buffer.concat(chunks));
  } catch { notFound(); }
}

const DEFAULT_HOSTS = "proxy.learnyai.net,proxy2.learnyai.net";

// The Wisp socket is only usable from this proxy's own frame page. Cloudflare Access is cookie based, so
// without this check any page in a signed-in browser could open a cross-site WebSocket and relay through us.
export function isAllowedWispOrigin(req, listenPort, publicHosts) {
  const origin = req.headers.origin;
  const host = String(req.headers.host ?? "").toLowerCase();
  if (!origin || !host) return false;
  if (publicHosts.includes(host)) return origin === `https://${host}`;
  if (host === `127.0.0.1:${listenPort}` || host === `localhost:${listenPort}`) return origin === `http://${host}`;
  return false;
}

// Per-visitor caps. cloudflared reaches us on 127.0.0.1, so CF-Connecting-IP is the visitor's address.
export const CLIENT_LIMITS = { sockets: 8, perMinute: 40 };
export function createClientGate({ sockets = CLIENT_LIMITS.sockets, perMinute = CLIENT_LIMITS.perMinute, now = () => Date.now() } = {}) {
  const open = new Map(), recent = new Map();
  return {
    take(ip) {
      const t = now(), list = (recent.get(ip) ?? []).filter((x) => t - x < 60_000);
      if ((open.get(ip) ?? 0) >= sockets || list.length >= perMinute) { recent.set(ip, list); return false; }
      list.push(t); recent.set(ip, list); open.set(ip, (open.get(ip) ?? 0) + 1);
      return true;
    },
    release(ip) { const n = (open.get(ip) ?? 1) - 1; if (n <= 0) open.delete(ip); else open.set(ip, n); },
    count(ip) { return open.get(ip) ?? 0; },
  };
}
export function clientIp(req) { return String(req.headers["cf-connecting-ip"] || req.socket.remoteAddress || "?"); }

export function createServer({ port = 8730, name = "home", quiet = false, hosts = process.env.STXRY_HOSTS ?? DEFAULT_HOSTS, learnyUpstream = LEARNY_UPSTREAM } = {}) {
  const publicHosts = (Array.isArray(hosts) ? hosts : String(hosts).split(",")).map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (quiet) logging.set_level(logging.NONE);
  const srv = http.createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Credentials": "true" });
      return res.end(JSON.stringify({ ok: true, name, version: "1" }));
    }
    if (req.url.startsWith("/favicon?")) return serveFavicon(req, res);
    // Soundboard for stxry://effects: myinstants lists and mp3s, see sounds.js.
    if (req.url === "/sounds" || req.url.startsWith("/sounds?") || req.url.startsWith("/sound?")) return void handleSounds(req, res, { origin: ORIGIN }).catch(() => { if (!res.headersSent) res.writeHead(500).end(); });
    // Learny AI relay: an allowlist of three endpoints, see learny.js.
    if (req.url.startsWith("/learny/")) return void handleLearny(req, res, { upstream: learnyUpstream }).catch(() => { if (!res.headersSent) res.writeHead(500).end(); });
    serveStatic(req, res);
  });
  // Handshake-only liveness probe used by the client's server picker. It completes the upgrade and closes
  // at once; it never reaches wisp.routeRequest, so no streams can be opened through it.
  const wispPing = new WebSocketServer({ noServer: true, maxPayload: 16 });
  const gate = createClientGate();
  srv.on("upgrade", (req, socket, head) => {
    if (req.url.startsWith("/wisp-ping/")) {
      const ok = req.headers.origin === ORIGIN || isAllowedWispOrigin(req, srv.address().port, publicHosts);
      if (!ok) return socket.destroy();
      return wispPing.handleUpgrade(req, socket, head, (ws) => {
        ws.on("error", () => {}); // a malformed frame from the client must not crash the process
        ws.close(1000);
      });
    }
    if (!req.url.startsWith("/wisp/") || !isAllowedWispOrigin(req, srv.address().port, publicHosts)) return socket.destroy();
    const ip = clientIp(req);
    if (!gate.take(ip)) return socket.destroy();
    socket.once("close", () => gate.release(ip));
    wisp.routeRequest(req, socket, head);
  });
  return new Promise((resolve) => srv.listen(port, "127.0.0.1", () => resolve(srv)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await createServer({ port: Number(process.env.PORT ?? 8730), name: process.env.STXRY_NAME ?? "home" });
  console.log(`stxry proxy on http://127.0.0.1:${s.address().port}`);
}
