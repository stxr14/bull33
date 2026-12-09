import { el } from "../dom.js";

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// An offscreen canvas (XHTML namespace, see dom.js).
export function canvas(w, h) {
  const c = el("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

// Twinkling stars spread over the top `limit` px, skipping a keep-out circle (the moon).
export function makeStars(r, w, limit, per, avoid) {
  const out = [];
  for (let i = 0, n = Math.round((w * limit) / per); i < n; i++) {
    const x = r() * w, y = r() * (limit - 6);
    if (avoid && Math.hypot(x - avoid.x, y - avoid.y) < avoid.r) continue;
    out.push({ x, y, r: r() < 0.06 ? 1.5 + r() * 0.6 : 0.4 + r() * 0.9, ph: r() * 6.28, sp: 0.6 + r() * 2.2 });
  }
  return out;
}
export function drawStars(g, stars, t, color = "#dcecff") {
  g.fillStyle = color;
  for (const st of stars) {
    g.globalAlpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * st.sp + st.ph));
    g.beginPath(); g.arc(st.x, st.y, st.r, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}

export function drawMoon(g, cx, cy, R) {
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

export const moonSpot = (w, h) => { const R = clamp(Math.min(w, h) * 0.11, 34, 110); return { x: w - R * 1.9, y: R * 1.9, R }; };

// Shooting stars: spawn() every 6-14 s, draw() each frame.
export function shootingStars() {
  let list = [], next = 5;
  return {
    tick(clock, env) {
      list = list.filter((x) => clock - x.t0 < x.life);
      if (clock < next) return;
      next = clock + 6 + Math.random() * 8;
      const { w, h, u } = env, dir = Math.random() < 0.5 ? 1 : -1, a = 0.45 + Math.random() * 0.35;
      list.push({ x: w * (0.1 + Math.random() * 0.8), y: Math.random() * h * 0.35, dx: Math.cos(a) * dir, dy: Math.sin(a), speed: 650 * u + 150, len: 150 * u + 40, life: 0.9, t0: clock });
    },
    draw(g, t, u) {
      for (const sh of list) {
        const p = (t - sh.t0) / sh.life; if (p < 0 || p > 1) continue;
        const d = sh.speed * (t - sh.t0), hx = sh.x + sh.dx * d, hy = sh.y + sh.dy * d, len = sh.len * Math.sin(Math.PI * p);
        const tail = g.createLinearGradient(hx, hy, hx - sh.dx * len, hy - sh.dy * len);
        tail.addColorStop(0, `rgba(235,246,255,${1 - p * 0.4})`); tail.addColorStop(1, "rgba(160,205,255,0)");
        g.strokeStyle = tail; g.lineWidth = 2 * u + 0.5; g.lineCap = "round";
        g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx - sh.dx * len, hy - sh.dy * len); g.stroke();
        g.fillStyle = "#fff"; g.beginPath(); g.arc(hx, hy, 1.6 * u + 0.4, 0, 7); g.fill();
      }
    },
  };
}
