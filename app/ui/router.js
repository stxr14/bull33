import { el } from "./dom.js";
import { internalKey, titleFor } from "./tabs.js";

const LOADERS = {
  newtab: () => import("../pages/newtab.js"),
  effects: () => import("../pages/effects.js"),
  games: () => import("../pages/soon.js").then((m) => m.soonPage("Games", "gamepad-2")),
  movies: () => import("../pages/soon.js").then((m) => m.soonPage("Movies", "clapperboard")),
  ai: () => import("../pages/ai.js"),
  history: () => import("../pages/places.js").then((m) => m.placesPage("history")),
  bookmarks: () => import("../pages/places.js").then((m) => m.placesPage("bookmarks")),
};

function placeholder(url) {
  const title = titleFor(url);
  return {
    mount(container) {
      const box = el("div", "placeholder");
      box.append(el("strong", "", { text: title }), el("span", "", { text: "Page not available yet" }));
      container.append(box);
      return { title };
    },
  };
}

// Resolves a page module for a URL: internal stxry:// pages by dynamic import (placeholder if it fails), web URLs to pages/web.js.
export async function loadPage(url) {
  const key = internalKey(url);
  if (!key) return import("../pages/web.js");
  const loader = LOADERS[key];
  if (!loader) return placeholder(url);
  try {
    const mod = await loader();
    if (typeof mod.mount === "function") return mod;
  } catch { /* page not built yet or failed to load */ }
  return placeholder(url);
}
