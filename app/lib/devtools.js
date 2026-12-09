// Best-effort DevTools deterrence. A page can't truly block DevTools; this only hides the app while they look open.

const GAP = 160;       // docked DevTools are wider/taller than this
const TOOLBAR = 200;   // browser chrome above the page (tabs, address bar, bookmarks) stays under this

// Pure check on window dimensions. Browser zoom scales inner* but not outer*, so the gap must not be
// explained by zoom: a side dock makes width stretch more than height, a bottom dock leaves extra height
// after removing zoom and the toolbar.
export function looksDocked({ outerWidth: ow, innerWidth: iw, outerHeight: oh, innerHeight: ih, fullscreen = false } = {}) {
  if (fullscreen || !(ow > 0 && iw > 0 && oh > 0 && ih > 0)) return false;
  const rw = ow / iw, rh = oh / ih;
  // Docked DevTools leave the page a real share of the window; a page far smaller than its window
  // (embedded webviews, app panes) is not DevTools.
  const side = ow - iw > GAP && rw - rh > 0.1 && iw / ow >= 0.4;
  const bottom = oh - ih > GAP && oh - ih * rw > TOOLBAR && ih / oh >= 0.3;
  return side || bottom;
}

// The lock is forced on. Only a local test server (Playwright, which DevTools detectors can see) may turn it off.
export function lockForced(hostname, setting) {
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(String(hostname || ""));
  return !(local && setting === false);
}

// Console getter trap: when DevTools is open, its console reads the logged error's stack.
function errorTrap() {
  let hit = false;
  try {
    const probe = new Error(" ");
    Object.defineProperty(probe, "stack", { get() { hit = true; return ""; } });
    console.debug(probe);
  } catch { /* ignore */ }
  return hit;
}

// Element trap: the console's element preview reads id, and some engines call toString on logged objects.
function elementTrap(doc) {
  let hit = false;
  try {
    const node = doc.createElementNS("http://www.w3.org/1999/xhtml", "div");
    Object.defineProperty(node, "id", { get() { hit = true; return ""; } });
    const obj = { toString() { hit = true; return ""; } };
    console.debug(node, obj);
  } catch { /* ignore */ }
  return hit;
}

// Timing check: formatting a table is near-free with no console attached, slow when DevTools renders it.
const TABLE = Array.from({ length: 60 }, (_, i) => ({ a: i, b: "x".repeat(8), c: i * 2 }));
export function timingSuspicious(tableMs, baseMs) { return tableMs > 12 && tableMs > baseMs * 20; }
function timingTrap(now) {
  try {
    const t0 = now(); (() => {})(); const base = now() - t0 + 0.05;
    const t1 = now(); console.table(TABLE); const table = now() - t1;
    return timingSuspicious(table, base);
  } catch { return false; }
}

// Keys that open DevTools, view-source, save or print.
export function isDevtoolsShortcut(e) {
  const mod = e.ctrlKey || e.metaKey;
  const code = e.code || "";
  if (e.key === "F12" || code === "F12") return true;
  if (mod && e.shiftKey && ["KeyI", "KeyJ", "KeyC"].includes(code)) return true;
  if (e.metaKey && e.altKey && ["KeyI", "KeyJ", "KeyC"].includes(code)) return true; // macOS Cmd+Opt+I/J/C
  if (mod && !e.shiftKey && ["KeyU", "KeyS", "KeyP"].includes(code)) return true;
  return false;
}

const isTextField = (t) => !!t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.localName || ""));

// Starts the lock. onDetect() runs once on the first detection; the lock then stays on until reload.
// Returns { setEnabled, simulate, tripped, destroy }.
export function createDevtoolsLock({ onDetect, interval = 1000, win = window, doc = document, now = () => performance.now() } = {}) {
  let enabled = false, tripped = false, timer = 0, ticks = 0, slowHits = 0;
  const trip = () => { if (tripped) return; tripped = true; clearInterval(timer); timer = 0; onDetect?.(); };
  const check = () => {
    if (!enabled || tripped) return;
    ticks++;
    const docked = looksDocked({ outerWidth: win.outerWidth, innerWidth: win.innerWidth, outerHeight: win.outerHeight, innerHeight: win.innerHeight, fullscreen: !!doc.fullscreenElement });
    if (docked || errorTrap() || elementTrap(doc)) return trip();
    if (ticks % 2 === 0) { // timing is rate-limited to every 2 s and needs two slow runs in a row
      slowHits = timingTrap(now) ? slowHits + 1 : 0;
      if (slowHits >= 2) trip();
    }
  };
  const onKey = (e) => { if (enabled && isDevtoolsShortcut(e)) { e.preventDefault(); e.stopPropagation(); } };
  const onMenu = (e) => { if (enabled && !isTextField(e.target) && !e.defaultPrevented) e.preventDefault(); };
  const onDrag = (e) => { if (enabled && /^img$/i.test(e.target?.localName || "")) e.preventDefault(); };
  doc.addEventListener("keydown", onKey, true);
  doc.addEventListener("contextmenu", onMenu);
  doc.addEventListener("dragstart", onDrag, true);
  return {
    get tripped() { return tripped; },
    setEnabled(v) {
      enabled = !!v;
      clearInterval(timer); timer = 0;
      if (enabled && !tripped) { timer = setInterval(check, interval); check(); }
    },
    // Test hook: fakes a detection.
    simulate() { trip(); },
    destroy() { clearInterval(timer); doc.removeEventListener("keydown", onKey, true); doc.removeEventListener("contextmenu", onMenu); doc.removeEventListener("dragstart", onDrag, true); },
  };
}
