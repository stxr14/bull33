import { describe, it, expect } from "vitest";
import { ICONS, icon } from "../../app/ui/icons.js";
import { DEFAULTS } from "../../app/lib/settings.js";

describe("icons", () => {
  it("has a glyph for every default shortcut and a globe", () => {
    for (const s of DEFAULTS.shortcuts) expect(ICONS[s.icon], s.icon).toBeTruthy();
    expect(ICONS.globe).toBeTruthy();
  });
  it("returns well-formed 24x24 svg and falls back to globe", () => {
    expect(icon("music")).toMatch(/^<svg [^>]*viewBox="0 0 24 24"/);
    expect(icon("nope")).toBe(ICONS.globe);
    expect(icon("__proto__")).toBe(ICONS.globe);
  });
});
