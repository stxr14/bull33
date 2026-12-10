import { describe, test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { shortcutFor } from "../../app/ui/keys.js";

const k = (key, mods = {}) => shortcutFor({ key, ...mods });

describe("shortcutFor", () => {
  test("tab shortcuts stay inside stxry", () => {
    expect(k("t", { ctrlKey: true })).toBe("newtab");
    expect(k("n", { ctrlKey: true })).toBe("newtab");
    expect(k("w", { ctrlKey: true })).toBe("close");
    expect(k("Tab", { ctrlKey: true })).toBe("next");
    expect(k("Tab", { ctrlKey: true, shiftKey: true })).toBe("prev");
    expect(shortcutFor({ key: "3", code: "Digit3", ctrlKey: true })).toBe("tab3");
    expect(k("l", { ctrlKey: true })).toBe("address");
    expect(k("T", { metaKey: true })).toBe("newtab");
  });
  test("navigation", () => {
    expect(k("ArrowLeft", { altKey: true })).toBe("back");
    expect(k("ArrowRight", { altKey: true })).toBe("forward");
    expect(k("Home", { altKey: true })).toBe("home");
    expect(k("F5")).toBe("reload");
    expect(k("r", { ctrlKey: true })).toBe("reload");
    expect(k("R", { ctrlKey: true, shiftKey: true })).toBe("reload");
  });
  test("history and bookmarks", () => {
    expect(k("h", { ctrlKey: true })).toBe("history");
    expect(k("d", { ctrlKey: true })).toBe("bookmark");
    expect(k("O", { ctrlKey: true, shiftKey: true })).toBe("bookmarks");
  });
  test("DevTools, view-source, save and print are swallowed", () => {
    expect(k("F12")).toBe("block");
    for (const c of ["i", "j", "c"]) expect(k(c, { ctrlKey: true, shiftKey: true })).toBe("block");
    for (const c of ["u", "s", "p"]) expect(k(c, { ctrlKey: true })).toBe("block");
  });
  test("ordinary typing and editing shortcuts pass through", () => {
    expect(k("a")).toBe(null);
    expect(k("c", { ctrlKey: true })).toBe(null);
    expect(k("v", { ctrlKey: true })).toBe(null);
    expect(k("z", { ctrlKey: true })).toBe(null);
    expect(k("ArrowLeft")).toBe(null);
    expect(k("t", { ctrlKey: true, altKey: true })).toBe(null);
  });
  test("the proxy page's copy agrees with app/ui/keys.js", () => {
    const html = readFileSync("proxy/public/index.html", "utf8");
    const src = /function shortcutFor\(e\) \{[\s\S]*?\n\}/.exec(html)[0];
    const copy = new Function(`${src}; return shortcutFor;`)();
    const cases = [["t", { ctrlKey: true }], ["w", { ctrlKey: true }], ["Tab", { ctrlKey: true, shiftKey: true }], ["F12", {}], ["i", { ctrlKey: true, shiftKey: true }],
      ["ArrowLeft", { altKey: true }], ["c", { ctrlKey: true }], ["F5", {}], ["u", { ctrlKey: true }], ["l", { ctrlKey: true }], ["x", {}], ["]", { ctrlKey: true }],
      ["h", { ctrlKey: true }], ["d", { ctrlKey: true }], ["O", { ctrlKey: true, shiftKey: true }]];
    for (const [key, mods] of cases) expect(copy({ key, ...mods }), key).toBe(shortcutFor({ key, ...mods }));
    expect(copy({ key: "5", code: "Digit5", ctrlKey: true })).toBe("tab5");
  });
});
