import { beforeEach, describe, test, expect } from "vitest";
import { defaultTheme, effectiveTheme, christmasCountdown, msToNextMidnight } from "../../app/lib/seasonal.js";
import { DEFAULTS, loadSettings, saveSettings, migrate } from "../../app/lib/settings.js";

const D = (y, m, d, h = 0, mi = 0, s = 0) => new Date(y, m - 1, d, h, mi, s);

describe("defaultTheme", () => {
  test("boundaries", () => {
    expect(defaultTheme(D(2026, 11, 30, 23, 59, 59))).toBe("aurora");
    expect(defaultTheme(D(2026, 12, 1))).toBe("christmas");
    expect(defaultTheme(D(2026, 12, 25, 23, 59, 59))).toBe("christmas");
    expect(defaultTheme(D(2026, 12, 26))).toBe("aurora");
    expect(defaultTheme(D(2027, 1, 1))).toBe("aurora");
  });
  test("effectiveTheme follows season only while themeAuto", () => {
    expect(effectiveTheme({ theme: "orbs", themeAuto: true }, D(2026, 12, 8))).toBe("christmas");
    expect(effectiveTheme({ theme: "orbs", themeAuto: false }, D(2026, 12, 8))).toBe("orbs");
    expect(effectiveTheme({ theme: "christmas", themeAuto: true }, D(2027, 2, 1))).toBe("aurora");
  });
});

describe("christmasCountdown", () => {
  test("counts down to this year's Christmas", () => {
    expect(christmasCountdown(D(2026, 12, 8, 19, 47, 51))).toEqual({ days: 16, hours: 4, minutes: 12, seconds: 9, isChristmas: false });
    expect(christmasCountdown(D(2026, 12, 24, 23, 59, 59))).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 1, isChristmas: false });
  });
  test("Dec 25 is Christmas, all day", () => {
    for (const t of [D(2026, 12, 25), D(2026, 12, 25, 12), D(2026, 12, 25, 23, 59, 59)]) expect(christmasCountdown(t).isChristmas).toBe(true);
  });
  test("from Dec 26 it targets next year", () => {
    expect(christmasCountdown(D(2026, 12, 26))).toEqual({ days: 364, hours: 0, minutes: 0, seconds: 0, isChristmas: false });
    expect(christmasCountdown(D(2027, 1, 1))).toMatchObject({ days: 358, isChristmas: false });
  });
  test("msToNextMidnight", () => {
    expect(msToNextMidnight(D(2026, 12, 25, 23, 59, 59))).toBe(1000);
  });
});

describe("themeAuto setting", () => {
  beforeEach(() => localStorage.clear());
  const put = (v) => localStorage.setItem("stxry.settings", JSON.stringify(v));
  test("defaults true", () => { expect(DEFAULTS.themeAuto).toBe(true); expect(loadSettings().themeAuto).toBe(true); });
  test("legacy settings: auto only when theme was the old default", () => {
    expect(migrate({ theme: "christmas" }).themeAuto).toBe(true);
    expect(migrate({}).themeAuto).toBe(true);
    expect(migrate({ theme: "night" }).themeAuto).toBe(false);
    put({ theme: "orbs" }); expect(loadSettings().themeAuto).toBe(false);
    put({ theme: "orbs", themeAuto: true }); expect(loadSettings().themeAuto).toBe(true);
  });
  test("validated and saved", () => {
    saveSettings({ theme: "galaxy", themeAuto: false });
    expect(loadSettings()).toMatchObject({ theme: "galaxy", themeAuto: false });
    expect(() => saveSettings({ themeAuto: "yes" })).toThrow("Invalid settings");
  });
});
