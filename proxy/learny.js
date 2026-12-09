// Learny AI relay. stxry's AI page talks only to this proxy; the proxy talks to Learny's Worker server-side.
// The Worker accepts requests with no Origin header, so nothing is forwarded from the browser except the
// validated fields below: no Origin, no cookies, no client IP, a plain User-Agent. Only three endpoints are
// relayed (an explicit allowlist), so this can never be used as a general-purpose relay.
//
// Guests are rate limited by Learny per rate session and per IP. Every stxry user reaches Learny from this
// PC's IP, so they all share one guest per-IP budget (GUEST_IP_RATE_LIMIT in Learny's constants.ts).

export const LEARNY_UPSTREAM = "https://learnyai.net";
const CDN_ORIGIN = "https://cdn.jsdelivr.net";
export const MAX_BODY = 64 * 1024;
export const MAX_MESSAGE = 4096;
const STREAM_CAP_MS = 120_000;
const SMALL_CAP_MS = 10_000;
const SMALL_MAX = 64 * 1024;
const MAX_STREAMS = 24;

export const ROUTES = Object.freeze({
  "/learny/ask-stream": { method: "POST", upstream: "/api/ask-stream", validate: validateAsk, stream: true },
  "/learny/cancel": { method: "POST", upstream: "/api/inference/cancel", validate: validateCancel },
  "/learny/status": { method: "GET", upstream: "/api/status" },
});

// stxry runs from jsDelivr; loopback origins are allowed so the proxy can be tested locally.
export function isAllowedLearnyOrigin(origin) {
  if (typeof origin !== "string") return false;
  return origin === CDN_ORIGIN || /^http:\/\/(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(origin);
}

const SESSION_RE = /^[A-Za-z0-9_-]{1,80}$/;
const RATE_RE = /^[A-Za-z0-9_.-]{1,160}$/;
const REQUEST_RE = /^[A-Za-z0-9._:-]{8,96}$/;
const TZ_RE = /^[A-Za-z0-9_+\-/]{1,64}$/;
const optional = (v, re) => v === undefined || v === null || v === "" || (typeof v === "string" && re.test(v));

function sharedHeaders(o) {
  const h = {};
  if (o.sessionId) h["X-Learny-Session"] = o.sessionId;
  if (o.rateSession) h["X-Learny-Rate-Session"] = o.rateSession;
  if (o.requestId) h["X-Learny-Request-Id"] = o.requestId;
  if (o.timeZone) h["X-Learny-Time-Zone"] = o.timeZone;
  return h;
}

// Client body: { message, sessionId?, rateSession?, requestId?, timeZone? }. The session fields travel in the
// body, not as headers, so the browser's request stays a CORS "simple request" (no preflight through Access).
export function validateAsk(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  if (typeof o.message !== "string") return null;
  const message = o.message.trim();
  if (!message || message.length > MAX_MESSAGE) return null;
  if (!optional(o.sessionId, SESSION_RE) || !optional(o.rateSession, RATE_RE) || !optional(o.requestId, REQUEST_RE) || !optional(o.timeZone, TZ_RE)) return null;
  const body = { message };
  if (o.sessionId) body.sessionId = o.sessionId;
  return { body, headers: sharedHeaders(o) };
}

export function validateCancel(o) {
  if (!o || typeof o !== "object" || Array.isArray(o)) return null;
  if (typeof o.requestId !== "string" || !REQUEST_RE.test(o.requestId) || !optional(o.rateSession, RATE_RE)) return null;
  return { body: { requestId: o.requestId }, headers: sharedHeaders({ rateSession: o.rateSession }) };
}

function cors(origin) {
  return { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Credentials": "true", Vary: "Origin" };
}

function send(res, status, origin, payload) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (origin) Object.assign(headers, cors(origin));
  res.writeHead(status, headers).end(JSON.stringify(payload));
}

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers["content-length"]);
    if (Number.isFinite(declared) && declared > max) return reject(Object.assign(new Error("too large"), { status: 413 }));
    const chunks = []; let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > max) { reject(Object.assign(new Error("too large"), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

let active = 0;

// Handles every /learny/* request. Returns false when the path is not a Learny route.
export async function handleLearny(req, res, { upstream = LEARNY_UPSTREAM } = {}) {
  const url = new URL(req.url, "http://x");
  if (!url.pathname.startsWith("/learny/")) return false;
  const origin = req.headers.origin;
  const allowed = isAllowedLearnyOrigin(origin);
  const route = Object.hasOwn(ROUTES, url.pathname) ? ROUTES[url.pathname] : null;
  if (!route) { send(res, 404, allowed ? origin : null, { error: "Not found" }); return true; }
  if (!allowed) { send(res, 403, null, { error: "Origin not allowed" }); return true; }
  if (req.method === "OPTIONS") {
    res.writeHead(204, { ...cors(origin), "Access-Control-Allow-Methods": `${route.method}, OPTIONS`, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" }).end();
    return true;
  }
  if (req.method !== route.method) { send(res, 405, origin, { error: "Method not allowed" }); return true; }
  if (url.search) { send(res, 400, origin, { error: "No query allowed" }); return true; }

  let checked = { body: null, headers: {} };
  if (route.validate) {
    let parsed;
    try { parsed = JSON.parse(await readBody(req, MAX_BODY)); } catch (e) { send(res, e?.status ?? 400, origin, { error: e?.status === 413 ? "Too large" : "Invalid JSON" }); return true; }
    checked = route.validate(parsed);
    if (!checked) { send(res, 400, origin, { error: "Invalid request" }); return true; }
  }
  if (route.stream && active >= MAX_STREAMS) { send(res, 503, origin, { error: "Busy, try again in a moment" }); return true; }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), route.stream ? STREAM_CAP_MS : SMALL_CAP_MS);
  let done = false;
  const onClose = () => { if (!done) ac.abort(); }; // the browser went away (Stop, closed tab): stop reading upstream
  res.on("close", onClose);
  if (route.stream) active++;
  try {
    const up = await fetch(`${upstream}${route.upstream}`, {
      method: route.method,
      headers: { "User-Agent": "stxry-proxy", Accept: route.stream ? "application/x-ndjson" : "application/json", ...(checked.body ? { "Content-Type": "application/json" } : {}), ...checked.headers },
      body: checked.body ? JSON.stringify(checked.body) : undefined,
      redirect: "manual",
      credentials: "omit",
      signal: ac.signal,
    });
    const headers = {
      "Content-Type": up.headers.get("content-type") || "application/octet-stream",
      "Cache-Control": "no-store, no-transform",
      "X-Content-Type-Options": "nosniff",
      "X-Accel-Buffering": "no",
      ...cors(origin),
    };
    if (up.status >= 300 && up.status < 400) { send(res, 502, origin, { error: "Unexpected redirect" }); return true; }
    res.writeHead(up.status, headers);
    if (typeof res.flushHeaders === "function") res.flushHeaders();
    let total = 0;
    if (up.body) {
      for await (const chunk of up.body) {
        total += chunk.length;
        if (!route.stream && total > SMALL_MAX) break;
        if (!res.write(chunk)) await new Promise((r) => { res.once("drain", r); res.once("close", r); });
        if (res.destroyed) break;
      }
    }
    done = true;
    res.end();
  } catch {
    done = true;
    if (!res.headersSent) send(res, ac.signal.aborted ? 504 : 502, origin, { error: "Can't reach Learny AI" });
    else res.end();
  } finally {
    clearTimeout(timer);
    ac.abort(); // release the upstream body if we stopped reading early
    res.off("close", onClose);
    if (route.stream) active--;
  }
  return true;
}
