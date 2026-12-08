import { el, icon } from "./dom.js";
import { onSettings } from "../lib/settings.js";
import { toNavigation } from "../lib/url.js";
import { mountScene, applyTheme } from "./scene.js";
import { loadPage } from "./router.js";
import { createDock } from "./dock.js";
import { titleFor, nextActiveAfterClose, cycle } from "./tabs.js";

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
  pill.append(icon("lock", 14), urlbar, el("i", "urlbar-load"));
  bar.append(backBtn, fwdBtn, reloadBtn, pill);

  const views = el("div", "views");
  let dock = null; // created once the shell object exists
  views.append(sceneHost);
  shellEl.append(strip, bar, views);
  root.append(shellEl);

  const tabs = [];
  let active = null, nextId = 1;
  const scene = mountScene(sceneHost, ctx.settings);

  // Tabs are keyed DOM nodes so opening/closing can animate; the indicator slides under the active tab.
  const tabNodes = new Map();
  const indicator = el("i", "tab-ind");
  tabsEl.append(indicator);
  const motion = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  function placeIndicator() {
    const node = active && tabNodes.get(active.id);
    if (!node) { indicator.style.opacity = "0"; return; }
    indicator.style.opacity = "1";
    indicator.style.width = `${node.offsetWidth - 24}px`;
    indicator.style.transform = `translateX(${node.offsetLeft + 12}px)`;
  }
  function tabNode(t) {
    const node = el("div", "tab", { role: "tab", "data-id": String(t.id) });
    const close = el("button", "tab-close", { type: "button" });
    close.append(icon("x", 13));
    close.addEventListener("click", (e) => { e.stopPropagation(); shell.closeTab(t.id); });
    node.append(icon("globe", 14), el("span", "tab-title"), close);
    node.addEventListener("click", () => shell.activate(t.id));
    node.addEventListener("auxclick", (e) => { if (e.button === 1) shell.closeTab(t.id); });
    node.addEventListener("transitionend", (e) => { if (e.target === node) placeIndicator(); });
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
      const drop = () => { if (!gone) { gone = true; node.remove(); placeIndicator(); } };
      if (!motion()) drop();
      else {
        requestAnimationFrame(() => node.classList.add("tab-leaving"));
        node.addEventListener("transitionend", drop, { once: true });
        setTimeout(drop, 260);
      }
    }
    let prev = indicator;
    for (const t of tabs) {
      let node = tabNodes.get(t.id);
      if (!node) { node = tabNode(t); tabNodes.set(t.id, node); }
      if (prev.nextSibling !== node) prev.after(node);
      prev = node;
      node.classList.toggle("active", t === active);
      node.setAttribute("aria-selected", String(t === active));
      node.setAttribute("title", t.title);
      node.querySelector(".tab-title").textContent = t.title;
      node.querySelector(".tab-close").setAttribute("aria-label", `Close ${t.title}`);
    }
    requestAnimationFrame(placeIndicator);
    syncLoading();
    dock?.setActive(active?.url);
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
      setTitle(t) { tab.title = String(t ?? "").slice(0, 200) || titleFor(tab.url); renderTabs(); },
      setLoading(v) { tab.loading = !!v; if (tab === active) syncLoading(); },
      setUrl(u) { tab.url = String(u ?? "").slice(0, 4000); if (tab === active && document.activeElement !== urlbar) urlbar.value = tab.url; },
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
  const onFs = () => {
    const on = !!document.fullscreenElement;
    fsBtn.replaceChildren(icon(on ? "minimize-2" : "maximize-2", 15));
    fsBtn.setAttribute("title", on ? "Exit fullscreen" : "Fullscreen");
  };
  document.addEventListener("fullscreenchange", onFs);
  fsBtn.addEventListener("click", () => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.().catch(() => {});
    } catch { /* fullscreen not permitted */ }
  });
  urlbar.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); urlbar.blur(); shell.open(urlbar.value); }
    if (e.key === "Escape") { urlbar.blur(); syncUrlbar(); }
  });
  urlbar.addEventListener("focus", () => urlbar.select());

  const cleanups = [() => document.removeEventListener("fullscreenchange", onFs)];
  const onKey = (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    const typing = e.target?.tagName === "TEXTAREA" || e.target?.isContentEditable;
    if ((k === "t" || k === "w") && (e.repeat || typing)) return;
    if (k === "t") { e.preventDefault(); shell.open(NEW_TAB, { newTab: true }); }
    else if (k === "w") { e.preventDefault(); if (active) shell.closeTab(active.id); }
    else if (k === "l") { e.preventDefault(); urlbar.focus(); urlbar.select(); }
    else if (e.key === "Tab") { e.preventDefault(); const id = cycle(tabs.map((t) => t.id), active?.id, e.shiftKey ? -1 : 1); if (id != null) shell.activate(id); }
  };
  document.addEventListener("keydown", onKey);
  addEventListener("resize", placeIndicator);
  cleanups.push(() => removeEventListener("resize", placeIndicator));
  cleanups.push(() => document.removeEventListener("keydown", onKey));

  // Prevent Close + Disguise follow the settings live
  const beforeUnload = (e) => { e.preventDefault(); e.returnValue = ""; };
  let guarded = false, iconLink = null;
  function applySettings(s) {
    applyTheme(root, s);
    scene.update(s);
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

  await shell.open(NEW_TAB, { newTab: true });
  return shell;
}
