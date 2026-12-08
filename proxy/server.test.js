// @vitest-environment node
import { test, expect, beforeAll, afterAll } from "vitest";
import net from "node:net";
import { createServer } from "./server.js";
import { client as wispClient } from "@mercuryworkshop/wisp-js/client";

let srv, base;
beforeAll(async () => { srv = await createServer({ port: 0, name: "test", quiet: true }); base = `http://127.0.0.1:${srv.address().port}`; });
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
  const conn = new wispClient.ClientConnection(`ws://127.0.0.1:${srv.address().port}/wisp/`);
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
  const conn = new wispClient.ClientConnection(`ws://127.0.0.1:${srv.address().port}/wisp/`);
  await new Promise((resolve, reject) => { conn.onopen = resolve; conn.onerror = reject; });
  expect(() => conn.create_stream("1.1.1.1", 53, "udp")).toThrow(/udp is not enabled/);
  conn.close();
});
