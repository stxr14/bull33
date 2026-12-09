import { rng, canvas } from "./common.js";

// Snowfall: pale daytime sky, soft rolling hills, big gentle flakes in three depths.
function sprite() {
  const c = canvas(32, 32), x = c.getContext("2d"), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.45, "rgba(255,255,255,0.85)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  return c;
}

function hill(b, w, h, top, amp, ph, colA, colB) {
  const y = (x) => top + Math.sin(x * 0.0021 + ph) * amp + Math.sin(x * 0.0057 + ph * 2) * amp * 0.4;
  b.beginPath(); b.moveTo(0, h);
  for (let x = 0; x <= w + 8; x += 8) b.lineTo(x, y(x));
  b.lineTo(w, h); b.closePath();
  const gr = b.createLinearGradient(0, top - amp, 0, h); gr.addColorStop(0, colA); gr.addColorStop(1, colB);
  b.fillStyle = gr; b.fill();
}

export default {
  build({ w, h, u }) {
    const r = rng(9), flakes = [];
    for (let i = 0, n = Math.round((w * h) / 9000); i < n; i++) {
      const z = r(); // 0 far .. 1 near
      flakes.push({ x: r() * w, y: r() * h, r: (1.4 + z * z * 5) * u + 0.6, v: 12 + z * 30, a: 0.55 + z * 0.4, ph: r() * 6.28, sw: 6 + z * 18 });
    }
    return { flakes, sprite: sprite() };
  },
  paintStatic(b, { w, h, u }) {
    const sun = b.createRadialGradient(w * 0.2, h * 0.12, 0, w * 0.2, h * 0.12, Math.max(w, h) * 0.45);
    sun.addColorStop(0, "rgba(255,255,255,0.3)"); sun.addColorStop(0.3, "rgba(255,255,255,0.1)"); sun.addColorStop(1, "rgba(255,255,255,0)");
    b.fillStyle = sun; b.fillRect(0, 0, w, h);
    hill(b, w, h, h * 0.74, 18 * u, 0.4, "#c3dbf3", "#d7e8f8");
    hill(b, w, h, h * 0.81, 16 * u, 2.1, "#dbeafa", "#eaf3fc");
    hill(b, w, h, h * 0.88, 12 * u, 4.2, "#f1f7fe", "#fbfdff");
  },
  paint(g, t, env, st) {
    for (const f of st.flakes) {
      g.globalAlpha = f.a;
      const d = f.r * 2;
      g.drawImage(st.sprite, f.x + Math.sin(t * 0.5 + f.ph) * f.sw - f.r, f.y - f.r, d, d);
    }
    g.globalAlpha = 1;
  },
  tick(dt, { w, h }, st) {
    for (const f of st.flakes) { f.y += f.v * dt; if (f.y > h + 8) { f.y = -8; f.x = Math.random() * w; } }
  },
};
