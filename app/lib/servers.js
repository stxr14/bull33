import { MAX_SERVERS } from "./settings.js";

const VERSION = "1";
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("timeout")), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function healthOnce(base, fetchImpl, now) {
  const t0 = now();
  const res = await fetchImpl(`${base}/health`, { credentials: "include", cache: "no-store", redirect: "manual" });
  const ms = now() - t0;
  if (res.type === "opaqueredirect" || res.status === 0 || res.status === 302 || res.status === 401 || res.status === 403) return { login: true, ms };
  if (!res.ok) throw new Error("bad status");
  return { body: await res.json(), ms };
}

function wispCheck(base, WS) {
  return new Promise((resolve) => {
    let ws;
    try { ws = new WS(`${base.replace(/^http/, "ws")}/wisp/`); } catch { return resolve(false); }
    ws.onopen = () => { ws.close(); resolve(true); };
    ws.onerror = () => resolve(false);
  });
}

export async function probeServer(base, { fetchImpl = fetch, wsImpl = WebSocket, timeoutMs = 4000, now = () => performance.now() } = {}) {
  try {
    return await withTimeout((async () => {
      const first = await healthOnce(base, fetchImpl, now);
      if (first.login) return { base, ok: false, ms: null, reason: "login" };
      if (first.body?.ok !== true || first.body?.version !== VERSION) return { base, ok: false, ms: null, reason: "version" };
      if (!(await wispCheck(base, wsImpl))) return { base, ok: false, ms: null, reason: "wisp" };
      const more = await Promise.all([healthOnce(base, fetchImpl, now), healthOnce(base, fetchImpl, now)]);
      return { base, ok: true, ms: Math.round(median([first.ms, ...more.map((m) => m.ms)])), name: first.body.name };
    })(), timeoutMs);
  } catch (err) {
    return { base, ok: false, ms: null, reason: err?.message === "timeout" ? "timeout" : "error" };
  }
}

export async function pickServer(bases, opts = {}) {
  const unique = [...new Set(bases)].slice(0, MAX_SERVERS);
  const results = await Promise.all(unique.map((b) => probeServer(b, opts)));
  const healthy = results.filter((r) => r.ok).sort((a, b) => a.ms - b.ms);
  return { best: healthy[0] ?? null, results };
}

export class ServerMonitor {
  constructor(getBases, opts = {}) {
    this.getBases = getBases;
    this.opts = opts;
    this.current = null;
    this.results = [];
    this.listeners = new Set();
    this.timer = null;
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  async check() {
    const { best, results } = await pickServer(this.getBases(), this.opts);
    this.results = results;
    const changed = best?.base !== this.current?.base;
    this.current = best;
    for (const fn of this.listeners) fn({ current: best, results, changed });
    return best;
  }

  start() {
    this.stop();
    this.timer = setInterval(() => this.check(), this.opts.intervalMs ?? 60_000);
    return this.check();
  }

  stop() { clearInterval(this.timer); this.timer = null; }

  reportFailure() { return this.check(); }
}
