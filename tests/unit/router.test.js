import { describe, test, expect } from "vitest";
import { resolveRoute } from "../../app/ui/tabs.js";
import { internalRoute } from "../../app/ui/tabs.js";
import { toNavigation } from "../../app/lib/url.js";
import { isRestorableUrl } from "../../app/lib/settings.js";

describe("resolveRoute", () => {
  test("games hub and games in game mode", () => {
    expect(resolveRoute("stxry://games")).toEqual({ page: "games", mode: "hub" });
    expect(resolveRoute("stxry://games/snake")).toEqual({ page: "games", mode: "game", game: "snake" });
    expect(resolveRoute("stxry://games/2048")).toEqual({ page: "games", mode: "game", game: "2048" });
    expect(resolveRoute("stxry://games/flap")).toEqual({ page: "games", mode: "game", game: "flap" });
  });
  test("unknown game falls back to the hub", () => {
    expect(resolveRoute("stxry://games/nope")).toEqual({ page: "games", mode: "hub" });
  });
  test("other internal pages and web URLs", () => {
    expect(resolveRoute("stxry://effects")).toEqual({ page: "effects", mode: "page" });
    expect(resolveRoute("https://example.com/games/snake")).toEqual({ page: null, mode: "web" });
  });
  test("sub-paths are parsed strictly", () => {
    expect(internalRoute("stxry://games/snake")).toEqual({ key: "games", sub: "snake" });
    expect(internalRoute("stxry://games/a/b")).toBeNull();
    expect(internalRoute("stxry://games/../x")).toBeNull();
  });
  test("URL bar and tab restore accept game URLs", () => {
    expect(toNavigation("stxry://games/snake", "google")).toEqual({ kind: "internal", url: "stxry://games/snake" });
    expect(isRestorableUrl("stxry://games/flap")).toBe(true);
  });
});
