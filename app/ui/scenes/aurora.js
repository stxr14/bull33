import { rng, canvas, makeStars, drawStars } from "./common.js";

// Aurora: dark polar sky, a few stars, slow teal/blue curtains over a low dark ridge.
const RIBBONS = [
  { base: 0.25, amp: 0.05, f1: 0.011, f2: 0.027, sp: 0.16, h: 0.3, rgb: [72, 226, 204] },
  { base: 0.17, amp: 0.06, f1: 0.008, f2: 0.021, sp: -0.12, h: 0.22, rgb: [70, 170, 255] },
];
const SCALE = 5; // curtains render at quarter resolution, then scale up soft

function strip([r, g, b]) {
  const c = canvas(1, 128), x = c.getContext("2d");
  const gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, `rgba(${r},${g},${b},0)`);
  gr.addColorStop(0.45, `rgba(${r},${g},${b},0.12)`);
  gr.addColorStop(0.82, `rgba(${r},${g},${b},0.6)`);
  gr.addColorStop(0.9, `rgba(${Math.min(255, r + 80)},255,${Math.min(255, b + 30)},0.7)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr; x.fillRect(0, 0, 1, 128);
  return c;
}

export default {
  shooting: true,
  build({ w, h }) {
    const ridge = h * 0.9;
    return {
      ridge,
      stars: makeStars(rng(11), w, ridge, 21000),
      low: canvas(w / SCALE, h / SCALE),
      soft: canvas(w / SCALE, h / SCALE),
      strips: RIBBONS.map((rb) => strip(rb.rgb)),
    };
  },
  paintStatic(b, { w, h }, { ridge }) {
    const glow = b.createLinearGradient(0, ridge - h * 0.3, 0, ridge);
    glow.addColorStop(0, "rgba(60,200,190,0)"); glow.addColorStop(1, "rgba(60,200,190,0.08)");
    b.fillStyle = glow; b.fillRect(0, ridge - h * 0.3, w, h * 0.3);
    const y = (x) => ridge + Math.sin(x * 0.004 + 0.6) * h * 0.025 + Math.sin(x * 0.013 + 2) * h * 0.012 + Math.sin(x * 0.041) * h * 0.004;
    b.beginPath(); b.moveTo(0, h);
    for (let x = 0; x <= w + 8; x += 8) b.lineTo(x, y(x));
    b.lineTo(w, h); b.closePath();
    b.fillStyle = "#030915"; b.fill();
  },
  paint(g, t, { w, h, s }, st) {
    if (s.stars) drawStars(g, st.stars, t, "#d8f2ff");
    const lw = st.low.width, lh = st.low.height, x2 = st.low.getContext("2d");
    x2.clearRect(0, 0, lw, lh);
    x2.globalCompositeOperation = "lighter";
    RIBBONS.forEach((rb, i) => {
      for (let x = 0; x < lw; x++) {
        const X = x * SCALE;
        const y = (rb.base + rb.amp * Math.sin(X * rb.f1 * 0.25 + t * rb.sp) + rb.amp * 0.5 * Math.sin(X * rb.f2 * 0.25 - t * rb.sp * 1.7 + i)) * lh;
        const hh = rb.h * lh * (0.65 + 0.35 * Math.sin(X * 0.006 + t * 0.21 + i * 2));
        const ray = 0.5 + 0.5 * Math.sin(X * 0.018 + t * 0.35 + i * 1.3) * Math.sin(X * 0.007 - t * 0.2);
        const edge = Math.min(1, x / (lw * 0.12), (lw - x) / (lw * 0.12));
        x2.globalAlpha = Math.max(0, 0.14 + 0.5 * ray * ray) * Math.max(0, edge);
        x2.drawImage(st.strips[i], x, y - hh, 1.5, hh * 1.1);
      }
    });
    x2.globalAlpha = 1; x2.globalCompositeOperation = "source-over";
    g.globalCompositeOperation = "lighter";
    const sx = st.soft.getContext("2d");
    sx.clearRect(0, 0, lw, lh); sx.filter = "blur(2px)"; sx.drawImage(st.low, 0, 0); sx.filter = "none";
    g.drawImage(st.soft, 0, 0, w, h);
    g.globalCompositeOperation = "source-over";
  },
};
