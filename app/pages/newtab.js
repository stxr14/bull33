import { el } from "../ui/dom.js";
import { icon } from "../ui/icons.js";
import { toNavigation } from "../lib/url.js";
import { saveSettings, onSettings } from "../lib/settings.js";

const SVG_NS = "http://www.w3.org/2000/svg";

// Parses static icon markup into a live SVG node (never via innerHTML, since the app runs in an SVG document).
function svgNode(markup) {
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  return document.importNode(doc.documentElement, true);
}

const MAGNIFIER = `<svg xmlns="${SVG_NS}" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>`;

// New Tab page: stxr14 wordmark, search box and shortcut tiles. Shell handle comes from ctx.shell.
export function mount(container, ctx) {
  const page = el("div", "nt");
  const name = el("h1", "nt-name", { text: "stxr14" });

  const searchWrap = el("div", "nt-search-wrap");
  const search = el("input", "nt-search", { type: "text", placeholder: "Search or enter URL", spellcheck: "false", autocomplete: "off", autocapitalize: "off", "aria-label": "Search or enter URL" });
  const mag = el("span", "nt-mag"); mag.setAttribute("aria-hidden", "true");
  mag.append(svgNode(MAGNIFIER));
  searchWrap.append(mag, search);

  const grid = el("div", "nt-grid");
  page.append(name, searchWrap, grid);
  container.append(page);

  let menu = null;
  const closeMenu = () => { menu?.remove(); menu = null; };
  const openUrl = (url, newTab = false) => ctx.shell?.open(url, { newTab });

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
    grid.replaceChildren(...list.map((s) => {
      const tile = el("button", "nt-tile", { type: "button", title: s.name });
      const face = el("span", "nt-tile-face");
      face.append(svgNode(icon(s.icon)));
      tile.append(face, el("span", "nt-tile-label", { text: s.name }));
      tile.addEventListener("click", () => openUrl(s.url));
      tile.addEventListener("contextmenu", (e) => { e.preventDefault(); showMenu(e.clientX, e.clientY, s); });
      return tile;
    }));
  }
  renderTiles();
  const offSettings = onSettings((s) => renderTiles(s.shortcuts ?? []));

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
      offSettings();
      document.removeEventListener("pointerdown", onDocDown, true);
      document.removeEventListener("keydown", onKey);
      page.remove();
    },
  };
}
