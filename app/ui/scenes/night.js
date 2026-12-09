import { rng, makeStars, drawStars, drawMoon, moonSpot } from "./common.js";

// Night: clear sky, moon, twinkling stars.
export default {
  shooting: true,
  build({ w, h }) {
    const moon = moonSpot(w, h);
    return { moon, stars: makeStars(rng(7), w, h, 8600, { x: moon.x, y: moon.y, r: moon.R * 1.15 }) };
  },
  paintStatic(b, env, { moon }) { drawMoon(b, moon.x, moon.y, moon.R); },
  paint(g, t, env, st) { if (env.s.stars) drawStars(g, st.stars, t); env.shoot(g, t); },
};
