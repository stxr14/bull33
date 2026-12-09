// Security prompts asked for by the proxy frame. Pure validation and wording, no DOM.

export const PERMISSIONS = Object.freeze({ geolocation: "your location", notifications: "notifications", camera: "your camera", microphone: "your microphone", "clipboard-read": "your clipboard" });
const KINDS = ["download", "popup", "external", "permission"];
const str = (v, max) => typeof v === "string" && v.length <= max;
const HOST_RE = /^[a-z0-9.-]{1,253}(:\d{1,5})?$/i;

// Returns a clean request { id, kind, host, filename?, url?, scheme?, permission? } or null if the message is not valid.
export function parseConfirm(d) {
  if (!d || typeof d !== "object" || d.type !== "stxry:confirm") return null;
  if (!str(d.id, 64) || !/^[\w-]+$/.test(d.id) || !KINDS.includes(d.kind)) return null;
  const host = str(d.host, 260) && HOST_RE.test(d.host) ? d.host.toLowerCase() : "";
  if (!host) return null;
  const out = { id: d.id, kind: d.kind, host };
  if (d.kind === "download") {
    if (!str(d.filename, 255)) return null;
    out.filename = d.filename.replace(/[\u0000-\u001f\u007f]/g, "").trim() || "file";
  } else if (d.kind === "popup") {
    if (!str(d.url, 4000) || !/^https?:\/\//i.test(d.url)) return null;
    out.url = d.url;
  } else if (d.kind === "external") {
    if (!str(d.url, 4000)) return null;
    const m = /^([a-z][a-z0-9+.-]{0,31}):/i.exec(d.url);
    if (!m || /^(https?|javascript|data|blob|file|vbscript)$/i.test(m[1])) return null;
    out.url = d.url; out.scheme = m[1].toLowerCase();
  } else {
    if (!Object.hasOwn(PERMISSIONS, d.permission)) return null;
    out.permission = d.permission;
  }
  return out;
}

// Title, body and button labels for a request.
export function promptText(req) {
  switch (req.kind) {
    case "download": return { title: `Download ${req.filename}?`, body: `From ${req.host}`, allow: "Allow", block: "Block" };
    case "popup": return { title: `${req.host} wants to open a pop-up`, body: req.url, allow: "Open in new tab", block: "Block" };
    case "external": return { title: "Open external app?", body: `${req.host} wants to open a ${req.scheme}: link`, allow: "Allow", block: "Block" };
    default: return { title: `${req.host} wants to use ${PERMISSIONS[req.permission]}`, body: "Only for this session", allow: "Allow", block: "Block" };
  }
}

// What happens with no prompt ("Ask before downloads/pop-ups" off): downloads go ahead, pop-ups are blocked.
export function silentAnswer(req) {
  if (req.kind === "download") return true;
  if (req.kind === "popup") return false;
  return null; // external links and permissions always ask
}

// Per-host permission answers, kept in memory for this session only.
export function permissionMemory() {
  const m = new Map();
  const key = (r) => `${r.host}\n${r.permission}`;
  return { get: (r) => m.get(key(r)), set: (r, v) => m.set(key(r), !!v) };
}
