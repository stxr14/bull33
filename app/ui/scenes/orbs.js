import { rng } from "./common.js";

// Orbs: large soft blue lights drifting, with a few small motes.
export default {
  build({ w, h, u }) {
    const r = rng(7), orbs = [];
    for (let i = 0; i < 6; i++) orbs.push({ x: r() * w, y: r() * h, r: (140 + r() * 180) * u, a: 0.1 + r() * 0.1, ph: r() * 6.28, sp: 0.05 + r() * 0.07, big: true });
    for (let i = 0, c = Math.round((w * h) / 28000); i < c; i++) orbs.push({ x: r() * w, y: r() * h, r: 2 + r() * 4, a: 0.5 + r() * 0.4, ph: r() * 6.28, sp: 0.1 + r() * 0.2, big: false });
    return { orbs };
  },
  paint(g, t, { u }, { orbs }) {
    g.globalCompositeOperation = "lighter";
    for (const o of orbs) {
      const x = o.x + Math.sin(t * o.sp + o.ph) * 60 * u, y = o.y + Math.cos(t * o.sp * 0.8 + o.ph) * 40 * u;
      const rad = o.big ? o.r : o.r * 4;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(${o.big ? "56,169,255" : "190,225,255"},${o.a})`); gr.addColorStop(1, "rgba(56,169,255,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    }
    g.globalCompositeOperation = "source-over";
  },
};
