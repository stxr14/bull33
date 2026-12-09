// Learny AI client. Every request goes to the stxry proxy (proxy/learny.js), which relays it to Learny's Worker.
// Learny streams NDJSON: one JSON object per line, {event: "ready" | "heartbeat" | "meta" | "chunk" | "thinking" |
// "done" | "error", ...}. "chunk" carries the next piece of the answer; guest chat history is kept by Learny per
// sessionId, so each request sends only the new message.

// Guests get one model; Learny has no model list endpoint.
export const MODELS = Object.freeze([{ id: "learny", name: "Learny 1" }]);
export const MAX_MESSAGE = 4096;
const RATE_KEY = "stxry.learny.rate";
const OFFLINE = "Learny AI is offline right now. Try again later.";
const BUSY = "Learny is busy, try again in a moment";
const UNREACHABLE = "Can't reach Learny AI";

const trimBase = (base) => String(base).replace(/\/+$/, "");

// Incremental NDJSON reader: push() text as it arrives, end() flushes a final line without a newline.
export function ndjsonReader(onEvent) {
  let buf = "";
  const line = (raw) => {
    const s = raw.trim();
    if (!s) return;
    let ev;
    try { ev = JSON.parse(s); } catch { return; } // a broken line is skipped, not fatal
    if (ev && typeof ev === "object" && !Array.isArray(ev)) onEvent(ev);
  };
  return {
    push(text) {
      buf += text;
      let i;
      while ((i = buf.indexOf("\n")) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
    },
    end() { line(buf); buf = ""; },
  };
}

export function learnyError(ev) {
  const status = Number(ev?.status) || 0;
  if (ev?.platform && ev.platform.available === false) return Object.assign(new Error(OFFLINE), { status, retryable: true });
  if (status === 429) return Object.assign(new Error(BUSY), { status, retryable: true });
  const msg = typeof ev?.error === "string" && ev.error.trim() ? ev.error.trim().slice(0, 300) : "Learny AI was unable to give a response.";
  return Object.assign(new Error(msg), { status, retryable: true });
}

// Feeds events to handlers and tracks the answer. Returns the state object; state.error is set by an error event.
export function streamState({ onText, onMeta, onThinking } = {}) {
  const st = { text: "", sessionId: "", rateSession: "", done: false, error: null };
  st.handle = (ev) => {
    switch (ev.event) {
      case "meta":
        if (typeof ev.sessionId === "string") st.sessionId = ev.sessionId;
        if (typeof ev.rateSessionId === "string") st.rateSession = ev.rateSessionId;
        onMeta?.(st);
        break;
      case "chunk":
        if (typeof ev.text === "string" && ev.text) { st.text += ev.text; onText?.(ev.text, st.text); }
        break;
      case "thinking":
        if (typeof ev.text === "string") onThinking?.(ev.text);
        break;
      case "done":
        if (typeof ev.sessionId === "string") st.sessionId = ev.sessionId;
        if (typeof ev.rateSessionId === "string") st.rateSession = ev.rateSessionId;
        // Chunks already carried the answer; "answer" is the authoritative copy when no chunk arrived.
        if (!st.text && typeof ev.answer === "string") { st.text = ev.answer; if (st.text) onText?.(st.text, st.text); }
        st.done = true;
        break;
      case "error":
        st.error = learnyError(ev);
        break;
      default: break; // ready, heartbeat, queued, searching, ... carry nothing the page shows
    }
  };
  return st;
}

// Parses a complete recorded stream (tests, fixtures). Returns the final answer text; throws on an error event.
export function parseStream(text, handlers) {
  const st = streamState(handlers);
  const r = ndjsonReader(st.handle);
  r.push(text); r.end();
  if (st.error) throw st.error;
  return st.text;
}

function readRate() { try { return localStorage.getItem(RATE_KEY) || ""; } catch { return ""; } }
function writeRate(v) { try { if (v) localStorage.setItem(RATE_KEY, v); } catch { /* storage unavailable */ } }
function timeZone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } }
export const newRequestId = () => `stxry-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// Body is sent as text/plain JSON so the request is a CORS simple request (no preflight through Cloudflare Access).
// credentials: "include" sends only the proxy's own Access cookie; the proxy forwards no cookies to Learny.
function post(base, path, payload, extra = {}) {
  return fetch(`${trimBase(base)}${path}`, {
    method: "POST",
    credentials: "include",
    redirect: "manual",
    cache: "no-store",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify(payload),
    ...extra,
  });
}

// Streams an answer for one message. Resolves { text, sessionId }; rejects with an Error (name "AbortError" on Stop).
export async function askLearny(base, { message, sessionId = "", requestId = newRequestId(), signal, onText, onMeta, onThinking } = {}) {
  if (!base) throw Object.assign(new Error("No proxy server"), { status: 0, retryable: true });
  const payload = { message, requestId };
  if (sessionId) payload.sessionId = sessionId;
  const rate = readRate(); if (rate) payload.rateSession = rate;
  const tz = timeZone(); if (tz) payload.timeZone = tz;
  let res;
  try {
    res = await post(base, "/learny/ask-stream", payload, { signal });
  } catch (e) {
    if (signal?.aborted) throw Object.assign(new Error("Stopped"), { name: "AbortError" });
    throw Object.assign(new Error(UNREACHABLE), { status: 0, retryable: true, cause: e });
  }
  if (res.type === "opaqueredirect" || res.status === 0 || res.status === 302 || res.status === 401) throw Object.assign(new Error("Sign in to your proxy in Settings > Prxy"), { status: res.status, login: true, retryable: true });
  if (!res.ok) {
    let data = {};
    try { data = await res.json(); } catch { /* not JSON */ }
    throw learnyError({ ...data, status: res.status });
  }
  const st = streamState({ onText, onThinking, onMeta: (s) => { writeRate(s.rateSession); onMeta?.(s); } });
  const reader = ndjsonReader(st.handle);
  const decoder = new TextDecoder();
  try {
    if (res.body?.getReader) {
      const r = res.body.getReader();
      for (;;) {
        const { value, done } = await r.read();
        if (done) break;
        reader.push(decoder.decode(value, { stream: true }));
        if (st.error) { r.cancel().catch(() => {}); break; }
      }
    } else reader.push(await res.text());
    reader.push(decoder.decode()); reader.end();
  } catch (e) {
    if (signal?.aborted) throw Object.assign(new Error("Stopped"), { name: "AbortError", partial: st.text });
    throw Object.assign(new Error(UNREACHABLE), { status: 0, retryable: true, partial: st.text, cause: e });
  }
  writeRate(st.rateSession);
  if (st.error) throw Object.assign(st.error, { partial: st.text });
  if (!st.done && !st.text) throw Object.assign(new Error(UNREACHABLE), { status: 0, retryable: true });
  return { text: st.text, sessionId: st.sessionId || sessionId };
}

// Stop: Learny keeps a detached job running, so tell it to cancel. Best effort.
export function cancelLearny(base, requestId) {
  if (!base || !requestId) return Promise.resolve(false);
  const payload = { requestId };
  const rate = readRate(); if (rate) payload.rateSession = rate;
  return post(base, "/learny/cancel", payload, { keepalive: true }).then((r) => r.ok, () => false);
}

// True when Learny answers through the proxy and its platform is on. 4 s timeout.
export async function learnyAvailable(base, { timeoutMs = 4000 } = {}) {
  if (!base) return false;
  try {
    const r = await fetch(`${trimBase(base)}/learny/status`, { credentials: "include", cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return false;
    const d = await r.json();
    return d?.ok === true && d?.platform?.available !== false;
  } catch { return false; }
}
