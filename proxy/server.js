import http from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { server as wisp, logging } from "@mercuryworkshop/wisp-js/server";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { controllerPath } from "@mercuryworkshop/scramjet-controller/path";
import { resolveAndCheck } from "./netguard.js";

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

export function createServer({ port = 8730, name = "home", quiet = false } = {}) {
  if (quiet) logging.set_level(logging.NONE);
  const srv = http.createServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Credentials": "true" });
      return res.end(JSON.stringify({ ok: true, name, version: "1" }));
    }
    serveStatic(req, res);
  });
  srv.on("upgrade", (req, socket, head) => {
    if (!req.url.startsWith("/wisp/")) return socket.destroy();
    wisp.routeRequest(req, socket, head);
  });
  return new Promise((resolve) => srv.listen(port, "127.0.0.1", () => resolve(srv)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await createServer({ port: Number(process.env.PORT ?? 8730), name: process.env.STXRY_NAME ?? "home" });
  console.log(`stxry proxy on http://127.0.0.1:${s.address().port}`);
}
