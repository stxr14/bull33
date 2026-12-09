import { el, icon } from "../ui/dom.js";
import { mount as mountWeb } from "./web.js";
import { GAMES, gameById, BEST_KEY } from "../lib/games.js";
import { internalRoute } from "../ui/tabs.js";

const originOf = (base) => { try { return new URL(base).origin; } catch { return null; } };

export function readBest(id) {
  try { const n = Number(localStorage.getItem(BEST_KEY(id))); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; } catch { return 0; }
}
function writeBest(id, n) {
  try { if (n > readBest(id)) localStorage.setItem(BEST_KEY(id), String(Math.floor(n))); } catch { /* storage unavailable */ }
}

// Thumbnail painters: small, flat, on-palette previews drawn on a canvas (logical size 192x112).
const W = 192, H = 112;
function sky(c) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#2a6db8"); g.addColorStop(1, "#0b2c58");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
const PAINT = {
  snake(c) {
    sky(c);
    c.strokeStyle = "rgba(255,255,255,0.05)"; c.lineWidth = 1;
    for (let x = 12; x < W; x += 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 8; y < H; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    const pts = [[30, 84], [30, 52], [78, 52], [78, 84], [126, 84], [126, 36]];
    const g = c.createLinearGradient(30, 0, 150, 0);
    g.addColorStop(0, "#38a9ff"); g.addColorStop(1, "#bfe9ff");
    c.lineWidth = 13; c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = g;
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
    c.fillStyle = "#0b2c58";
    c.beginPath(); c.arc(121, 33, 2.4, 0, 7); c.arc(131, 33, 2.4, 0, 7); c.fill();
    c.shadowColor = "#ff8da4"; c.shadowBlur = 14; c.fillStyle = "#ff8da4";
    c.beginPath(); c.arc(160, 36, 7, 0, 7); c.fill(); c.shadowBlur = 0;
  },
  "2048"(c) {
    sky(c);
    const t = [[2, "#d8efff", "#1a4a80"], [4, "#a9d8ff", "#1a4a80"], [8, "#6cc0ff", "#fff"], [16, "#38a0f5", "#fff"], [32, "#2f86e0", "#fff"], [64, "#6b7cf0", "#fff"], [128, "#9a6cf0", "#fff"], [256, "#ff8dc0", "#fff"]];
    const s = 38, gap = 6, ox = (W - (4 * s + 3 * gap)) / 2, oy = (H - (2 * s + gap)) / 2;
    c.font = "700 15px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    t.slice(0, 8).forEach(([v, bg, fg], i) => {
      const x = ox + (i % 4) * (s + gap), y = oy + Math.floor(i / 4) * (s + gap);
      c.fillStyle = bg; rr(c, x, y, s, s, 8); c.fill();
      c.fillStyle = fg; c.fillText(String(v), x + s / 2, y + s / 2 + 1);
    });
  },
  flap(c) {
    sky(c);
    const pipe = (x, top, gap) => {
      const g = c.createLinearGradient(x, 0, x + 30, 0);
      g.addColorStop(0, "#5fe0cf"); g.addColorStop(1, "#1fa59b"); c.fillStyle = g;
      rr(c, x, -8, 30, top + 8, 5); c.fill();
      rr(c, x, top + gap, 30, H, 5); c.fill();
    };
    pipe(96, 30, 44); pipe(160, 52, 44);
    c.save(); c.translate(52, 56); c.rotate(-0.25);
    c.fillStyle = "#ffe08a"; c.beginPath(); c.arc(0, 0, 12, 0, 7); c.fill();
    c.fillStyle = "#ffb347"; c.beginPath(); c.ellipse(-3, 3, 7, 4.5, -0.4, 0, 7); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(5, -4, 4, 0, 7); c.fill();
    c.fillStyle = "#0b2c58"; c.beginPath(); c.arc(6.2, -4, 1.8, 0, 7); c.fill();
    c.fillStyle = "#ff8da4"; c.beginPath(); c.moveTo(10, 1); c.lineTo(18, 3); c.lineTo(10, 6); c.fill();
    c.restore();
  },
};

function thumb(game) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = el("canvas", "gm-thumb", { width: String(W * dpr), height: String(H * dpr), "aria-hidden": "true" });
  const c = cv.getContext("2d");
  c.scale(dpr, dpr);
  try { PAINT[game.id]?.(c); } catch { /* drawing is decorative */ }
  return cv;
}

function mountHub(container, ctx) {
  const page = el("div", "gm");
  const head = el("header", "gm-head");
  const badge = el("span", "gm-badge"); badge.append(icon("gamepad-2", 22));
  const titles = el("div", "gm-titles");
  titles.append(el("h1", "gm-title", { text: "Games" }), el("p", "gm-sub", { text: "Quick games that run right in your browser." }));
  head.append(badge, titles);
  const grid = el("div", "gm-grid");
  const bests = new Map();
  GAMES.forEach((g, i) => {
    const card = el("button", "gm-card", { type: "button", "data-game": g.id, "aria-label": `Play ${g.name}`, style: `--i:${i}` });
    const media = el("span", "gm-media");
    const play = el("span", "gm-play"); play.append(icon("play", 18));
    media.append(thumb(g), play);
    const best = el("span", "gm-best");
    const trophy = icon("trophy", 13);
    const val = el("span", "gm-best-val");
    best.append(trophy, val);
    bests.set(g.id, val);
    const row = el("span", "gm-row");
    row.append(el("span", "gm-name", { text: g.name }), best);
    card.append(media, row, el("span", "gm-blurb", { text: g.blurb }));
    card.addEventListener("click", () => ctx.shell?.open(`stxry://games/${g.id}`, { newTab: true }));
    grid.append(card);
  });
  const refresh = () => bests.forEach((val, id) => { const b = readBest(id); val.textContent = b ? `Best ${b}` : "No score yet"; });
  refresh();
  addEventListener("focus", refresh);
  page.append(head, grid);
  container.append(page);
  return { title: "Games", unmount() { removeEventListener("focus", refresh); page.remove(); } };
}

// A game runs in an iframe the proxy serves from /games/<file>, using the web view's frame, fallback, retry and sign-in.
function mountGame(container, ctx, tab, game) {
  const fake = Object.create(tab ?? null, {
    setUrl: { value: () => {} },
    setTitle: { value: () => {} },
  });
  const web = mountWeb(container, ctx, fake, { src: (base) => `${base.replace(/\/$/, "")}/games/${game.file}` });
  const onMessage = (e) => {
    const frame = web.frame();
    if (!frame || e.source !== frame.contentWindow) return;
    const base = ctx.servers?.current?.base;
    if (!base || e.origin !== originOf(base)) return;
    const d = e.data;
    if (!d || typeof d.type !== "string") return;
    if (d.type === "stxry:ready") { try { frame.focus(); } catch { /* ignore */ } }
    else if (d.type === "stxry:score" && d.id === game.id && Number.isFinite(d.best)) writeBest(game.id, Math.min(d.best, 1e9));
  };
  addEventListener("message", onMessage);
  return {
    title: game.name,
    onNav: web.onNav,
    unmount() { removeEventListener("message", onMessage); web.unmount(); },
  };
}

export function mount(container, ctx, tab) {
  const r = internalRoute(tab?.url ?? "stxry://games");
  const game = r?.key === "games" && r.sub ? gameById(r.sub) : null;
  return game ? mountGame(container, ctx, tab, game) : mountHub(container, ctx);
}
