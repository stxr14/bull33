import { rng, canvas } from "./common.js";

// Ocean: deep-blue water, soft caustic light rippling near the surface, bubbles drifting up.
const CELL = 6; // caustics are computed on a 6px grid and scaled up soft

export default {
  build({ w, h, u }) {
    const r = rng(5), cw = Math.ceil(w / CELL), ch = Math.ceil((h * 0.62) / CELL);
    const low = canvas(cw, ch), soft = canvas(cw, ch);
    const bubbles = [];
    for (let i = 0, n = Math.max(10, Math.round(w / 55)); i < n; i++) bubbles.push({ x: r() * w, y: r() * h, r: (1.2 + r() * r * 4) * u + 0.6, v: 14 + r() * 26, ph: r() * 6.28, sw: 4 + r() * 10 });
    return { low, soft, img: low.getContext("2d").createImageData(cw, ch), bubbles };
  },
  paintStatic(b, { w, h }) {
    // light shafts from the surface
    b.save(); b.globalCompositeOperation = "lighter";
    for (const [fx, wd, a] of [[0.18, 0.09, 0.05], [0.34, 0.05, 0.04], [0.55, 0.11, 0.05], [0.76, 0.06, 0.04], [0.9, 0.08, 0.03]]) {
      const x = w * fx, ww = w * wd;
      const gr = b.createLinearGradient(0, 0, 0, h * 0.85);
      gr.addColorStop(0, `rgba(150,215,255,${a})`); gr.addColorStop(1, "rgba(150,215,255,0)");
      b.fillStyle = gr; b.beginPath(); b.moveTo(x - ww * 0.35, 0); b.lineTo(x + ww * 0.35, 0); b.lineTo(x + ww * 0.9 + w * 0.06, h * 0.85); b.lineTo(x - ww * 0.4 + w * 0.06, h * 0.85); b.closePath(); b.fill();
    }
    b.restore();
    const deep = b.createLinearGradient(0, h * 0.55, 0, h);
    deep.addColorStop(0, "rgba(2,10,26,0)"); deep.addColorStop(1, "rgba(2,10,26,0.55)");
    b.fillStyle = deep; b.fillRect(0, h * 0.55, w, h * 0.45);
  },
  paint(g, t, { w, h, u }, st) {
    const { img, low } = st, d = img.data, cw = img.width, ch = img.height;
    for (let y = 0; y < ch; y++) {
      const fade = 1 - y / ch, Y = y * CELL;
      for (let x = 0; x < cw; x++) {
        const X = x * CELL;
        const a = Math.sin(X * 0.047 + t * 0.55) + Math.sin(Y * 0.061 - t * 0.42);
        const b2 = Math.sin((X + Y) * 0.036 + t * 0.33) + Math.sin((X - Y * 1.3) * 0.029 - t * 0.47);
        const v = Math.abs(a + b2) * 0.5;
        const c = Math.max(0, 1 - v * 2.4) ** 3;
        const k = (y * cw + x) * 4;
        d[k] = 170; d[k + 1] = 225; d[k + 2] = 255; d[k + 3] = c * 150 * fade * fade * fade;
      }
    }
    low.getContext("2d").putImageData(img, 0, 0);
    const sx = st.soft.getContext("2d");
    sx.clearRect(0, 0, cw, ch); sx.filter = "blur(1.2px)"; sx.drawImage(low, 0, 0); sx.filter = "none";
    g.globalCompositeOperation = "lighter";
    g.drawImage(st.soft, 0, 0, cw * CELL, ch * CELL);
    g.globalCompositeOperation = "source-over";
    g.lineWidth = Math.max(0.8, 0.9 * u);
    for (const p of st.bubbles) {
      const x = p.x + Math.sin(t * 1.1 + p.ph) * p.sw, depth = 0.35 + 0.5 * (p.y / h);
      g.strokeStyle = `rgba(200,235,255,${0.45 * depth})`;
      g.beginPath(); g.arc(x, p.y, p.r, 0, 7); g.stroke();
      g.fillStyle = `rgba(235,248,255,${0.5 * depth})`;
      g.beginPath(); g.arc(x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.25, 0, 7); g.fill();
    }
  },
  tick(dt, { w, h }, st) {
    for (const p of st.bubbles) { p.y -= p.v * dt; if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; } }
  },
};
