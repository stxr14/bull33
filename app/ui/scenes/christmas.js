import { rng, makeStars, drawStars, drawMoon, moonSpot } from "./common.js";

// Christmas: moonlit snowy village with pines, a cabin, a snowman and falling snow.
const PINE = "#1f3f6e", SNOW_HI = "#eaf4ff", WINDOW = "#ffd27a";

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

export default {
  shooting: true,
  build({ w, h }) {
    const r = rng(7), ground = h * 0.88, moon = moonSpot(w, h);
    const stars = makeStars(r, w, ground, 8600, { x: moon.x, y: moon.y, r: moon.R * 1.15 });
    const snow = [];
    for (let i = 0, c = Math.round((w * h) / 15000); i < c; i++) snow.push({ x: r() * w, y: r() * h, r: 0.8 + r() * 1.8, v: 8 + r() * 14, ph: r() * 6.28, sw: 8 + r() * 14 });
    return { ground, moon, stars, snow };
  },
  paintStatic(b, { w, h, u }, { ground: groundTop, moon }) {
    drawMoon(b, moon.x, moon.y, moon.R);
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
  },
  paint(g, t, env, st) {
    if (env.s.stars) drawStars(g, st.stars, t);
    env.shoot(g, t);
    g.fillStyle = "rgba(255,255,255,0.85)";
    for (const f of st.snow) { g.beginPath(); g.arc(f.x + Math.sin(t * 0.6 + f.ph) * f.sw, f.y, f.r, 0, 7); g.fill(); }
  },
  tick(dt, { w, h }, st) {
    for (const f of st.snow) { f.y += f.v * dt; if (f.y > h + 4) { f.y = -4; f.x = Math.random() * w; } }
  },
};
