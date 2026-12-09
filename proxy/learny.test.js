// @vitest-environment node
import { test, expect, beforeAll, afterAll, describe } from "vitest";
import http from "node:http";
import { createServer } from "./server.js";
import { validateAsk, validateCancel, isAllowedLearnyOrigin, ROUTES, MAX_MESSAGE } from "./learny.js";

const CDN = "https://cdn.jsdelivr.net";
let srv, base, fake, seen = [], streamClosed = null;

// A stand-in for Learny's Worker: records what reaches it and streams NDJSON slowly.
function startFake() {
  return new Promise((resolve) => {
    fake = http.createServer((req, res) => {
      let body = "";
      req.on("data", (c) => { body += c; });
      req.on("end", () => {
        seen.push({ method: req.method, url: req.url, headers: req.headers, body });
        if (req.url === "/api/status") return res.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
        if (req.url === "/api/inference/cancel") return res.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true,"cancelled":true}');
        if (req.url === "/api/ask-stream") {
          const msg = JSON.parse(body).message;
          res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8" });
          res.write('{"event":"ready"}\n');
          if (msg === "slow") {
            const t = setInterval(() => res.write('{"event":"heartbeat"}\n'), 20);
            res.on("close", () => { clearInterval(t); streamClosed?.(); });
            return;
          }
          res.write('{"event":"chunk","text":"Hel"}\n');
          res.end('{"event":"chunk","text":"lo"}\n{"event":"done","answer":"Hello"}\n');
          return;
        }
        res.writeHead(404).end();
      });
    });
    fake.listen(0, "127.0.0.1", resolve);
  });
}

beforeAll(async () => {
  await startFake();
  srv = await createServer({ port: 0, name: "test", quiet: true, learnyUpstream: `http://127.0.0.1:${fake.address().port}` });
  base = `http://127.0.0.1:${srv.address().port}`;
});
afterAll(() => { srv.close(); fake.close(); });

const post = (path, body, origin = CDN, extra = {}) => fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8", ...(origin ? { Origin: origin } : {}), ...extra }, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("validation", () => {
  test("ask: message required, trimmed, capped; only known fields forwarded", () => {
    expect(validateAsk({ message: "  hi  " })).toEqual({ body: { message: "hi" }, headers: {} });
    for (const bad of [null, [], "hi", {}, { message: "" }, { message: "   " }, { message: 5 }, { message: "x".repeat(MAX_MESSAGE + 1) }]) expect(validateAsk(bad), JSON.stringify(bad)?.slice(0, 40)).toBeNull();
    expect(validateAsk({ message: "x".repeat(MAX_MESSAGE) })).not.toBeNull();
    const ok = validateAsk({ message: "hi", sessionId: "abc_DEF-1", rateSession: "abcdefghijklmnop.sig-_x", requestId: "stxry-123456", timeZone: "America/New_York", chatId: "x", attachments: [1], Origin: "evil" });
    expect(ok.body).toEqual({ message: "hi", sessionId: "abc_DEF-1" });
    expect(ok.headers).toEqual({ "X-Learny-Session": "abc_DEF-1", "X-Learny-Rate-Session": "abcdefghijklmnop.sig-_x", "X-Learny-Request-Id": "stxry-123456", "X-Learny-Time-Zone": "America/New_York" });
  });
  test("ask: header-bound fields cannot smuggle CR/LF or odd characters", () => {
    for (const f of ["sessionId", "rateSession", "requestId", "timeZone"]) {
      expect(validateAsk({ message: "hi", [f]: "abcdefgh\r\nX-Evil: 1" }), f).toBeNull();
      expect(validateAsk({ message: "hi", [f]: 12345678 }), f).toBeNull();
    }
    expect(validateAsk({ message: "hi", requestId: "short" })).toBeNull();
    expect(validateAsk({ message: "hi", sessionId: "x".repeat(81) })).toBeNull();
  });
  test("cancel: requestId required", () => {
    expect(validateCancel({ requestId: "stxry-123456", rateSession: "a.b" })).toEqual({ body: { requestId: "stxry-123456" }, headers: { "X-Learny-Rate-Session": "a.b" } });
    expect(validateCancel({})).toBeNull();
    expect(validateCancel({ requestId: "bad id!" })).toBeNull();
  });
  test("origins: jsDelivr and loopback only", () => {
    for (const ok of [CDN, "http://127.0.0.1:8715", "http://localhost:3000", "http://127.0.0.1"]) expect(isAllowedLearnyOrigin(ok), ok).toBe(true);
    for (const bad of [undefined, "", "null", "https://evil.example", "https://cdn.jsdelivr.net.evil.example", "http://127.0.0.1.evil.example", "https://127.0.0.1:8715", "http://192.168.1.2"]) expect(isAllowedLearnyOrigin(bad), String(bad)).toBe(false);
  });
  test("allowlist is exactly three endpoints", () => {
    expect(Object.keys(ROUTES).sort()).toEqual(["/learny/ask-stream", "/learny/cancel", "/learny/status"]);
  });
});

describe("relay", () => {
  test("streams NDJSON through with CORS, and forwards no Origin, cookies or client headers", async () => {
    seen = [];
    const r = await post("/learny/ask-stream", { message: "hi", sessionId: "sess1", requestId: "stxry-abcdef12" }, CDN, { Cookie: "CF_Authorization=secret", "X-Forwarded-For": "1.2.3.4", Authorization: "Bearer x" });
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/x-ndjson; charset=utf-8");
    expect(r.headers.get("access-control-allow-origin")).toBe(CDN);
    expect(r.headers.get("access-control-allow-credentials")).toBe("true");
    expect(await r.text()).toBe('{"event":"ready"}\n{"event":"chunk","text":"Hel"}\n{"event":"chunk","text":"lo"}\n{"event":"done","answer":"Hello"}\n');
    const up = seen[0];
    expect(up.url).toBe("/api/ask-stream");
    expect(JSON.parse(up.body)).toEqual({ message: "hi", sessionId: "sess1" });
    expect(up.headers.origin).toBeUndefined();
    expect(up.headers.cookie).toBeUndefined();
    expect(up.headers.authorization).toBeUndefined();
    expect(up.headers["x-forwarded-for"]).toBeUndefined();
    expect(up.headers["user-agent"]).toBe("stxry-proxy");
    expect(up.headers["x-learny-session"]).toBe("sess1");
    expect(up.headers["x-learny-request-id"]).toBe("stxry-abcdef12");
  });
  test("aborts the upstream stream when the client disconnects", async () => {
    const closed = new Promise((r) => { streamClosed = r; });
    const ac = new AbortController();
    const r = await fetch(`${base}/learny/ask-stream`, { method: "POST", headers: { Origin: CDN }, body: JSON.stringify({ message: "slow" }), signal: ac.signal });
    const reader = r.body.getReader();
    await reader.read();
    ac.abort();
    await expect(Promise.race([closed.then(() => "closed"), new Promise((r) => setTimeout(() => r("open"), 3000))])).resolves.toBe("closed");
  });
  test("cancel and status are relayed", async () => {
    seen = [];
    const c = await post("/learny/cancel", { requestId: "stxry-abcdef12", rateSession: "r.s" });
    expect(await c.json()).toEqual({ ok: true, cancelled: true });
    expect(seen[0].headers["x-learny-rate-session"]).toBe("r.s");
    const s = await fetch(`${base}/learny/status`, { headers: { Origin: CDN } });
    expect(s.status).toBe(200);
    expect(await s.json()).toEqual({ ok: true });
  });
  test("refuses foreign or missing origins, unknown paths, wrong methods, bad and oversized bodies without contacting Learny", async () => {
    seen = [];
    expect((await post("/learny/ask-stream", { message: "hi" }, "https://evil.example")).status).toBe(403);
    expect((await post("/learny/ask-stream", { message: "hi" }, null)).status).toBe(403);
    expect((await post("/learny/../api/accounts/sign-in", { message: "hi" })).status).toBe(404);
    expect((await post("/learny/accounts/sign-in", { message: "hi" })).status).toBe(404);
    expect((await post("/learny/api/ask-stream", { message: "hi" })).status).toBe(404);
    expect((await fetch(`${base}/learny/ask-stream`, { headers: { Origin: CDN } })).status).toBe(405);
    expect((await post("/learny/status", {})).status).toBe(405);
    expect((await post("/learny/ask-stream", "not json")).status).toBe(400);
    expect((await post("/learny/ask-stream", { message: "" })).status).toBe(400);
    expect((await post("/learny/ask-stream?u=https://evil.example", { message: "hi" })).status).toBe(400);
    expect((await post("/learny/ask-stream", { message: "hi", pad: "x".repeat(70 * 1024) })).status).toBe(413);
    expect(seen).toEqual([]);
  });
  test("OPTIONS preflight for the allowed origin", async () => {
    const r = await fetch(`${base}/learny/ask-stream`, { method: "OPTIONS", headers: { Origin: CDN, "Access-Control-Request-Method": "POST" } });
    expect(r.status).toBe(204);
    expect(r.headers.get("access-control-allow-origin")).toBe(CDN);
    expect(r.headers.get("access-control-allow-methods")).toContain("POST");
    const bad = await fetch(`${base}/learny/ask-stream`, { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
    expect(bad.status).toBe(403);
    expect(bad.headers.get("access-control-allow-origin")).toBeNull();
  });
});
