// Pure helpers for the Settings modal (validation and wording), kept free of DOM so they can be unit-tested.
import { MAX_SERVERS } from "./settings.js";

export const MAX_SHORTCUTS = 48;

const REASONS = {
  login: "Sign in needed",
  timeout: "Timed out",
  wisp: "Proxy not responding",
  version: "Update the proxy",
  error: "Unreachable",
};

// Status text for a server check result. Healthy results read "Online"; a missing result is still being checked.
export function reasonText(result) {
  if (!result) return "Checking…";
  if (result.ok) return "Online";
  return REASONS[result.reason] ?? "Unreachable";
}

// "Sign in" is offered for login walls, and for "error" because Access CORS failures surface as errors.
export function needsSignIn(result) {
  return !!result && !result.ok && (result.reason === "login" || result.reason === "error");
}

export const normaliseServer = (raw) => String(raw ?? "").trim().replace(/\/+$/, "");

// Returns { value } for an acceptable new server, or { error } with the text to show.
export function checkNewServer(existing, raw) {
  const value = normaliseServer(raw);
  let url = null;
  try { url = new URL(value); } catch { /* handled below */ }
  if (!url || url.protocol !== "https:") return { error: "Must be an https:// address" };
  if (existing.length >= MAX_SERVERS) return { error: `Up to ${MAX_SERVERS} servers` };
  const seen = new Set(existing.map((s) => normaliseServer(s).toLowerCase()));
  if (seen.has(value.toLowerCase())) return { error: "Already in the list" };
  return { value };
}

// Returns { value } with a cleaned shortcut, or { error }. `icon` is kept from the existing entry when editing.
export function checkShortcut({ name, url }, icon = "globe") {
  const n = String(name ?? "").trim();
  const u = String(url ?? "").trim();
  if (!n) return { error: "Give the shortcut a name" };
  if (n.length > 40) return { error: "Name is too long" };
  let parsed = null;
  try { parsed = new URL(u); } catch { /* handled below */ }
  if (!parsed || parsed.protocol !== "https:") return { error: "Must be an https:// address" };
  return { value: { name: n, url: u, icon } };
}
