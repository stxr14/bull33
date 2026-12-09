import { rng, canvas } from "./common.js";

// Galaxy: dense starfield in three drifting depth layers over a faint blue spiral nebula.
const LAYERS = [[0.55, 2.2, 0.5], [0.3, 5, 0.8], [0.15, 10, 1.25]]; // share of stars, px/s drift, size

export default {
  shooting: true,
  build({ w, h, u }) {
    const r = rng(21), n = Math.round((w * h) / 2600), stars = [];
    for (const [share, v, size] of LAYERS) for (let i = 0; i < n * share; i++) stars.push({ x: r() * w, y: r() * h, v: v * u, r: size * (0.6 + r() * 0.6), ph: r() * 6.28, sp: 0.5 + r() * 2 });
    return { stars, r };
  },
  paintStatic(b, { w, h, u }) {
    const r = rng(3), S = 3, low = canvas(w / S, h / S), x = low.getContext("2d");
    const cx = w * 0.72 / S, cy = h * 0.3 / S, R = Math.min(w, h) * 0.38 / S;
    x.globalCompositeOperation = "lighter";
    x.translate(cx, cy); x.rotate(-0.38); x.scale(1, 0.46);
    const blob = (px, py, rad, rgb, a) => {
      const gr = x.createRadialGradient(px, py, 0, px, py, rad);
      gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = gr; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
    };
    for (let arm = 0; arm < 2; arm++) {
      for (let i = 0; i < 220; i++) {
        const k = i / 220, ang = arm * Math.PI + k * 3.6 * Math.PI * 0.62, rad = R * (0.08 + k * 0.95);
        const jx = (r() - 0.5) * R * 0.1, jy = (r() - 0.5) * R * 0.1;
        const rgb = k < 0.3 ? "170,205,255" : r() < 0.5 ? "70,120,255" : "80,190,255";
        blob(Math.cos(ang) * rad + jx, Math.sin(ang) * rad + jy, R * (0.13 - k * 0.06), rgb, 0.07 * (1 - k * 0.6));
      }
    }
    blob(0, 0, R * 0.22, "200,225,255", 0.2);
    blob(0, 0, R * 0.9, "60,110,240", 0.06);
    b.save(); b.globalCompositeOperation = "lighter"; b.filter = "blur(4px)"; b.drawImage(low, 0, 0, w, h); b.restore();
    b.fillStyle = "#cfe2ff";
    for (let i = 0, n = Math.round((w * h) / 1400); i < n; i++) { b.globalAlpha = 0.12 + r() * 0.3; b.fillRect(r() * w, r() * h, 0.9 * u, 0.9 * u); }
    b.globalAlpha = 1;
  },
  paint(g, t, { w, s, shoot }, st) {
    g.fillStyle = "#e4efff";
    for (const p of st.stars) {
      const x = ((p.x - p.v * t) % w + w) % w;
      g.globalAlpha = s.stars ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * p.sp + p.ph)) : 0.55;
      if (p.r < 0.9) g.fillRect(x, p.y, p.r * 1.4, p.r * 1.4);
      else { g.beginPath(); g.arc(x, p.y, p.r, 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;
    shoot(g, t);
  },
};
