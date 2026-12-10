// Browser shortcuts stxry handles itself instead of letting the real browser act on them.
// Returns a command name, "block" for shortcuts that are swallowed (DevTools, view-source, save, print), or null.
// proxy/public/index.html carries a copy of this mapping (it runs on the proxy origin); keep the two in step.
export function shortcutFor({ key = "", code = "", ctrlKey = false, metaKey = false, shiftKey = false, altKey = false } = {}) {
  const mod = ctrlKey || metaKey;
  const k = String(key).toLowerCase();
  if (k === "f12") return "block";
  if (k === "f5") return "reload";
  if (altKey && !mod) {
    if (k === "arrowleft") return "back";
    if (k === "arrowright") return "forward";
    if (k === "home") return "home";
    return null;
  }
  if (!mod || altKey) return null;
  if (k === "tab") return shiftKey ? "prev" : "next";
  if (shiftKey) {
    if (k === "i" || k === "j" || k === "c") return "block";
    if (k === "t") return "newtab";
    if (k === "r") return "reload";
    if (k === "o") return "bookmarks";
    return null;
  }
  if (k === "t" || k === "n") return "newtab";
  if (k === "w") return "close";
  if (k === "l" || k === "e" || k === "k") return "address";
  if (k === "r") return "reload";
  if (k === "h") return "history";
  if (k === "d") return "bookmark";
  if (k === "u" || k === "s" || k === "p") return "block";
  if (k === "[") return "back";
  if (k === "]") return "forward";
  if (/^digit[1-9]$/i.test(code) || /^[1-9]$/.test(k)) return `tab${(code.match(/\d/) || [k])[0]}`;
  return null;
}
