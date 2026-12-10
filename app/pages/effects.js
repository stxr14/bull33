import { el, icon } from "../ui/dom.js";
import { isNsfw } from "../lib/nsfw.js";
import { onSettings } from "../lib/settings.js";

// Effects: stxry's own soundboard. The list (myinstants trending, or a search) and every mp3 come through the
// proxy's /sounds and /sound routes, so nothing here talks to a third party directly.
const VOLUME_KEY = "stxry.fxVolume";
const DEBOUNCE_MS = 280;
const UNLOCK_MS = 2000;
const FAV_KEY = "stxry.fxFavs";
export const MAX_FAVS = 200;

const goodSound = (s) => s && typeof s.name === "string" && typeof s.sound === "string" && s.sound.startsWith("/sound?") && s.name.length <= 200 && s.sound.length <= 600;
// Favorite sounds, newest first: [{ name, sound }].
export function readFavs() {
  try {
    const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter(goodSound).map(({ name, sound }) => ({ name, sound })).slice(0, MAX_FAVS) : [];
  } catch { return []; }
}
function writeFavs(list) { try { localStorage.setItem(FAV_KEY, JSON.stringify(list.slice(0, MAX_FAVS))); } catch { /* not fatal */ } }

export function readVolume() {
  try { const v = Number(localStorage.getItem(VOLUME_KEY)); return Number.isFinite(v) && v >= 0 && v <= 1 && localStorage.getItem(VOLUME_KEY) !== null ? v : 0.7; } catch { return 0.7; }
}

export function mount(container, ctx) {
  const page = el("div", "fx");
  const head = el("div", "fx-head");
  const brand = el("div", "fx-brand");
  brand.append(el("span", "fx-brand-a", { text: "stxry" }), el("span", "fx-brand-b", { text: "SOUNDBOARD" }));
  const searchWrap = el("label", "fx-search");
  const search = el("input", "fx-search-input", { type: "text", placeholder: "Search soundboard...", spellcheck: "false", autocomplete: "off", "aria-label": "Search soundboard" });
  searchWrap.append(icon("search", 14), search);
  head.append(brand, searchWrap);

  const scroll = el("div", "fx-scroll");
  // Favorites sit above the trending list (hidden while searching or when there are none).
  const favSection = el("div", "fx-section fx-favs", { hidden: "" });
  const favGrid = el("div", "fx-grid", { role: "list", "aria-label": "Favorites" });
  favSection.append(el("div", "fx-label", { text: "Favorites" }), favGrid);
  const mainLabel = el("div", "fx-label fx-main-label", { text: "Trending", hidden: "" });
  const grid = el("div", "fx-grid", { role: "list" });
  const status = el("div", "fx-status", { role: "status" });
  const sentinel = el("div", "fx-sentinel");
  scroll.append(favSection, mainLabel, grid, status, sentinel);

  const foot = el("div", "fx-foot");
  const stop = el("button", "fx-stop", { type: "button", title: "Stop all sounds", "aria-label": "Stop all sounds" });
  stop.append(icon("square", 13));
  const volIcon = icon("volume-2", 16);
  const vol = el("input", "fx-vol", { type: "range", min: "0", max: "100", step: "1", "aria-label": "Volume" });
  foot.append(volIcon, vol, stop);
  page.append(head, scroll, foot);
  container.append(page);

  let volume = readVolume();
  const paintVol = () => { vol.value = String(Math.round(volume * 100)); vol.style.setProperty("--fill", `${Math.round(volume * 100)}%`); };
  paintVol();
  vol.addEventListener("input", () => {
    volume = Math.min(1, Math.max(0, Number(vol.value) / 100));
    paintVol();
    for (const a of playing.keys()) a.volume = volume;
    try { localStorage.setItem(VOLUME_KEY, String(volume)); } catch { /* not fatal */ }
  });

  // Playback: one sound at a time. Clicking the playing tile stops it; clicking another stops it and starts the new one.
  const playing = new Map(); // Audio -> tile
  function settle(audio) {
    const tile = playing.get(audio);
    playing.delete(audio);
    if (tile && ![...playing.values()].includes(tile)) tile.classList.remove("on");
  }
  function play(tile, url) {
    const wasOn = [...playing.values()].includes(tile);
    stopAll();
    if (wasOn) return;
    const audio = new Audio(url);
    audio.volume = volume;
    playing.set(audio, tile);
    tile.classList.remove("hit"); void tile.offsetWidth; tile.classList.add("on", "hit");
    audio.addEventListener("ended", () => settle(audio));
    audio.addEventListener("error", () => { settle(audio); tile.classList.add("bad"); setTimeout(() => tile.classList.remove("bad"), 900); });
    audio.play().catch(() => settle(audio));
  }
  function stopAll() { for (const a of [...playing.keys()]) { a.pause(); settle(a); } }
  stop.addEventListener("click", () => stopAll());

  // Loading: page by page, the next page when the bottom comes into view.
  let query = "", pageNo = 0, more = true, loading = false, seq = 0, destroyed = false, debounce = 0, offChange = null, wait = 0;
  const base = () => ctx.servers?.current?.base?.replace(/\/$/, "") ?? null;
  const say = (text, kind = "") => { status.textContent = text; status.setAttribute("data-kind", kind); };

  // Favorites: sound path -> { name, sound }, newest first.
  let favs = new Map(readFavs().map((s) => [s.sound, s]));
  const favLabel = (on) => (on ? "Remove from favorites" : "Add to favorites");
  function paintStars(sound) {
    for (const cell of scroll.querySelectorAll(".fx-cell")) {
      if (cell.dataset.sound !== sound) continue;
      const on = favs.has(sound), star = cell.querySelector(".fx-star");
      cell.classList.toggle("fav", on);
      star.setAttribute("aria-pressed", String(on)); star.setAttribute("aria-label", favLabel(on)); star.setAttribute("title", favLabel(on));
    }
  }
  function toggleFav(s) {
    if (favs.has(s.sound)) favs.delete(s.sound);
    else favs = new Map([[s.sound, { name: s.name, sound: s.sound }], ...favs]);
    writeFavs([...favs.values()]);
    paintStars(s.sound);
    renderFavs();
  }
  function renderFavs() {
    const b = base();
    const show = !query && favs.size > 0 && !!b;
    favSection.hidden = !show; mainLabel.hidden = !show;
    if (!show) { favGrid.replaceChildren(); return; }
    // Keep cells that are already there (a playing tile keeps playing); add new ones in order, drop removed ones.
    const have = new Map([...favGrid.children].map((c) => [c.dataset.sound, c]));
    const next = [...favs.values()].map((s, i) => have.get(s.sound) ?? cellFor(s, b, i));
    favGrid.replaceChildren(...next);
  }

  function cellFor(s, b, i) {
    const cell = el("div", "fx-cell", { role: "listitem" });
    cell.dataset.sound = s.sound;
    const t = tileFor(s, b, i);
    const on = favs.has(s.sound);
    const star = el("button", "fx-star", { type: "button", "aria-pressed": String(on), "aria-label": favLabel(on), title: favLabel(on) });
    star.append(icon("star", 14));
    star.addEventListener("click", (e) => { e.stopPropagation(); toggleFav(s); });
    cell.classList.toggle("fav", on);
    cell.append(t, star);
    return cell;
  }

  function tileFor(s, b, i) {
    const nsfw = isNsfw(s.name);
    const t = el("button", nsfw ? "fx-tile fx-nsfw" : "fx-tile", { type: "button", title: nsfw && !page.classList.contains("fx-allow") ? "NSFW sound" : s.name });
    t.style.setProperty("--i", String(i % 36));
    let swallowUntil = 0;
    if (nsfw) {
      // Inappropriate names: solid red, contents blurred, an NSFW tag on top. Still playable.
      const blur = el("span", "fx-blur", { "aria-hidden": "true" });
      blur.append(icon("volume-2", 20), el("span", "fx-name", { text: s.name }));
      t.setAttribute("aria-label", t.getAttribute("title"));
      t.append(blur, el("span", "fx-tag", { text: "NSFW" }));
      // Hovering for 2 s (mouse) or pressing and holding for 2 s (touch, pen) unlocks just this tile, and it stays unlocked.
      // The tag fills up while you hold. The tap that finishes a touch unlock doesn't play the sound.
      let hold = 0, byTouch = false;
      const unlock = () => { t.classList.remove("holding"); t.classList.add("fx-open"); t.setAttribute("title", s.name); t.setAttribute("aria-label", s.name); };
      const begin = (e) => {
        if (t.classList.contains("fx-open")) return;
        clearTimeout(hold); t.classList.add("holding");
        hold = setTimeout(() => { byTouch = e.pointerType !== "mouse"; unlock(); }, UNLOCK_MS);
      };
      const end = () => { clearTimeout(hold); t.classList.remove("holding"); };
      t.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") begin(e); });
      t.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") begin(e); });
      t.addEventListener("pointerleave", end);
      t.addEventListener("pointercancel", end);
      t.addEventListener("pointerup", (e) => {
        if (e.pointerType === "mouse") return;
        end();
        if (byTouch) { byTouch = false; swallowUntil = Date.now() + 600; }
      });
      // A long press would otherwise open the phone's context menu / text callout.
      t.addEventListener("contextmenu", (e) => { if (e.pointerType !== "mouse" || !t.classList.contains("fx-open")) e.preventDefault(); });
      t.dataset.name = s.name;
    } else t.append(icon("volume-2", 20), el("span", "fx-name", { text: s.name }));
    t.addEventListener("click", () => { if (Date.now() < swallowUntil) { swallowUntil = 0; return; } play(t, b + s.sound); });
    return t;
  }

  async function loadMore() {
    if (loading || !more || destroyed) return;
    const b = base();
    if (!b) { say(ctx.servers ? "Proxy offline. Effects needs the stxry proxy." : "Connecting to the proxy...", "warn"); watchServers(); return; }
    loading = true;
    const mine = ++seq, next = pageNo + 1;
    if (!grid.childElementCount) say("Loading sounds...");
    try {
      const r = await fetch(`${b}/sounds?${new URLSearchParams({ q: query, page: String(next) })}`, { credentials: "omit" });
      const data = r.ok ? await r.json() : null;
      if (mine !== seq || destroyed) return;
      if (!data || !Array.isArray(data.sounds)) throw new Error("bad response");
      pageNo = next; more = data.more === true;
      const start = grid.childElementCount;
      grid.append(...data.sounds.filter((s) => s && typeof s.name === "string" && typeof s.sound === "string" && s.sound.startsWith("/sound?")).map((s, i) => cellFor(s, b, start + i)));
      if (!query && pageNo === 1) renderFavs();
      say(grid.childElementCount ? "" : query ? `No sounds found for "${query}"` : "No sounds right now");
    } catch {
      // Stop here (no automatic retry loop) and offer a Retry button.
      if (mine === seq && !destroyed) { failed(); return; }
    } finally {
      if (mine === seq) loading = false;
    }
    // Keep filling until the screen is covered (the observer only fires on changes).
    if (mine === seq && more && !destroyed && sentinel.getBoundingClientRect().top < scroll.getBoundingClientRect().bottom + 400) loadMore();
  }
  function failed() {
    more = false;
    say("Couldn't load sounds.", "warn");
    const retry = el("button", "fx-retry", { type: "button", text: "Retry" });
    retry.addEventListener("click", () => { more = true; say(""); loadMore(); });
    status.append(" ", retry);
  }

  function restart() {
    seq++; loading = false; pageNo = 0; more = true;
    grid.replaceChildren(); say("");
    renderFavs();
    loadMore();
  }
  search.addEventListener("input", () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => { const q = search.value.trim().slice(0, 80); if (q !== query) { query = q; restart(); } }, DEBOUNCE_MS);
  });
  search.addEventListener("keydown", (e) => { if (e.key === "Escape") { search.value = ""; search.dispatchEvent(new Event("input")); } });

  const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) loadMore(); }, { root: scroll, rootMargin: "400px" });
  io.observe(sentinel);

  function watchServers() {
    if (offChange || wait) return;
    const attach = () => { offChange = ctx.servers.onChange(() => { if (base() && !grid.childElementCount && !destroyed) restart(); }); };
    if (ctx.servers) attach();
    else wait = setInterval(() => { if (ctx.servers) { clearInterval(wait); wait = 0; attach(); if (base()) restart(); } }, 500);
  }

  // Allow NSFW (Settings > Privacy, off by default) drops the red/blur treatment for every tile, live.
  const applyNsfw = (s) => {
    const allow = s?.allowNsfw === true;
    page.classList.toggle("fx-allow", allow);
    for (const t of scroll.querySelectorAll(".fx-nsfw:not(.fx-open)")) {
      const label = allow ? t.dataset.name : "NSFW sound";
      t.setAttribute("title", label); t.setAttribute("aria-label", label);
    }
  };
  applyNsfw(ctx.settings);
  const offSettings = onSettings(applyNsfw);

  renderFavs();
  loadMore();

  return {
    title: "Effects",
    onNav(cmd) { if (cmd === "reload") restart(); else if (cmd === "back") ctx.shell?.home?.(); },
    unmount() {
      destroyed = true; seq++;
      clearTimeout(debounce); clearInterval(wait);
      io.disconnect(); offChange?.(); offSettings?.(); stopAll();
      page.remove();
    },
  };
}
