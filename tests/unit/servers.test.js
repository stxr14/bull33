import { describe, test, expect, vi, afterEach } from "vitest";
import { probeServer, pickServer, ServerMonitor } from "../../app/lib/servers.js";

const json = (body, status = 200) => ({ ok: status === 200, status, redirected: false, type: "cors", json: async () => body });
function fakeFetch(map) {
  return vi.fn(async (url) => {
    const host = new URL(url).host;
    const entry = map[host];
    if (!entry) throw new TypeError("network");
    if (entry.delay) await new Promise((r) => setTimeout(r, entry.delay));
    if (entry.opaque) return { ok: false, status: 0, type: "opaqueredirect", json: async () => ({}) };
    return json(entry.body ?? { ok: true, name: host, version: "1" });
  });
}
const goodWs = () => class { constructor() { setTimeout(() => this.onopen?.(), 1); } close() {} };
const badWs = () => class { constructor() { setTimeout(() => this.onerror?.(), 1); } close() {} };

describe("probeServer", () => {
  test("healthy server", async () => {
    const r = await probeServer("https://a.example", { fetchImpl: fakeFetch({ "a.example": {} }), wsImpl: goodWs() });
    expect(r).toMatchObject({ base: "https://a.example", ok: true, name: "a.example" });
    expect(typeof r.ms).toBe("number");
  });
  test("login redirect means sign in needed", async () => {
    const r = await probeServer("https://a.example", { fetchImpl: fakeFetch({ "a.example": { opaque: true } }), wsImpl: goodWs() });
    expect(r).toMatchObject({ ok: false, reason: "login" });
  });
  test("wrong version", async () => {
    const r = await probeServer("https://a.example", { fetchImpl: fakeFetch({ "a.example": { body: { ok: true, version: "0" } } }), wsImpl: goodWs() });
    expect(r.reason).toBe("version");
  });
  test("wisp failure", async () => {
    const r = await probeServer("https://a.example", { fetchImpl: fakeFetch({ "a.example": {} }), wsImpl: badWs() });
    expect(r.reason).toBe("wisp");
  });
  test("timeout", async () => {
    const r = await probeServer("https://a.example", { fetchImpl: fakeFetch({ "a.example": { delay: 200 } }), wsImpl: goodWs(), timeoutMs: 50 });
    expect(r.reason).toBe("timeout");
  });
  test("unreachable", async () => {
    const r = await probeServer("https://a.example", { fetchImpl: fakeFetch({}), wsImpl: goodWs() });
    expect(r.reason).toBe("error");
  });
});

describe("pickServer", () => {
  test("fastest healthy wins", async () => {
    const fetchImpl = fakeFetch({ "slow.example": { delay: 40 }, "fast.example": { delay: 5 }, "down.example": { opaque: true } });
    const { best, results } = await pickServer(["https://slow.example", "https://fast.example", "https://down.example"], { fetchImpl, wsImpl: goodWs() });
    expect(best.base).toBe("https://fast.example");
    expect(results).toHaveLength(3);
  });
  test("none healthy", async () => {
    const { best } = await pickServer(["https://x.example"], { fetchImpl: fakeFetch({}), wsImpl: goodWs() });
    expect(best).toBeNull();
  });
  test("dedupes and caps at 30", async () => {
    const bases = [...Array.from({ length: 40 }, (_, i) => `https://s${i}.example`), "https://s0.example"];
    const fetchImpl = fakeFetch({});
    const { results } = await pickServer(bases, { fetchImpl, wsImpl: goodWs() });
    expect(results).toHaveLength(30);
  });
});

describe("ServerMonitor", () => {
  let monitor;
  afterEach(() => { monitor?.stop(); monitor = null; vi.useRealTimers(); });

  test("switches to the other healthy server when the current one fails", async () => {
    const down = new Set(["a.example"]);
    const fetchImpl = vi.fn(async (url) => {
      const host = new URL(url).host;
      if (down.has(host)) throw new TypeError("network");
      return json({ ok: true, name: host, version: "1" });
    });
    monitor = new ServerMonitor(() => ["https://a.example", "https://b.example"], { fetchImpl, wsImpl: goodWs() });
    const events = [];
    monitor.onChange((e) => events.push(e));

    await monitor.check();
    expect(monitor.current.base).toBe("https://b.example");

    // Simulate the previously-chosen server going bad while the other stays healthy.
    monitor.current = { base: "https://a.example", ok: true, ms: 1 };
    down.clear();
    down.add("a.example");
    events.length = 0;
    const next = await monitor.reportFailure();
    expect(next.base).toBe("https://b.example");
    expect(monitor.current.base).toBe("https://b.example");
    expect(events.at(-1)).toMatchObject({ changed: true });
    expect(events.at(-1).current.base).toBe("https://b.example");
  });

  test("start() schedules a recheck at intervalMs", async () => {
    vi.useFakeTimers();
    const fetchImpl = fakeFetch({ "a.example": {} });
    monitor = new ServerMonitor(() => ["https://a.example"], { fetchImpl, wsImpl: goodWs(), intervalMs: 1000 });
    const check = vi.spyOn(monitor, "check").mockResolvedValue(null);
    monitor.start();
    expect(check).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(999);
    expect(check).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(check).toHaveBeenCalledTimes(2);
    monitor.stop();
  });
});
