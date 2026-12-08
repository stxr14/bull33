import { el } from "./dom.js";

const THEMES = ["christmas", "night", "orbs"];
const PINE = "#1f3f6e", SNOW_HI = "#eaf4ff", WINDOW = "#ffd27a";

export function applyTheme(root, settings) {
  root.setAttribute("data-theme", THEMES.includes(settings?.theme) ? settings.theme : "christmas");
}

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---- static scenery (drawn once into a cached canvas) ----
function pine(g, x, base, H, u) {
  const tiers = 4, w0 = H * 0.2;
  g.fillStyle = PINE; g.fillRect(x - 3 * u, base - H * 0.08, 6 * u, H * 0.1);
  for (let i = 0; i < tiers; i++) {
    const top = base - H + (i * H * 0.62) / tiers * 0.95, bot = base - H * 0.1 - (tiers - 1 - i) * H * 0.18;
    const wd = w0 * (0.55 + i * 0.3), hh = bot - top;
    g.fillStyle = PINE; g.beginPath(); g.moveTo(x, top); g.lineTo(x - wd, bot); g.lineTo(x + wd, bot); g.closePath(); g.fill();
    const cap = 0.22;
    g.fillStyle = SNOW_HI; g.beginPath();
    g.moveTo(x, top); g.lineTo(x - wd * cap, top + hh * cap); g.lineTo(x - wd * cap * 0.4, top + hh * (cap - 0.07));
    g.lineTo(x, top + hh * (cap + 0.04)); g.lineTo(x + wd * cap * 0.4, top + hh * (cap - 0.07)); g.lineTo(x + wd * cap, top + hh * cap); g.closePath(); g.fill();
  }
}

function drawHouse(g, x, base, u) {
  const bw = 150 * u, bh = 74 * u, left = x - bw / 2, top = base - bh;
  g.fillStyle = "#2a5490"; g.fillRect(left, top, bw, bh);
  g.fillStyle = "rgba(255,255,255,0.06)"; g.fillRect(left, top, bw, bh * 0.15);
  g.fillStyle = "#1a3560"; g.fillRect(left + bw * 0.72, top - 46 * u, 16 * u, 34 * u);        // chimney
  g.fillStyle = SNOW_HI; g.fillRect(left + bw * 0.72 - 2 * u, top - 50 * u, 20 * u, 6 * u);
  g.fillStyle = "#1a3560"; g.beginPath(); g.moveTo(left - 12 * u, top + 2 * u); g.lineTo(x, top - 52 * u); g.lineTo(left + bw + 12 * u, top + 2 * u); g.closePath(); g.fill();
  g.fillStyle = SNOW_HI; g.beginPath(); g.moveTo(left - 12 * u, top + 2 * u); g.lineTo(x, top - 52 * u); g.lineTo(left + bw + 12 * u, top + 2 * u);
  g.lineTo(left + bw + 5 * u, top - 3 * u); g.lineTo(x + 4 * u, top - 43 * u); g.lineTo(x - 4 * u, top - 43 * u); g.lineTo(left - 5 * u, top - 3 * u); g.closePath(); g.fill();
  const win = (wx) => {
    g.save(); g.shadowColor = "rgba(255,210,122,0.9)"; g.shadowBlur = 22 * u; g.fillStyle = WINDOW; g.fillRect(wx, top + 20 * u, 26 * u, 24 * u); g.restore();
    g.fillStyle = "#1a3560"; g.fillRect(wx + 12 * u, top + 20 * u, 2 * u, 24 * u); g.fillRect(wx, top + 31 * u, 26 * u, 2 * u);
    g.fillStyle = SNOW_HI; g.fillRect(wx - 3 * u, top + 44 * u, 32 * u, 4 * u);
  };
  win(left + 16 * u); win(left + bw - 42 * u);
  g.fillStyle = "#14294d"; g.fillRect(x - 11 * u, base - 38 * u, 22 * u, 38 * u);
  g.fillStyle = WINDOW; g.beginPath(); g.arc(x + 6 * u, base - 19 * u, 1.8 * u, 0, 7); g.fill();
  const glow = g.createRadialGradient(x, base, 0, x, base, 60 * u);
  glow.addColorStop(0, "rgba(255,210,122,0.35)"); glow.addColorStop(1, "rgba(255,210,122,0)");
  g.fillStyle = glow; g.fillRect(x - 60 * u, base - 30 * u, 120 * u, 60 * u);
}

function drawSnowman(g, x, base, u) {
  const body = (cx, cy, r) => {
    const gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#cfe6ff");
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  };
  g.strokeStyle = "#5a4a3a"; g.lineWidth = 2.2 * u; g.lineCap = "round";
  g.beginPath(); g.moveTo(x - 17 * u, base - 38 * u); g.lineTo(x - 36 * u, base - 52 * u); g.moveTo(x + 17 * u, base - 38 * u); g.lineTo(x + 36 * u, base - 50 * u); g.stroke();
  body(x, base - 20 * u, 22 * u); body(x, base - 50 * u, 16 * u); body(x, base - 72 * u, 11.5 * u);
  g.fillStyle = PINE; g.fillRect(x - 10 * u, base - 92 * u, 20 * u, 12 * u); g.fillRect(x - 14 * u, base - 82 * u, 28 * u, 3.5 * u);
  g.fillStyle = "#ff6b8a"; g.fillRect(x - 12 * u, base - 62 * u, 24 * u, 4.5 * u);
  g.fillStyle = "#14294d";
  for (const [dx, dy] of [[-4, -74], [4, -74]]) { g.beginPath(); g.arc(x + dx * u, base + dy * u, 1.4 * u, 0, 7); g.fill(); }
  for (const dy of [-52, -44, -34]) { g.beginPath(); g.arc(x, base + dy * u, 1.6 * u, 0, 7); g.fill(); }
  g.fillStyle = "#ff9f43"; g.beginPath(); g.moveTo(x, base - 71 * u); g.lineTo(x + 11 * u, base - 69 * u); g.lineTo(x, base - 67.5 * u); g.closePath(); g.fill();
}

function drawMiniTree(g, x, base, u) {
  g.fillStyle = "#4a3a2e"; g.fillRect(x - 3 * u, base - 8 * u, 6 * u, 8 * u);
  const tiers = [[34, 52, 28], [25, 76, 22], [16, 98, 17]];
  tiers.forEach(([hw, top, hh], i) => {
    const bot = base - 6 * u - i * 22 * u, t = base - top * u;
    g.fillStyle = "#2a5f9e"; g.beginPath(); g.moveTo(x, t); g.lineTo(x - hw * u * 0.8, bot); g.lineTo(x + hw * u * 0.8, bot); g.closePath(); g.fill();
    g.fillStyle = SNOW_HI; g.beginPath(); g.moveTo(x, t); g.lineTo(x - hw * u * 0.3, t + hh * u * 0.5); g.lineTo(x + hw * u * 0.3, t + hh * u * 0.5); g.closePath(); g.fill();
  });
  const cols = ["#ffd27a", "#ff6b8a", "#7cc4ff", "#ffd27a", "#ff6b8a"];
  [[-14, -18], [10, -26], [-6, -42], [13, -52], [-2, -66]].forEach(([dx, dy], i) => { g.fillStyle = cols[i]; g.beginPath(); g.arc(x + dx * u, base + dy * u, 2.6 * u, 0, 7); g.fill(); });
  g.save(); g.shadowColor = WINDOW; g.shadowBlur = 12 * u; g.fillStyle = WINDOW;
  g.beginPath();
  for (let k = 0; k < 10; k++) { const r = k % 2 ? 3 * u : 7 * u, a = (k * Math.PI) / 5 - Math.PI / 2; g.lineTo(x + Math.cos(a) * r, base - 98 * u - 3 * u + Math.sin(a) * r); }
  g.closePath(); g.fill(); g.restore();
}

function drawGift(g, x, base, u) {
  const s = 26 * u;
  g.fillStyle = "#ff6b8a"; g.fillRect(x, base - s, s, s);
  g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(x, base - s, s, s * 0.22);
  g.fillStyle = "#ffe9a8"; g.fillRect(x + s * 0.42, base - s, s * 0.16, s); g.fillRect(x, base - s * 0.58, s, s * 0.16);
  g.beginPath(); g.ellipse(x + s * 0.34, base - s - 3 * u, 6 * u, 4 * u, -0.5, 0, 7); g.ellipse(x + s * 0.66, base - s - 3 * u, 6 * u, 4 * u, 0.5, 0, 7); g.fill();
}

function drawMoon(g, cx, cy, R) {
  const glow = g.createRadialGradient(cx, cy, R * 0.8, cx, cy, R * 3.4);
  glow.addColorStop(0, "rgba(150,200,255,0.34)"); glow.addColorStop(0.3, "rgba(150,200,255,0.16)"); glow.addColorStop(0.65, "rgba(150,200,255,0.05)"); glow.addColorStop(1, "rgba(150,200,255,0)");
  g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, R * 3.4, 0, 7); g.fill();
  const disc = g.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
  disc.addColorStop(0, "#f4f9ff"); disc.addColorStop(1, "#d3e5ff");
  g.fillStyle = disc; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
  for (const [dx, dy, r] of [[-0.3, -0.22, 0.2], [0.3, 0.1, 0.14], [-0.08, 0.42, 0.17], [0.38, -0.36, 0.09]]) {
    g.fillStyle = "rgba(140,172,212,0.34)"; g.beginPath(); g.arc(cx + dx * R, cy + dy * R, r * R, 0, 7); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = Math.max(1, R * 0.02); g.beginPath(); g.arc(cx + dx * R, cy + dy * R, r * R, 0.2, 2.6); g.stroke();
  }
  g.restore();
}

function cssVar(node, name, fallback) {
  try { return getComputedStyle(node).getPropertyValue(name).trim() || fallback; } catch { return fallback; }
}

// One full-size canvas behind the shell. Returns { update(settings), destroy() }.
export function mountScene(container, settings) {
  const canvas = el("canvas", "scene-canvas");
  container.append(canvas);
  const g = canvas.getContext("2d");
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  let s = { ...settings };
  let w = 0, h = 0, dpr = 1, u = 1, bg = null, stars = [], snow = [], orbs = [], shoots = [];
  let raf = 0, last = 0, clock = 0, nextShoot = 5, destroyed = false, builtTheme = null;
  const rand = rng(1412);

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
    builtTheme = s.theme;
    const r = rng(7);
    const groundTop = s.theme === "christmas" ? h * 0.88 : h;
    const R = clamp(Math.min(w, h) * 0.11, 34, 110), mx = w - R * 1.9, my = R * 1.9;
    stars = [];
    const n = Math.round((w * h) / 8600); // ~30% sparser than before
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * (groundTop - 6);
      if (Math.hypot(x - mx, y - my) < R * 1.15) continue;
      stars.push({ x, y, r: r() < 0.06 ? 1.5 + r() * 0.6 : 0.4 + r() * 0.9, ph: r() * 6.28, sp: 0.6 + r() * 2.2 });
    }
    snow = [];
    if (s.theme === "christmas") for (let i = 0, c = Math.round((w * h) / 15000); i < c; i++) snow.push({ x: r() * w, y: r() * h, r: 0.8 + r() * 1.8, v: 8 + r() * 14, ph: r() * 6.28, sw: 8 + r() * 14 });
    orbs = [];
    if (s.theme === "orbs") {
      for (let i = 0; i < 6; i++) orbs.push({ x: r() * w, y: r() * h, r: (140 + r() * 180) * u, a: 0.1 + r() * 0.1, ph: r() * 6.28, sp: 0.05 + r() * 0.07, big: true });
      for (let i = 0, c = Math.round((w * h) / 28000); i < c; i++) orbs.push({ x: r() * w, y: r() * h, r: 2 + r() * 4, a: 0.5 + r() * 0.4, ph: r() * 6.28, sp: 0.1 + r() * 0.2, big: false });
    }
    // cached static layer
    bg = el("canvas"); bg.width = canvas.width; bg.height = canvas.height;
    const b = bg.getContext("2d"); b.scale(dpr, dpr);
    const top = cssVar(container, "--bg-0", "#0b1a33"), bot = cssVar(container, "--bg-1", "#12294d");
    const sky = b.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, top); sky.addColorStop(1, bot);
    b.fillStyle = sky; b.fillRect(0, 0, w, h);
    if (s.theme === "orbs") return;
    drawMoon(b, mx, my, R);
    if (s.theme !== "christmas") return;
    const base = groundTop + 6 * u;
    for (const [fx, fh] of [[0.03, 0.36], [0.085, 0.25], [0.12, 0.17], [0.97, 0.33], [0.925, 0.23], [0.885, 0.15]]) pine(b, w * fx, base, h * fh, u);
    const wave = (x) => groundTop + Math.sin(x * 0.011) * 5 * u + Math.sin(x * 0.029 + 1.3) * 3 * u;
    b.beginPath(); b.moveTo(0, h); b.lineTo(0, wave(0));
    for (let x = 0; x <= w + 6; x += 6) b.lineTo(x, wave(x));
    b.lineTo(w, h); b.closePath();
    const gr = b.createLinearGradient(0, groundTop - 8 * u, 0, h); gr.addColorStop(0, "#cfe6ff"); gr.addColorStop(1, "#9cc7f2");
    b.fillStyle = gr; b.fill();
    b.strokeStyle = "rgba(255,255,255,0.75)"; b.lineWidth = 2; b.beginPath();
    for (let x = 0; x <= w + 6; x += 6) (x ? b.lineTo(x, wave(x)) : b.moveTo(x, wave(x)));
    b.stroke();
    const feet = groundTop + (h - groundTop) * 0.5;
    drawMiniTree(b, w * 0.15, feet, u); drawGift(b, w * 0.15 + 46 * u, feet + 4 * u, u);
    drawHouse(b, w * 0.8, feet, u); drawSnowman(b, w * 0.9, feet + 2 * u, u);
  }

  function frame(t) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    if (bg) g.drawImage(bg, 0, 0, w, h);
    if (s.theme === "orbs") {
      g.globalCompositeOperation = "lighter";
      for (const o of orbs) {
        const x = o.x + Math.sin(t * o.sp + o.ph) * 60 * u, y = o.y + Math.cos(t * o.sp * 0.8 + o.ph) * 40 * u;
        const rad = o.big ? o.r : o.r * 4;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, `rgba(${o.big ? "56,169,255" : "190,225,255"},${o.a})`); gr.addColorStop(1, "rgba(56,169,255,0)");
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
      }
      g.globalCompositeOperation = "source-over";
      return;
    }
    if (s.stars) {
      g.fillStyle = "#dcecff";
      for (const st of stars) {
        g.globalAlpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * st.sp + st.ph));
        g.beginPath(); g.arc(st.x, st.y, st.r, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
    }
    if (s.shootingStars) {
      for (const sh of shoots) {
        const p = (t - sh.t0) / sh.life; if (p < 0 || p > 1) continue;
        const d = sh.speed * (t - sh.t0), hx = sh.x + sh.dx * d, hy = sh.y + sh.dy * d, len = sh.len * Math.sin(Math.PI * p);
        const tail = g.createLinearGradient(hx, hy, hx - sh.dx * len, hy - sh.dy * len);
        tail.addColorStop(0, `rgba(235,246,255,${1 - p * 0.4})`); tail.addColorStop(1, "rgba(160,205,255,0)");
        g.strokeStyle = tail; g.lineWidth = 2 * u + 0.5; g.lineCap = "round";
        g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - sh.dx * len, hy - sh.dy * len); g.stroke();
        g.fillStyle = "#fff"; g.beginPath(); g.arc(hx, hy, 1.6 * u + 0.4, 0, 7); g.fill();
      }
    }
    if (snow.length) {
      g.fillStyle = "rgba(255,255,255,0.85)";
      for (const f of snow) { g.beginPath(); g.arc(f.x + Math.sin(t * 0.6 + f.ph) * f.sw, f.y, f.r, 0, 7); g.fill(); }
    }
  }

  function step(now) {
    raf = 0; if (destroyed || document.hidden) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now; clock += dt;
    for (const f of snow) { f.y += f.v * dt; if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; } }
    shoots = shoots.filter((x) => clock - x.t0 < x.life);
    if (s.shootingStars && s.theme !== "orbs" && clock >= nextShoot) {
      nextShoot = clock + 6 + Math.random() * 8; // every 6-14 s
      const dir = Math.random() < 0.5 ? 1 : -1, a = 0.45 + Math.random() * 0.35;
      shoots.push({ x: w * (0.1 + Math.random() * 0.8), y: Math.random() * h * 0.35, dx: Math.cos(a) * dir, dy: Math.sin(a), speed: 650 * u + 150, len: 150 * u + 40, life: 0.9, t0: clock });
    }
    frame(clock);
    raf = requestAnimationFrame(step);
  }

  function start() {
    if (reduce || destroyed || raf || document.hidden || !w) return;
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
      if (s.theme !== builtTheme) build();
      frame(clock);
    },
    destroy() { destroyed = true; stop(); ro?.disconnect(); document.removeEventListener("visibilitychange", onVis); canvas.remove(); },
  };
}
