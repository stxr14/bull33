import { el, icon } from "./dom.js";
import { onSettings, saveSettings, isRestorableUrl, MAX_SAVED_TABS } from "../lib/settings.js";
import { createDevtoolsLock, lockForced } from "../lib/devtools.js";
import { promptText, silentAnswer, permissionMemory } from "../lib/security.js";
import { securityPrompt } from "./prompt.js";
import { toNavigation } from "../lib/url.js";
import { effectiveTheme, msToNextMidnight } from "../lib/seasonal.js";
import { mountScene, applyTheme } from "./scene.js";
import { loadPage } from "./router.js";
import { createDock } from "./dock.js";
import { titleFor, nextActiveAfterClose, cycle, isHttpUrl } from "./tabs.js";
import { addVisit, isBookmarked, toggleBookmark, onPlaces, clearHistory } from "../lib/places.js";
import { shortcutFor } from "./keys.js";

const NEW_TAB = "stxry://newtab";

// Builds the browser shell. Shell = { open, openOrFocus, closeTab, activate, attachServers, tabs, destroy }.
export async function mountShell(root, ctx) {
  const defaultTitle = document.title;
  const sceneHost = el("div", "scene");
  const shellEl = el("div", "shell");

  const strip = el("div", "tabstrip");
  const tabsEl = el("div", "tabs", { role: "tablist" });
  const newBtn = el("button", "tab-new", { type: "button", "aria-label": "New tab", title: "New tab (Ctrl+T)" });
  newBtn.append(icon("plus", 16));
  const fsBtn = el("button", "tool tab-full", { type: "button", "aria-label": "Toggle fullscreen", title: "Fullscreen" });
  fsBtn.append(icon("maximize-2", 15));
  strip.append(tabsEl, newBtn, fsBtn);

  const bar = el("div", "toolbar");
  const mk = (name, label) => { const b = el("button", "tool", { type: "button", "aria-label": label, title: label }); b.append(icon(name, 17)); return b; };
  const backBtn = mk("arrow-left", "Back"), fwdBtn = mk("arrow-right", "Forward"), reloadBtn = mk("rotate-cw", "Reload");
  const pill = el("div", "urlbar-wrap");
  const urlbar = el("input", "urlbar", { type: "text", placeholder: "Search or enter URL", spellcheck: "false", autocomplete: "off", autocapitalize: "off", "aria-label": "Address" });
  // Bookmark star: only on web pages; filled when the page is bookmarked.
  const starBtn = el("button", "url-star", { type: "button", "aria-label": "Bookmark this page", title: "Bookmark this page (Ctrl+D)", "aria-pressed": "false" });
  starBtn.append(icon("star", 15));
  pill.append(icon("lock", 14), urlbar, starBtn, el("i", "urlbar-load"));
  const histBtn = mk("history", "History"), marksBtn = mk("bookmark", "Bookmarks");
  histBtn.title = "History (Ctrl+H)"; marksBtn.title = "Bookmarks (Ctrl+Shift+O)";
  histBtn.classList.add("tool-side"); marksBtn.classList.add("tool-side");
  bar.append(backBtn, fwdBtn, reloadBtn, pill, marksBtn, histBtn);

  const views = el("div", "views");
  let dock = null; // created once the shell object exists
  views.append(sceneHost);
  shellEl.append(strip, bar, views);
  root.append(shellEl);

  const tabs = [];
  let active = null, nextId = 1, locked = false, booting = true;
  const scene = mountScene(sceneHost, ctx.settings);

  // Tabs are keyed DOM nodes so opening/closing can animate.
  const tabNodes = new Map();
  const motion = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  function tabNode(t) {
    const node = el("div", "tab", { role: "tab", "data-id": String(t.id) });
    const close = el("button", "tab-close", { type: "button" });
    close.append(icon("x", 13));
    close.addEventListener("click", (e) => { e.stopPropagation(); shell.closeTab(t.id); });
    node.append(icon("globe", 14), el("span", "tab-title"), close);
    node.addEventListener("click", () => shell.activate(t.id));
    node.addEventListener("auxclick", (e) => { if (e.button === 1) shell.closeTab(t.id); });
    if (motion()) { node.classList.add("tab-enter"); requestAnimationFrame(() => requestAnimationFrame(() => node.classList.remove("tab-enter"))); }
    return node;
  }
  function renderTabs() {
    for (const [id, node] of tabNodes) {
      if (tabs.some((t) => t.id === id)) continue;
      tabNodes.delete(id);
      // Leaving tabs stop being ".tab" right away so state and selectors only see live tabs.
      node.setAttribute("class", "tab-ghost");
      node.removeAttribute("role");
      let gone = false;
      const drop = () => { if (!gone) { gone = true; node.remove(); } };
      if (!motion()) drop();
      else {
        requestAnimationFrame(() => node.classList.add("tab-leaving"));
        node.addEventListener("transitionend", drop, { once: true });
        setTimeout(drop, 260);
      }
    }
    let prev = null;
    for (const t of tabs) {
      let node = tabNodes.get(t.id);
      if (!node) { node = tabNode(t); tabNodes.set(t.id, node); }
      if (prev ? prev.nextSibling !== node : tabsEl.firstChild !== node) { if (prev) prev.after(node); else tabsEl.prepend(node); }
      prev = node;
      node.classList.toggle("active", t === active);
      node.setAttribute("aria-selected", String(t === active));
      node.setAttribute("title", t.title);
      node.querySelector(".tab-title").textContent = t.title;
      node.querySelector(".tab-close").setAttribute("aria-label", `Close ${t.title}`);
    }
    syncLoading();
    syncStar();
    saveTabs();
    dock?.setActive(active?.url);
  }
  // Restore tabs on start: keep the open tab URLs in settings (web pages and stxry:// pages only).
  // The exact page each tab is on (proxied pages report their navigations) and which tab was in front, so a reload or crash
  // comes back to the same place.
  const sigOf = (urls, at) => JSON.stringify([urls, at]);
  let savedSig = sigOf(ctx.settings.savedTabs ?? [], ctx.settings.savedActive ?? 0);
  function saveTabs() {
    if (!ctx.settings.restoreTabs || locked || booting) return;
    const keep = tabs.filter((t) => isRestorableUrl(t.url)).slice(0, MAX_SAVED_TABS);
    const urls = keep.map((t) => t.url);
    const at = Math.max(0, keep.indexOf(active));
    const sig = sigOf(urls, at);
    if (sig === savedSig) return;
    savedSig = sig;
    try { saveSettings({ savedTabs: urls, savedActive: at }); } catch { /* not fatal */ }
  }
  function syncStar() {
    const web = !!active && isHttpUrl(active.url);
    starBtn.hidden = !web;
    const on = web && isBookmarked(active.url);
    starBtn.classList.toggle("on", on);
    starBtn.setAttribute("aria-pressed", String(on));
    starBtn.setAttribute("aria-label", on ? "Remove bookmark" : "Bookmark this page");
    starBtn.setAttribute("title", on ? "Remove bookmark (Ctrl+D)" : "Bookmark this page (Ctrl+D)");
  }
  function syncLoading() { pill.classList.toggle("loading", !!active?.loading); }
  function syncUrlbar() {
    if (active && document.activeElement !== urlbar) urlbar.value = active.url === NEW_TAB ? "" : active.url;
  }
  function makeTab(url) {
    const tab = {
      id: nextId++, title: titleFor(url), url, page: null, nav: 0,
      view: el("div", "view hidden"),
      // Pages call these to report their own title/URL (e.g. the proxy frame navigating).
      setTitle(t) {
        tab.title = String(t ?? "").slice(0, 200) || titleFor(tab.url); renderTabs();
        if (!locked && isHttpUrl(tab.url)) addVisit(tab.url, tab.title);
      },
      setLoading(v) { tab.loading = !!v; if (tab === active) syncLoading(); },
      setUrl(u) {
        tab.url = String(u ?? "").slice(0, 4000);
        if (tab === active) { if (document.activeElement !== urlbar) urlbar.value = tab.url; syncStar(); }
        saveTabs();
      },
    };
    views.append(tab.view);
    return tab;
  }

  async function navigate(tab, url) {
    const token = ++tab.nav;
    try { tab.page?.unmount?.(); } catch { /* page teardown must not break navigation */ }
    tab.page = null;
    tab.view.replaceChildren();
    tab.url = url; tab.title = titleFor(url); tab.loading = false;
    renderTabs();
    if (tab === active) { urlbar.value = url === NEW_TAB ? "" : url; }
    let page;
    try {
      const mod = await loadPage(url);
      if (token !== tab.nav || !tabs.includes(tab)) return;
      page = await mod.mount(tab.view, ctx, tab);
    } catch (err) {
      if (token !== tab.nav) return;
      const box = el("div", "placeholder");
      box.append(el("strong", "", { text: "Couldn't load this page" }), el("span", "", { text: String(err?.message ?? err).slice(0, 200) }));
      tab.view.replaceChildren(box);
    }
    if (token !== tab.nav || !tabs.includes(tab)) { try { page?.unmount?.(); } catch { /* ignore */ } return; }
    tab.page = page ?? null;
    if (page?.title) tab.title = String(page.title).slice(0, 200);
    renderTabs();
  }

  const shell = {
    tabs,
    get active() { return active; },
    activate(id) {
      const tab = tabs.find((t) => t.id === id);
      if (!tab) return;
      active = tab;
      if (tab.pending) { tab.pending = false; navigate(tab, tab.url); }
      for (const t of tabs) {
        const show = t === tab, was = !t.view.classList.contains("hidden");
        t.view.classList.toggle("hidden", !show);
        if (show && !was) { t.view.classList.remove("view-in"); void t.view.offsetWidth; t.view.classList.add("view-in"); }
      }
      renderTabs(); syncUrlbar();
      if (document.activeElement === urlbar) urlbar.value = tab.url === NEW_TAB ? "" : tab.url;
    },
    async open(input, { newTab = false } = {}) {
      const nav = toNavigation(input, ctx.settings?.engine);
      let tab = active;
      if (newTab || !tab) { tab = makeTab(nav.url); tabs.push(tab); }
      shell.activate(tab.id);
      await navigate(tab, nav.url);
      return tab;
    },
    openOrFocus(url) {
      const found = tabs.find((t) => t.url === url);
      if (found) { shell.activate(found.id); return Promise.resolve(found); }
      return shell.open(url, { newTab: true });
    },
    closeTab(id) {
      const tab = tabs.find((t) => t.id === id);
      if (!tab) return;
      const next = nextActiveAfterClose(tabs.map((t) => t.id), id, active?.id);
      tab.nav++;
      try { tab.page?.unmount?.(); } catch { /* ignore */ }
      tab.view.remove();
      tabs.splice(tabs.indexOf(tab), 1);
      if (next == null) { active = null; shell.open(NEW_TAB, { newTab: true }); return; }
      if (active === tab) { active = null; }
      shell.activate(next);
    },
    attachServers(monitor) { dock?.attach(monitor); },
    destroy() { cleanups.forEach((fn) => fn()); scene.destroy(); dock?.destroy(); sceneHost.remove(); shellEl.remove(); },
  };
  ctx.shell = shell; // lets pages (e.g. New Tab) open URLs
  dock = createDock(ctx, shell);
  shellEl.append(dock.el);

  // toolbar actions
  const nav = (cmd) => active?.page?.onNav?.(cmd);
  backBtn.addEventListener("click", () => nav("back"));
  fwdBtn.addEventListener("click", () => nav("forward"));
  reloadBtn.addEventListener("click", () => nav("reload"));
  newBtn.addEventListener("click", () => shell.open(NEW_TAB, { newTab: true }));
  histBtn.addEventListener("click", () => shell.openOrFocus("stxry://history"));
  marksBtn.addEventListener("click", () => shell.openOrFocus("stxry://bookmarks"));
  const bookmarkActive = () => {
    if (!active || locked || !isHttpUrl(active.url)) return;
    const on = toggleBookmark(active.url, active.title);
    syncStar();
    starBtn.classList.remove("pop"); void starBtn.getBoundingClientRect(); if (on) starBtn.classList.add("pop");
  };
  starBtn.addEventListener("click", bookmarkActive);
  const onFs = () => {
    const on = !!document.fullscreenElement;
    fsBtn.replaceChildren(icon(on ? "minimize-2" : "maximize-2", 15));
    fsBtn.setAttribute("title", on ? "Exit fullscreen" : "Fullscreen");
  };
  document.addEventListener("fullscreenchange", onFs);
  fsBtn.addEventListener("click", () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      // In fullscreen, Keyboard Lock lets stxry take Ctrl+T/W/N/Tab, which browsers otherwise keep for themselves.
      else document.documentElement.requestFullscreen?.().then(() => navigator.keyboard?.lock?.(["KeyT", "KeyW", "KeyN", "KeyL", "Tab"])).catch(() => {});
    } catch { /* fullscreen not permitted */ }
  });
  urlbar.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); urlbar.blur(); shell.open(urlbar.value); }
    if (e.key === "Escape") { urlbar.blur(); syncUrlbar(); }
  });
  urlbar.addEventListener("focus", () => urlbar.select());

  const cleanups = [() => document.removeEventListener("fullscreenchange", onFs), onPlaces(() => syncStar())];
  // Home: the tab goes back to the New Tab page (Back on a page with no history lands here).
  // Pages may hold a wrapper of their tab (Effects does), so match the tab itself or a tab it inherits from.
  shell.home = (tab = active) => {
    const t = tab && tabs.find((x) => x === tab || Object.prototype.isPrototypeOf.call(x, tab));
    if (t && !locked) navigate(t, NEW_TAB);
  };
  // Shortcuts act on stxry, never on the real browser; proxied pages forward theirs here (see pages/web.js).
  shell.shortcut = (cmd, { repeat = false } = {}) => {
    if (locked || !cmd) return;
    if (repeat && (cmd === "newtab" || cmd === "close")) return;
    if (cmd === "newtab") shell.open(NEW_TAB, { newTab: true });
    else if (cmd === "close") { if (active) shell.closeTab(active.id); }
    else if (cmd === "address") { urlbar.focus(); urlbar.select(); }
    else if (cmd === "home") shell.home();
    else if (cmd === "history") shell.openOrFocus("stxry://history");
    else if (cmd === "bookmarks") shell.openOrFocus("stxry://bookmarks");
    else if (cmd === "bookmark") bookmarkActive();
    else if (cmd === "back" || cmd === "forward" || cmd === "reload") nav(cmd);
    else if (cmd === "next" || cmd === "prev") { const id = cycle(tabs.map((t) => t.id), active?.id, cmd === "prev" ? -1 : 1); if (id != null) shell.activate(id); }
    else if (/^tab[1-9]$/.test(cmd)) { const n = Number(cmd.slice(3)); const t = n === 9 ? tabs[tabs.length - 1] : tabs[n - 1]; if (t) shell.activate(t.id); }
  };
  const onKey = (e) => {
    const cmd = shortcutFor(e);
    if (!cmd) return;
    const typing = e.target?.tagName === "TEXTAREA" || e.target?.tagName === "INPUT" || e.target?.isContentEditable;
    // Alt+arrows and Ctrl+[ ] edit text in fields; leave them alone there.
    if (typing && (cmd === "back" || cmd === "forward")) return;
    e.preventDefault();
    if (cmd !== "block") shell.shortcut(cmd, { repeat: e.repeat });
  };
  document.addEventListener("keydown", onKey, true);
  cleanups.push(() => document.removeEventListener("keydown", onKey, true));

  // Prevent Close + Disguise follow the settings live
  const beforeUnload = (e) => { e.preventDefault(); e.returnValue = ""; };
  let guarded = false, iconLink = null;
  let lastSettings = ctx.settings, dayTimer = 0;
  function applySettings(s) {
    lastSettings = s;
    applyTheme(root, s);
    scene.update({ ...s, theme: effectiveTheme(s) });
    if (s.preventClose && !guarded) { addEventListener("beforeunload", beforeUnload); guarded = true; }
    if (!s.preventClose && guarded) { removeEventListener("beforeunload", beforeUnload); guarded = false; }
    document.title = s.disguise?.title || defaultTitle;
    iconLink?.remove(); iconLink = null;
    const href = s.disguise?.icon;
    if (href && /^https:\/\//i.test(href)) {
      iconLink = el("link", "", { rel: "icon", href });
      (document.head ?? root).append(iconLink);
    }
  }
  applySettings(ctx.settings);
  // Re-check the seasonal theme at each local midnight.
  const armDay = () => { dayTimer = setTimeout(() => { applySettings(lastSettings); armDay(); }, msToNextMidnight() + 1000); };
  armDay();
  cleanups.push(() => clearTimeout(dayTimer));
  cleanups.push(onSettings((s) => applySettings(s)));
  cleanups.push(() => { if (guarded) removeEventListener("beforeunload", beforeUnload); });

  // ctx.servers may be null if the user skipped boot; attach as soon as it appears (main.js also calls attachServers).
  if (ctx.servers) shell.attachServers(ctx.servers);
  else {
    let tries = 0;
    const timer = setInterval(() => {
      if (ctx.servers) { shell.attachServers(ctx.servers); clearInterval(timer); }
      else if (++tries > 240) clearInterval(timer);
    }, 500);
    cleanups.push(() => clearInterval(timer));
  }

  // Security prompts from proxied pages (downloads, pop-ups, external apps, permissions).
  const perms = permissionMemory();
  const asking = new Map(); // the same request can arrive from several frames; ask once
  ctx.security = {
    ask(req) {
      if (asking.has(req.id)) return asking.get(req.id);
      const p = (async () => {
        if (locked) return false;
        if (req.kind === "permission" && perms.get(req) !== undefined) return perms.get(req);
        const silent = ctx.settings.askPrompts === false ? silentAnswer(req) : null;
        let yes = silent;
        if (yes === null) {
          const t = promptText(req);
          yes = await securityPrompt(root, { ...t, iconName: "shield" });
        }
        if (req.kind === "permission") perms.set(req, yes);
        if (req.kind === "popup") { if (yes) shell.open(req.url, { newTab: true }); return false; } // the shell opens it, not the frame
        return yes;
      })();
      asking.set(req.id, p);
      p.finally(() => setTimeout(() => asking.delete(req.id), 5000));
      return p;
    },
  };

  // DevTools lock: once detected the app goes black until reload, and every proxied frame is torn down.
  let lockEl = null;
  function lockdown() {
    if (locked) return;
    locked = true;
    scene.setPaused(true);
    for (const t of tabs) { t.nav++; try { t.page?.unmount?.(); } catch { /* ignore */ } t.page = null; t.view.replaceChildren(); }
    for (const f of root.querySelectorAll("iframe")) f.remove();
    lockEl = el("div", "dt-lock", { role: "alert" });
    const badge = el("div", "dt-lock-badge"); badge.append(icon("lock", 26));
    lockEl.append(badge, el("strong", "", { text: "Developer tools are restricted" }), el("span", "", { text: "Close developer tools and reload to continue" }));
    root.append(lockEl);
  }
  cleanups.push(onSettings((s) => { savedSig = sigOf(s.savedTabs ?? [], s.savedActive ?? 0); saveTabs(); }));
  const devtools = createDevtoolsLock({ onDetect: lockdown });
  devtools.setEnabled(lockForced(location.hostname, ctx.settings.devtoolsLock));
  cleanups.push(onSettings((s) => devtools.setEnabled(lockForced(location.hostname, s.devtoolsLock))));
  cleanups.push(() => devtools.destroy());
  ctx.devtools = devtools; // window.stxry.devtools.simulate() is the e2e hook

  // Clear history on close: forget the tab session when the page goes away.
  const onHide = () => {
    if (!ctx.settings.clearHistoryOnClose) return;
    try { sessionStorage.clear(); } catch { /* ignore */ }
    try { saveSettings({ savedTabs: [], savedActive: 0 }); } catch { /* ignore */ }
    clearHistory();
  };
  addEventListener("pagehide", onHide);
  cleanups.push(() => removeEventListener("pagehide", onHide));

  // Restore: every tab comes back with its title strip, but only the front tab loads now; the rest load when first opened.
  const restore = ctx.settings.restoreTabs ? (ctx.settings.savedTabs ?? []).filter(isRestorableUrl) : [];
  if (restore.length) {
    for (const url of restore) { const t = makeTab(url); t.pending = true; tabs.push(t); }
    const front = tabs[Math.min(Math.max(0, ctx.settings.savedActive ?? 0), tabs.length - 1)];
    front.pending = false;
    shell.activate(front.id);
    await navigate(front, front.url);
  } else await shell.open(NEW_TAB, { newTab: true });
  booting = false;
  saveTabs();
  return shell;
}
