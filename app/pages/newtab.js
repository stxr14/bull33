import { el, icon } from "../ui/dom.js";
import { faviconUrl, fallbackBadge } from "../ui/icons.js";
import { toNavigation } from "../lib/url.js";
import { saveSettings, onSettings } from "../lib/settings.js";

// Builds a shortcut face: the site's real favicon, swapped for a letter badge if it fails or comes back blank.
function siteFace(s) {
  const face = el("span", "nt-tile-face");
  const badge = () => {
    const b = fallbackBadge(s.name, s.url);
    const n = el("span", "nt-badge", { text: b.letter, style: `background:${b.color}` });
    face.replaceChildren(n);
  };
  const src = faviconUrl(s.url);
  if (!src) { badge(); return face; }
  const img = el("img", "nt-fav", { src, alt: "", width: "28", height: "28", referrerpolicy: "no-referrer", loading: "lazy", decoding: "async" });
  img.addEventListener("error", badge, { once: true });
  img.addEventListener("load", () => { if (img.naturalWidth <= 1) badge(); else face.classList.add("loaded"); }, { once: true });
  face.append(img);
  // DuckDuckGo answers unknown hosts with a 404 placeholder image; when CORS lets us see the status, show the badge instead.
  fetch(src, { mode: "cors", referrerPolicy: "no-referrer" })
    .then((res) => { if (!res.ok) badge(); })
    .catch(() => { /* CORS blocked: keep the plain <img> behaviour */ });
  return face;
}

// New Tab page: "stxry browser" wordmark, search box and shortcut tiles. Shell handle comes from ctx.shell.
export function mount(container, ctx) {
  const page = el("div", "nt nt-enter");
  const enterTimer = setTimeout(() => page.classList.remove("nt-enter"), 1600); // entrance plays once, not on re-renders
  const name = el("h1", "nt-name", { "aria-label": "stxry browser" });
  name.append(el("span", "nt-name-a", { text: "stxry" }), " ", el("span", "nt-name-b", { text: "browser" }));

  // Optional clock under the wordmark (12/24 h follows the clock24 setting).
  const clock = el("div", "nt-clock", { "aria-live": "off" });
  const clockTime = el("span", "nt-clock-time"), clockDate = el("span", "nt-clock-date");
  clock.append(clockTime, clockDate);
  let clockTimer = 0;
  const tickClock = () => {
    const d = new Date();
    clockTime.textContent = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", hour12: !ctx.settings.clock24 });
    clockDate.textContent = d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  };
  const syncClock = () => {
    clearInterval(clockTimer); clockTimer = 0;
    clock.classList.toggle("hidden", !ctx.settings.showClock);
    if (ctx.settings.showClock) { tickClock(); clockTimer = setInterval(tickClock, 1000); }
  };

  const searchWrap = el("div", "nt-search-wrap");
  const search = el("input", "nt-search", { type: "text", placeholder: "Search or enter URL", spellcheck: "false", autocomplete: "off", autocapitalize: "off", "aria-label": "Search or enter URL" });
  const mag = icon("search", 18); mag.classList.add("nt-mag");
  searchWrap.append(mag, search);

  const grid = el("div", "nt-grid");
  page.append(name, clock, searchWrap, grid);
  syncClock();
  container.append(page);

  let menu = null;
  const closeMenu = () => { menu?.remove(); menu = null; };
  const openUrl = (url, newTab = false) => ctx.shell?.open(url, { newTab });
  const openShortcut = (url) => openUrl(url, ctx.settings.shortcutTarget === "new");

  function showMenu(x, y, shortcut) {
    closeMenu();
    const box = page.getBoundingClientRect();
    menu = el("div", "nt-menu", { role: "menu" });
    const item = (label, fn) => {
      const b = el("button", "nt-menu-item", { type: "button", role: "menuitem", text: label });
      b.addEventListener("click", () => { closeMenu(); fn(); });
      return b;
    };
    menu.append(
      item("Open in new tab", () => openUrl(shortcut.url, true)),
      item("Remove", () => {
        const next = (ctx.settings.shortcuts ?? []).filter((s) => !(s.url === shortcut.url && s.name === shortcut.name));
        saveSettings({ shortcuts: next }); // the onSettings subscription re-renders the tiles
      }),
    );
    page.append(menu);
    const w = menu.offsetWidth || 160, h = menu.offsetHeight || 80;
    menu.style.left = `${Math.max(4, Math.min(x - box.left, box.width - w - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y - box.top, box.height - h - 4))}px`;
    menu.querySelector("button")?.focus();
  }

  function renderTiles(list = ctx.settings.shortcuts ?? []) {
    grid.style.setProperty("--cols", String(list.length <= 8 ? 4 : 6)); // 8 tiles read best as two rows of 4
    grid.replaceChildren(...list.map((s, i) => {
      const tile = el("button", "nt-tile", { type: "button", title: s.name, style: `--i:${i}` });
      tile.append(siteFace(s), el("span", "nt-tile-label", { text: s.name }));
      tile.addEventListener("click", () => openShortcut(s.url));
      tile.addEventListener("contextmenu", (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, s); });
      return tile;
    }));
  }
  renderTiles();
  let lastList = JSON.stringify(ctx.settings.shortcuts ?? []);
  const offSettings = onSettings((s) => {
    const sig = JSON.stringify(s.shortcuts ?? []);
    if (sig !== lastList) { lastList = sig; renderTiles(s.shortcuts ?? []); }
    syncClock();
  });

  search.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (!search.value.trim()) return;
    const nav = toNavigation(search.value, ctx.settings.engine);
    search.value = "";
    openUrl(nav.url);
  });

  const onDocDown = (e) => { if (menu && !menu.contains(e.target)) closeMenu(); };
  const onKey = (e) => { if (e.key === "Escape" && menu) closeMenu(); };
  document.addEventListener("pointerdown", onDocDown, true);
  document.addEventListener("keydown", onKey);

  return {
    title: "New Tab",
    unmount() {
      clearTimeout(enterTimer); clearInterval(clockTimer);
      offSettings();
      document.removeEventListener("pointerdown", onDocDown, true);
      document.removeEventListener("keydown", onKey);
      page.remove();
    },
  };
}
