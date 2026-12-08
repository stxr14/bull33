import { describe, it, expect } from "vitest";
import { titleFor, nextActiveAfterClose, cycle, chipState } from "../../app/ui/tabs.js";

describe("titleFor", () => {
  it("maps internal pages", () => {
    expect(titleFor("stxry://newtab")).toBe("New Tab");
    expect(titleFor("stxry://effects")).toBe("Effects");
    expect(titleFor("stxry://ai")).toBe("AI");
    expect(titleFor("stxry://games")).toBe("Games");
    expect(titleFor("stxry://nope")).toBe("stxry");
  });
  it("uses hostname for web urls", () => { expect(titleFor("https://example.com/a?b=1")).toBe("example.com"); });
});
describe("tab order", () => {
  it("picks a neighbour when the active tab closes", () => {
    expect(nextActiveAfterClose([1, 2, 3], 2, 2)).toBe(3);
    expect(nextActiveAfterClose([1, 2, 3], 3, 3)).toBe(2);
    expect(nextActiveAfterClose([1], 1, 1)).toBe(null);
  });
  it("keeps the active tab when another closes", () => { expect(nextActiveAfterClose([1, 2, 3], 1, 3)).toBe(3); });
  it("cycles both ways", () => {
    expect(cycle([1, 2, 3], 3, 1)).toBe(1);
    expect(cycle([1, 2, 3], 1, -1)).toBe(3);
    expect(cycle([], 1)).toBe(null);
  });
});
describe("chipState", () => {
  it("covers every state", () => {
    expect(chipState(null).state).toBe("idle");
    expect(chipState({ current: { name: "Home", ms: 41.6 }, results: [] })).toEqual({ state: "ok", text: "Home · 42 ms" });
    expect(chipState({ current: null, results: [] }).state).toBe("idle");
    expect(chipState({ current: null, results: [{ reason: "login" }] })).toEqual({ state: "warn", text: "Sign in needed" });
    expect(chipState({ current: null, results: [{ reason: "timeout" }] })).toEqual({ state: "bad", text: "Offline" });
  });
});
