// @vitest-environment node
import { test, expect, beforeAll, afterAll } from "vitest";
import net from "node:net";
import { createServer, isValidFaviconHost } from "./server.js";
import { client as wispClient } from "@mercuryworkshop/wisp-js/client";
import WebSocket from "ws";

let srv, base, OWN;

// wisp-js's client cannot set an Origin header, so subclass it to open the socket with one.
let nextOrigin = null;
class OriginConnection extends wispClient.ClientConnection {
  connect_ws() {
    this.ws = new WebSocket(this.wisp_url, this.wisp_version === 2 ? "wisp-v2" : undefined, nextOrigin === null ? {} : { origin: nextOrigin });
    this.ws.binaryType = "arraybuffer";
    this.connecting = true;
    this.ws.onmessage = (event) => { this.on_ws_msg(event); if (this.connected && this.connecting) { this.connecting = false; this.onopen(); } };
    this.ws.onclose = () => { this.cleanup(); this.onclose(); };
    this.ws.onerror = () => { this.cleanup(); this.onerror(); };
  }
}
function connect(origin) {
  nextOrigin = origin;
  return new OriginConnection(`ws://127.0.0.1:${srv.address().port}/wisp/`);
}


beforeAll(async () => { srv = await createServer({ port: 0, name: "test", quiet: true }); base = `http://127.0.0.1:${srv.address().port}`; OWN = base; });
afterAll(() => srv.close());

test("health", async () => {
  const r = await fetch(`${base}/health`);
  expect(r.status).toBe(200);
  expect(r.headers.get("cache-control")).toBe("no-store");
  expect(r.headers.get("access-control-allow-origin")).toBe("https://cdn.jsdelivr.net");
  expect(r.headers.get("access-control-allow-credentials")).toBe("true");
  expect(await r.json()).toEqual({ ok: true, name: "test", version: "1" });
});

test("frame page is locked to stxry", async () => {
  const r = await fetch(`${base}/`);
  expect(r.status).toBe(200);
  expect(r.headers.get("content-security-policy")).toContain("frame-ancestors https://cdn.jsdelivr.net");
  expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  expect(r.headers.get("referrer-policy")).toBe("no-referrer");
});

test("listens on loopback only", () => {
  expect(srv.address().address).toBe("127.0.0.1");
});

test("unknown paths 404", async () => {
  expect((await fetch(`${base}/../../etc/passwd`)).status).toBe(404);
});

test("encoded traversal 404s", async () => {
  for (const p of ["/%2e%2e/package.json", "/scramjet/%2e%2e/package.json", "/..%5cpackage.json", "/%00", "/scramjet/%2e%2e%2f%2e%2e%2fserver.js"]) {
    expect((await fetch(`${base}${p}`)).status, p).toBe(404);
  }
});

test("scramjet, controller and epoxy assets are served", async () => {
  for (const p of ["/scramjet/scramjet.js", "/controller/controller.api.js", "/controller/controller.sw.js", "/epoxy/index.mjs"]) {
    expect((await fetch(`${base}${p}`)).status, p).toBe(200);
  }
});

// Opens a Wisp stream through the real server to a loopback listener and
// reports the close reason plus whether the listener ever saw a connection.
async function wispTo(host) {
  let hit = false;
  const target = net.createServer((s) => { hit = true; s.destroy(); });
  await new Promise((r) => target.listen(0, "127.0.0.1", r));
  const conn = connect(OWN);
  await new Promise((resolve, reject) => { conn.onopen = resolve; conn.onerror = reject; });
  const stream = conn.create_stream(host, target.address().port);
  const reason = await new Promise((resolve) => { stream.onclose = resolve; });
  conn.close();
  await new Promise((r) => target.close(r));
  return { reason, hit };
}

const HOST_BLOCKED = 0x48;
test.each(["127.0.0.1", "localhost", "192.168.1.1", "10.1.2.3", "169.254.169.254", "100.64.0.1", "::1"])(
  "wisp refuses private target %s", async (host) => {
    const { reason, hit } = await wispTo(host);
    expect(hit).toBe(false);
    expect(reason).not.toBe(0x02);
    if (net.isIP(host) || host === "localhost") expect([HOST_BLOCKED, 0x03, 0x42]).toContain(reason);
  });

test("wisp does not offer UDP streams", async () => {
  const conn = connect(OWN);
  await new Promise((resolve, reject) => { conn.onopen = resolve; conn.onerror = reject; });
  expect(() => conn.create_stream("1.1.1.1", 53, "udp")).toThrow(/udp is not enabled/);
  conn.close();
});

function opens(origin) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.address().port}/wisp/`, origin === null ? {} : { origin });
    ws.on("open", () => { ws.close(); resolve(true); });
    ws.on("error", () => resolve(false));
  });
}
test("wisp upgrade: own origin accepted, foreign and missing origin refused", async () => {
  expect(await opens(OWN)).toBe(true);
  expect(await opens("https://evil.example")).toBe(false);
  expect(await opens("http://127.0.0.1:1")).toBe(false);
  expect(await opens(null)).toBe(false);
});

test("wisp refuses literal NAT64 targets", async () => {
  const conn = connect(OWN);
  await new Promise((resolve, reject) => { conn.onopen = resolve; conn.onerror = reject; });
  const stream = conn.create_stream("64:ff9b::7f00:1", 80);
  expect(await new Promise((resolve) => { stream.onclose = resolve; })).toBe(HOST_BLOCKED);
  conn.close();
});

function ping(path, origin) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.address().port}${path}`, origin === null ? {} : { origin });
    let opened = false;
    ws.on("open", () => { opened = true; });
    ws.on("close", (code) => resolve({ opened, code }));
    ws.on("error", () => resolve({ opened: false, code: null }));
  });
}
test("wisp-ping: cdn origin handshakes and closes cleanly", async () => {
  expect(await ping("/wisp-ping/", "https://cdn.jsdelivr.net")).toEqual({ opened: true, code: 1000 });
});
test("wisp-ping: foreign origin refused", async () => {
  expect(await ping("/wisp-ping/", "https://evil.example")).toEqual({ opened: false, code: null });
});
test("wisp: cdn origin is still refused (only wisp-ping accepts it)", async () => {
  expect(await opens("https://cdn.jsdelivr.net")).toBe(false);
});

// A client that sends an unmasked frame makes ws emit 'error'. Without a listener that crashes the process.
test("wisp-ping: an invalid frame does not take the proxy down", async () => {
  const port = srv.address().port;
  await new Promise((resolve, reject) => {
    const sock = net.connect(port, "127.0.0.1", () => {
      sock.write(
        "GET /wisp-ping/ HTTP/1.1\r\n" +
        `Host: 127.0.0.1:${port}\r\n` +
        "Origin: https://cdn.jsdelivr.net\r\n" +
        "Upgrade: websocket\r\nConnection: Upgrade\r\n" +
        "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n",
      );
    });
    let head = "";
    sock.on("data", (chunk) => {
      head += chunk.toString("latin1");
      if (!head.includes("\r\n\r\n")) return;
      sock.removeAllListeners("data");
      sock.write(Buffer.from([0x81, 0x01, 0x41])); // text frame, length 1, MASK bit clear
      sock.on("error", () => {});
      setTimeout(() => { sock.destroy(); resolve(); }, 100);
    });
    sock.on("error", reject);
  });
  const r = await fetch(`${base}/health`);
  expect(r.status).toBe(200);
});

test("favicon host validation", () => {
  for (const ok of ["youtube.com", "www.youtube.com", "a-b.example.co.uk", "x1.io", "WWW.Example.COM"]) expect(isValidFaviconHost(ok), ok).toBe(true);
  for (const bad of ["", "localhost", "a..b.com", "-a.com", "a-.com", "a.com/", "a.com:80", "a b.com", "a.com?x=1", "evil.com/../x", "a_b.com", "exa\u00e9mple.com", `${"a".repeat(64)}.com`, `${"a.".repeat(127)}com`, null, undefined, 5]) expect(isValidFaviconHost(bad), String(bad)).toBe(false);
});

test("favicon endpoint rejects bad hosts without touching the network", async () => {
  for (const q of ["", "?host=", "?host=localhost", "?host=a.com%2Fx", "?host=127.0.0.1%00.com"]) {
    const r = await fetch(`${base}/favicon${q || "?"}`);
    expect(r.status, q).toBe(404);
    expect(r.headers.get("access-control-allow-origin")).toBe("https://cdn.jsdelivr.net");
  }
});

import { createClientGate } from "./server.js";
test("client gate caps open sockets and new connections per minute", () => {
  let t = 0; const g = createClientGate({ sockets: 2, perMinute: 3, now: () => t });
  expect(g.take("a")).toBe(true); expect(g.take("a")).toBe(true); expect(g.take("a")).toBe(false);
  expect(g.take("b")).toBe(true);
  g.release("a"); expect(g.take("a")).toBe(true); g.release("a"); g.release("a"); g.release("a");
  expect(g.take("a")).toBe(false); // 3 per minute used
  t = 61_000; expect(g.take("a")).toBe(true);
});

import { AD_HOSTS } from "./server.js";
test("the ad blocklist matches ad networks and their subdomains, not ordinary sites", () => {
  for (const h of ["doubleclick.net", "securepubads.g.doubleclick.net", "pagead2.googlesyndication.com", "6.stg.html-load.cc", "s.amazon-adsystem.com"]) expect(AD_HOSTS.test(h), h).toBe(true);
  for (const h of ["www.voicy.network", "www.youtube.com", "google.com", "notdoubleclick.net.example.com", "media.netflix.com"]) expect(AD_HOSTS.test(h), h).toBe(false);
});
