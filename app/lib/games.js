// Built-in games. Each is a self-contained HTML file in proxy/public/games, served by the proxy.
export const GAMES = Object.freeze([
  { id: "snake", name: "Snake", file: "snake.html", blurb: "Eat, grow, and don't hit the wall." },
  { id: "2048", name: "2048", file: "2048.html", blurb: "Slide and merge tiles to reach 2048." },
  { id: "flap", name: "Flap", file: "flap.html", blurb: "Tap to flap through the gaps." },
]);

export const gameById = (id) => GAMES.find((g) => g.id === id) ?? null;
export const BEST_KEY = (id) => `stxry.game.${id}`;
