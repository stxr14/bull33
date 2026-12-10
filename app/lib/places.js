// History and bookmarks, kept in localStorage. Only http(s) pages are recorded.
export const HISTORY_KEY = "stxry.history";
export const BOOKMARKS_KEY = "stxry.bookmarks";
export const MAX_HISTORY = 500;
export const MAX_BOOKMARKS = 300;

const isWeb = (u) => typeof u === "string" && u.length <= 4000 && /^https?:\/\/[^/\s]/i.test(u);
const valid = (e) => e && isWeb(e.url) && typeof e.title === "string" && e.title.length <= 300 && Number.isFinite(e.at);
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return u; } };
const cleanTitle = (title, url) => String(title ?? "").trim().slice(0, 300) || hostOf(url);

const listeners = new Set();
export function onPlaces(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function read(key) {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter(valid) : [];
  } catch { return []; }
}
function write(key, list, max) {
  try { localStorage.setItem(key, JSON.stringify(list.slice(0, max))); } catch { /* storage full or blocked: not fatal */ }
  for (const fn of listeners) { try { fn(key); } catch { /* a listener must not break the others */ } }
}

// ---- history (newest first) ----
export function listHistory() { return read(HISTORY_KEY); }

// Records a visit. A repeat of the newest entry (the same page reporting its title, or a reload) updates it instead.
export function addVisit(url, title, now = Date.now()) {
  if (!isWeb(url)) return;
  const list = read(HISTORY_KEY);
  const top = list[0];
  if (top && top.url === url) {
    if (title) top.title = cleanTitle(title, url);
    top.at = now;
  } else list.unshift({ url, title: cleanTitle(title, url), at: now });
  write(HISTORY_KEY, list, MAX_HISTORY);
}
export function removeVisit(url, at) {
  write(HISTORY_KEY, read(HISTORY_KEY).filter((e) => !(e.url === url && e.at === at)), MAX_HISTORY);
}
export function clearHistory() { write(HISTORY_KEY, [], MAX_HISTORY); }

// ---- bookmarks (newest first) ----
export function listBookmarks() { return read(BOOKMARKS_KEY); }
export function isBookmarked(url) { return isWeb(url) && read(BOOKMARKS_KEY).some((b) => b.url === url); }
export function addBookmark(url, title, now = Date.now()) {
  if (!isWeb(url)) return false;
  const list = read(BOOKMARKS_KEY).filter((b) => b.url !== url);
  list.unshift({ url, title: cleanTitle(title, url), at: now });
  write(BOOKMARKS_KEY, list, MAX_BOOKMARKS);
  return true;
}
export function removeBookmark(url) { write(BOOKMARKS_KEY, read(BOOKMARKS_KEY).filter((b) => b.url !== url), MAX_BOOKMARKS); }
// Returns the new state (true = bookmarked).
export function toggleBookmark(url, title) {
  if (!isWeb(url)) return false;
  if (isBookmarked(url)) { removeBookmark(url); return false; }
  return addBookmark(url, title);
}

// Day heading for a history entry: "Today", "Yesterday", or a date like "Mon, Dec 7".
export function dayLabel(at, now = Date.now()) {
  const d = new Date(at), n = new Date(now);
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(n) - start(d)) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", ...(d.getFullYear() !== n.getFullYear() ? { year: "numeric" } : {}) });
}

// Case-insensitive match on title or URL.
export function matches(entry, q) {
  const s = String(q ?? "").trim().toLowerCase();
  return !s || entry.title.toLowerCase().includes(s) || entry.url.toLowerCase().includes(s);
}
