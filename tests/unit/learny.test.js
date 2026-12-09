import { describe, it, expect, vi, afterEach } from "vitest";
import { parseStream, ndjsonReader, askLearny, cancelLearny, learnyAvailable, learnyError, MODELS } from "../../app/lib/learny.js";

// Shaped like a real Learny ask-stream response (NDJSON; "ready" is padded so proxies flush early).
export const SAMPLE = [
  `{"event":"ready","padding":"${" ".repeat(64)}"}`,
  '{"event":"meta","sessionId":"sessABC","rateSessionId":"rateXYZ.sig","rateLimit":{"limit":75,"remaining":74}}',
  '{"event":"heartbeat"}',
  '{"event":"chunk","text":"Hi! "}',
  '{"event":"chunk","text":"How can I **help**?"}',
  '{"event":"done","sessionId":"sessABC","answer":"Hi! How can I **help**?","source":"learny","rateSessionId":"rateXYZ.sig"}',
].join("\n") + "\n";

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe("stream parser", () => {
  it("turns a recorded stream into text callbacks and the final answer", () => {
    const pieces = [];
    const metas = [];
    const out = parseStream(SAMPLE, { onText: (d) => pieces.push(d), onMeta: (s) => metas.push(s.sessionId) });
    expect(out).toBe("Hi! How can I **help**?");
    expect(pieces).toEqual(["Hi! ", "How can I **help**?"]);
    expect(metas).toEqual(["sessABC"]);
  });
  it("handles lines split across reads and a final line without a newline", () => {
    const evs = [];
    const r = ndjsonReader((e) => evs.push(e));
    r.push('{"event":"ch'); r.push('unk","text":"a"}\n{"event":"chunk",'); r.push('"text":"b"}');
    expect(evs).toHaveLength(1);
    r.end();
    expect(evs.map((e) => e.text)).toEqual(["a", "b"]);
  });
  it("skips broken and non-object lines", () => {
    expect(parseStream('nope\n[1]\n"x"\n{"event":"chunk","text":"ok"}\n{"event":"done"}\n')).toBe("ok");
  });
  it("uses done.answer when no chunks arrived", () => {
    expect(parseStream('{"event":"done","answer":"whole"}\n')).toBe("whole");
  });
  it("error events throw, with friendly offline and busy messages", () => {
    expect(() => parseStream('{"event":"error","error":"Boom","status":500}\n')).toThrow("Boom");
    expect(() => parseStream('{"event":"error","error":"x","status":503,"platform":{"available":false}}\n')).toThrow(/offline/);
    expect(learnyError({ status: 429 }).message).toBe("Learny is busy, try again in a moment");
  });
  it("has a default guest model", () => { expect(MODELS[0].name).toBe("Learny 1"); });
});

const streamRes = (text, status = 200) => new Response(new ReadableStream({ start(c) { for (const part of text.match(/[\s\S]{1,17}/g)) c.enqueue(new TextEncoder().encode(part)); c.close(); } }), { status, headers: { "Content-Type": "application/x-ndjson" } });

describe("askLearny", () => {
  it("posts a simple text/plain request to the proxy and streams the answer", async () => {
    const fetchMock = vi.fn(async () => streamRes(SAMPLE));
    vi.stubGlobal("fetch", fetchMock);
    const got = [];
    const r = await askLearny("https://proxy.example.com/", { message: "hi", requestId: "stxry-test-1", onText: (d, all) => got.push(all) });
    expect(r).toEqual({ text: "Hi! How can I **help**?", sessionId: "sessABC" });
    expect(got.at(-1)).toBe(r.text);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://proxy.example.com/learny/ask-stream");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "text/plain;charset=UTF-8" });
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ message: "hi", requestId: "stxry-test-1" });
    expect(body.sessionId).toBeUndefined();
    // the rate session from meta is remembered and sent next time, with the chat's session id
    await askLearny("https://proxy.example.com", { message: "again", sessionId: "sessABC" });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ message: "again", sessionId: "sessABC", rateSession: "rateXYZ.sig" });
  });
  it("maps HTTP errors, network failures and sign-in redirects", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":"x"}', { status: 429 })));
    await expect(askLearny("https://p.example", { message: "hi" })).rejects.toThrow("Learny is busy, try again in a moment");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expect(askLearny("https://p.example", { message: "hi" })).rejects.toThrow("Can't reach Learny AI");
    vi.stubGlobal("fetch", vi.fn(async () => ({ type: "opaqueredirect", status: 0, ok: false })));
    await expect(askLearny("https://p.example", { message: "hi" })).rejects.toMatchObject({ login: true });
    await expect(askLearny("", { message: "hi" })).rejects.toThrow();
  });
  it("an error event mid-stream keeps the partial text", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => streamRes('{"event":"chunk","text":"par"}\n{"event":"error","error":"Learny AI was unable to give a response.","status":500}\n')));
    await expect(askLearny("https://p.example", { message: "hi" })).rejects.toMatchObject({ partial: "par" });
  });
  it("cancel posts the request id; availability needs ok and an enabled platform", async () => {
    const fetchMock = vi.fn(async (url) => (url.endsWith("/learny/status") ? new Response('{"ok":true,"platform":{"available":true}}') : new Response('{"ok":true}')));
    vi.stubGlobal("fetch", fetchMock);
    expect(await cancelLearny("https://p.example", "stxry-req-1")).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe("https://p.example/learny/cancel");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ requestId: "stxry-req-1" });
    expect(await learnyAvailable("https://p.example")).toBe(true);
    expect(await learnyAvailable("")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"ok":false,"platform":{"available":false}}')));
    expect(await learnyAvailable("https://p.example")).toBe(false);
  });
});
