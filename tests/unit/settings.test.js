import { beforeEach, describe, test, expect, vi } from "vitest";
import { DEFAULTS, loadSettings, saveSettings, onSettings, exportSettings, importSettings, resetSettings, MAX_SERVERS } from "../../app/lib/settings.js";

beforeEach(() => localStorage.clear());

describe("settings", () => {
  test("defaults when empty", () => {
    expect(loadSettings()).toEqual(DEFAULTS);
    expect(DEFAULTS.servers).toEqual(["https://proxy.learnyai.net", "https://proxy2.learnyai.net"]);
  });
  test("save merges and persists", () => {
    saveSettings({ theme: "orbs" });
    expect(loadSettings().theme).toBe("orbs");
    expect(loadSettings().stars).toBe(true);
  });
  test("corrupt storage falls back to defaults", () => {
    localStorage.setItem("stxry.settings", "{not json");
    expect(loadSettings()).toEqual(DEFAULTS);
  });
  test("subscribers are told about changes", () => {
    const fn = vi.fn();
    const off = onSettings(fn);
    saveSettings({ volume: 0.3 });
    expect(fn).toHaveBeenCalledWith(expect.objectContaining({ volume: 0.3 }));
    off();
  });
  test("import validates types and limits", () => {
    expect(() => importSettings("[]")).toThrow("Invalid settings");
    expect(() => importSettings(JSON.stringify({ theme: "pink" }))).toThrow("Invalid settings");
    const many = Array.from({ length: MAX_SERVERS + 1 }, (_, i) => `https://s${i}.example.com`);
    expect(() => importSettings(JSON.stringify({ servers: many }))).toThrow("Invalid settings");
    expect(() => importSettings(JSON.stringify({ servers: ["http://insecure.example.com"] }))).toThrow("Invalid settings");
  });
  test("export then import round-trips", () => {
    saveSettings({ engine: "brave" });
    const text = exportSettings();
    resetSettings();
    expect(importSettings(text).engine).toBe("brave");
  });
});

describe("settings key safety", () => {
  test("inherited Object keys are rejected by save", () => {
    expect(() => saveSettings({ constructor: 1 })).toThrow("Invalid settings");
    expect(() => saveSettings({ toString: 1 })).toThrow("Invalid settings");
  });
  test("inherited Object keys are rejected by import", () => {
    expect(() => importSettings('{"toString":1}')).toThrow("Invalid settings");
    expect(() => importSettings('{"constructor":1}')).toThrow("Invalid settings");
    expect(() => importSettings('{"__proto__":1}')).toThrow("Invalid settings");
  });
  test("loadSettings ignores a stored constructor key", () => {
    localStorage.setItem("stxry.settings", JSON.stringify({ constructor: 1 }));
    const loaded = loadSettings();
    expect(Object.hasOwn(loaded, "constructor")).toBe(false);
    expect(loaded).toEqual(DEFAULTS);
  });
});
