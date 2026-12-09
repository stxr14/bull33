import { describe, test, expect, vi } from "vitest";
import { looksDocked, isDevtoolsShortcut, timingSuspicious, createDevtoolsLock } from "../../app/lib/devtools.js";

// Browser zoom z: inner* = outer-ish / z (Chrome reports outer* in screen pixels). Toolbar ~ 90-140px.
const win = (ow, oh, z = 1, toolbar = 110, side = 0, bottom = 0) => ({ outerWidth: ow, outerHeight: oh, innerWidth: Math.round((ow - side) / z), innerHeight: Math.round((oh - toolbar - bottom) / z) });

describe("looksDocked", () => {
  test("normal windows at zoom 80-150% are not flagged", () => {
    for (const z of [0.8, 0.9, 1, 1.1, 1.25, 1.5]) {
      expect(looksDocked(win(1280, 800, z))).toBe(false);
      expect(looksDocked(win(1920, 1080, z, 140))).toBe(false);
      expect(looksDocked(win(1366, 768, z, 90))).toBe(false);
    }
  });
  test("phones and headless (outer == inner, or zero) are not flagged", () => {
    expect(looksDocked({ outerWidth: 412, innerWidth: 412, outerHeight: 915, innerHeight: 839 })).toBe(false);
    expect(looksDocked({ outerWidth: 0, innerWidth: 412, outerHeight: 0, innerHeight: 839 })).toBe(false);
    expect(looksDocked({ outerWidth: 1280, innerWidth: 1280, outerHeight: 800, innerHeight: 800 })).toBe(false);
  });
  test("fullscreen is ignored", () => { expect(looksDocked({ ...win(1280, 800, 1, 110, 400), fullscreen: true })).toBe(false); });
  test("side-docked DevTools is flagged, also when zoomed", () => {
    expect(looksDocked(win(1280, 800, 1, 110, 400))).toBe(true);
    expect(looksDocked(win(1920, 1080, 1.25, 110, 500))).toBe(true);
  });
  test("bottom-docked DevTools is flagged", () => {
    expect(looksDocked(win(1280, 800, 1, 110, 0, 300))).toBe(true);
    expect(looksDocked(win(1920, 1080, 1.1, 110, 0, 350))).toBe(true);
  });
  test("bad input is safe", () => { expect(looksDocked()).toBe(false); expect(looksDocked({})).toBe(false); });
});

describe("shortcuts", () => {
  const k = (code, mods = {}) => ({ code, key: code.replace("Key", "").toLowerCase(), ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });
  test.each([
    [{ code: "F12", key: "F12" }], [k("KeyI", { ctrlKey: true, shiftKey: true })], [k("KeyJ", { metaKey: true, shiftKey: true })], [k("KeyC", { ctrlKey: true, shiftKey: true })],
    [k("KeyU", { ctrlKey: true })], [k("KeyS", { ctrlKey: true })], [k("KeyP", { metaKey: true })], [k("KeyI", { metaKey: true, altKey: true })],
  ])("blocks %j", (e) => { expect(isDevtoolsShortcut(e)).toBe(true); });
  test.each([[k("KeyC", { ctrlKey: true })], [k("KeyT", { ctrlKey: true })], [k("KeyI")], [k("KeyL", { ctrlKey: true })]])("allows %j", (e) => { expect(isDevtoolsShortcut(e)).toBe(false); });
});

test("timing check needs a big absolute and relative slowdown", () => {
  expect(timingSuspicious(0.3, 0.05)).toBe(false);
  expect(timingSuspicious(14, 2)).toBe(false);
  expect(timingSuspicious(30, 0.06)).toBe(true);
});

test("simulate trips once and stays tripped", () => {
  const onDetect = vi.fn();
  const lock = createDevtoolsLock({ onDetect });
  lock.simulate(); lock.simulate();
  expect(onDetect).toHaveBeenCalledTimes(1);
  expect(lock.tripped).toBe(true);
  lock.setEnabled(false);
  expect(lock.tripped).toBe(true);
  lock.destroy();
});

import { looksDocked as ld2 } from "../../app/lib/devtools.js";
import { it as it2, expect as ex2 } from "vitest";
it2("ignores an embedded pane far smaller than its window", () => {
  ex2(ld2({ outerWidth: 3440, innerWidth: 1024, outerHeight: 1440, innerHeight: 768 })).toBe(false);
});
it2("still detects a normal side dock", () => {
  ex2(ld2({ outerWidth: 1920, innerWidth: 1200, outerHeight: 1080, innerHeight: 960 })).toBe(true);
});

import { lockForced } from "../../app/lib/devtools.js";
it2("the lock cannot be turned off on the live site", () => {
  ex2(lockForced("cdn.jsdelivr.net", false)).toBe(true);
  ex2(lockForced("cdn.jsdelivr.net", true)).toBe(true);
  ex2(lockForced("cdn.jsdelivr.net", undefined)).toBe(true);
});
it2("only a local test server may turn it off", () => {
  ex2(lockForced("localhost", false)).toBe(false);
  ex2(lockForced("127.0.0.1", false)).toBe(false);
  ex2(lockForced("localhost", true)).toBe(true);
  ex2(lockForced("localhost.evil.com", false)).toBe(true);
});
