import { el } from "./dom.js";
import { THEMES, ACCENTS } from "../lib/settings.js";
import { effectiveTheme } from "../lib/seasonal.js";
import { clamp, shootingStars } from "./scenes/common.js";
import christmas from "./scenes/christmas.js";
import night from "./scenes/night.js";
import orbs from "./scenes/orbs.js";
import aurora from "./scenes/aurora.js";
import ocean from "./scenes/ocean.js";
import galaxy from "./scenes/galaxy.js";
import snowfall from "./scenes/snowfall.js";
import minimal from "./scenes/minimal.js";

export const SCENES = Object.freeze({ christmas, night, orbs, aurora, ocean, galaxy, snowfall, minimal });

const pick = (v, list, d) => (list.includes(v) ? v : d);

// Mirrors appearance settings onto the root as data-* attributes the stylesheet keys off.
export function applyTheme(root, s) {
  root.setAttribute("data-theme", pick(effectiveTheme(s), THEMES, "christmas"));
  root.setAttribute("data-accent", pick(s?.accent, ACCENTS, "sky"));
  root.setAttribute("data-motion", pick(s?.animations, ["full", "reduced", "off"], "full"));
  root.setAttribute("data-scale", String(pick(s?.uiScale, [90, 100, 110], 100)));
  root.setAttribute("data-tiles", pick(s?.tileSize, ["small", "medium", "large"], "medium"));
  root.setAttribute("data-labels", s?.tileLabels === false ? "off" : "on");
}

function cssVar(node, name, fallback) {
  try { return getComputedStyle(node).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}

// One full-size canvas behind the shell. Returns { update(settings), setPaused(bool), destroy() }.
// The loop stops when the page is hidden, paused (DevTools lock), animations are off, or the OS asks for reduced motion.
export function mountScene(container, settings) {
  const canvas = el("canvas", "scene-canvas");
  container.append(canvas);
  const g = canvas.getContext("2d");
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let s = { ...settings };
  let w = 0, h = 0, dpr = 1, u = 1, bg = null, mod = null, st = null, builtFor = "";
  let raf = 0, last = 0, clock = 0, destroyed = false, paused = false;
  const shoots = shootingStars();
  const env = { get w() { return w; }, get h() { return h; }, get u() { return u; }, get s() { return s; }, shoot: (gg, t) => { if (s.shootingStars && mod?.shooting && s.animations === "full") shoots.draw(gg, t, u); } };

  const animated = () => !reduce && !paused && s.animations !== "off" && !mod?.still;

  function layout() {
    const rect = container.getBoundingClientRect();
    const nw = Math.round(rect.width), nh = Math.round(rect.height);
    if (!nw || !nh) return false;
    w = nw; h = nh; dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    u = clamp(Math.min(w / 1100, h / 760), 0.45, 1.4);
    return true;
  }

  function build() {
    mod = SCENES[s.theme] ?? christmas;
    builtFor = `${s.theme}:${w}x${h}`;
    st = mod.build?.(env) ?? {};
    bg = el("canvas"); bg.width = canvas.width; bg.height = canvas.height;
    const b = bg.getContext("2d"); b.scale(dpr, dpr);
    const sky = b.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, cssVar(container, "--bg-0", "#0b1a33")); sky.addColorStop(1, cssVar(container, "--bg-1", "#12294d"));
    b.fillStyle = sky; b.fillRect(0, 0, w, h);
    mod.paintStatic?.(b, env, st);
  }

  function frame(t) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (bg) g.drawImage(bg, 0, 0, w, h);
    mod?.paint?.(g, t, env, st);
  }

  function step(now) {
    raf = 0; if (destroyed || document.hidden || !animated()) return;
    let dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    if (s.animations === "reduced") dt *= 0.5; // reduced: same scene, half speed, no shooting stars
    last = now; clock += dt;
    mod.tick?.(dt, env, st);
    if (s.animations === "full") shoots.tick(clock, env);
    frame(clock);
    raf = requestAnimationFrame(step);
  }

  function start() {
    if (destroyed || raf || document.hidden || !w || !animated()) return;
    last = 0; raf = requestAnimationFrame(step);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  function rebuild() { if (!layout()) return; build(); frame(clock); start(); }

  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => rebuild()) : null;
  ro?.observe(container);
  const onVis = () => { if (document.hidden) stop(); else start(); };
  document.addEventListener("visibilitychange", onVis);
  rebuild();

  return {
    update(next) {
      s = { ...s, ...next };
      if (!w) return;
      // theme tokens apply to the root first, so read the sky colours after the attribute changed
      if (`${s.theme}:${w}x${h}` !== builtFor) build();
      frame(clock);
      if (animated()) start(); else stop();
    },
    setPaused(v) { paused = !!v; if (paused) stop(); else start(); },
    get running() { return !!raf; },
    destroy() { destroyed = true; stop(); ro?.disconnect(); document.removeEventListener("visibilitychange", onVis); canvas.remove(); },
  };
}
