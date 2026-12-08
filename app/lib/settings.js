const KEY = "stxry.settings";
export const MAX_SERVERS = 30;

export const DEFAULTS = Object.freeze({
  theme: "christmas", stars: true, shootingStars: true, bootScreen: true,
  aboutBlankCloak: false, blobCloak: false, preventClose: false,
  disguise: { title: "", icon: "" },
  engine: "google",
  servers: ["https://proxy.learnyai.net", "https://proxy2.learnyai.net"],
  shortcuts: [
    { name: "YouTube", url: "https://www.youtube.com", icon: "youtube" },
    { name: "TikTok", url: "https://www.tiktok.com", icon: "tiktok" },
    { name: "GeForce Now", url: "https://play.geforcenow.com", icon: "geforce" },
    { name: "Roblox", url: "https://www.roblox.com", icon: "roblox" },
    { name: "Geometry Dash", url: "https://www.geometrydash.com/", icon: "gd" },
    { name: "Kick", url: "https://kick.com", icon: "kick" },
    { name: "Twitch", url: "https://www.twitch.tv", icon: "twitch" },
    { name: "Snapchat", url: "https://web.snapchat.com", icon: "snapchat" },
    { name: "Instagram", url: "https://www.instagram.com", icon: "instagram" },
    { name: "Discord", url: "https://discord.com/app", icon: "discord" },
    { name: "Music", url: "https://music.youtube.com", icon: "music" },
  ],
  volume: 0.8,
});

const listeners = new Set();
const clone = (v) => JSON.parse(JSON.stringify(v));
const isBool = (v) => typeof v === "boolean";
const isHttpsUrl = (v) => { try { return new URL(v).protocol === "https:"; } catch { return false; } };

const RULES = {
  theme: (v) => ["christmas", "night", "orbs"].includes(v),
  stars: isBool, shootingStars: isBool, bootScreen: isBool,
  aboutBlankCloak: isBool, blobCloak: isBool, preventClose: isBool,
  disguise: (v) => v && typeof v.title === "string" && typeof v.icon === "string" && v.title.length <= 80 && v.icon.length <= 2048,
  engine: (v) => ["google", "duckduckgo", "bing", "brave"].includes(v),
  servers: (v) => Array.isArray(v) && v.length >= 1 && v.length <= MAX_SERVERS && v.every(isHttpsUrl),
  shortcuts: (v) => Array.isArray(v) && v.length <= 48 && v.every((s) => s && typeof s.name === "string" && s.name.length <= 40 && isHttpsUrl(s.url) && typeof s.icon === "string"),
  volume: (v) => typeof v === "number" && v >= 0 && v <= 1,
};

function validate(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return false;
  return Object.entries(patch).every(([k, v]) => Object.hasOwn(RULES, k) && RULES[k](v));
}

export function loadSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    const good = Object.fromEntries(Object.entries(stored).filter(([k, v]) => Object.hasOwn(RULES, k) && RULES[k](v)));
    return { ...clone(DEFAULTS), ...good };
  } catch { return clone(DEFAULTS); }
}

function write(next) {
  localStorage.setItem(KEY, JSON.stringify(next));
  for (const fn of listeners) fn(next);
  return next;
}

export function saveSettings(patch) {
  if (!validate(patch)) throw new Error("Invalid settings");
  return write({ ...loadSettings(), ...clone(patch) });
}
export function onSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function exportSettings() { return JSON.stringify(loadSettings(), null, 2); }
export function importSettings(text) {
  let parsed; try { parsed = JSON.parse(text); } catch { throw new Error("Invalid settings"); }
  if (!validate(parsed)) throw new Error("Invalid settings");
  return write({ ...clone(DEFAULTS), ...parsed });
}
export function resetSettings() { localStorage.removeItem(KEY); return write(clone(DEFAULTS)); }
