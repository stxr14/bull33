import { describe, test, expect } from "vitest";
import { parseConfirm, promptText, silentAnswer, permissionMemory } from "../../app/lib/security.js";

const msg = (extra) => ({ type: "stxry:confirm", id: "c1", host: "example.com", ...extra });

describe("parseConfirm", () => {
  test("accepts each kind", () => {
    expect(parseConfirm(msg({ kind: "download", filename: "a.zip" }))).toEqual({ id: "c1", kind: "download", host: "example.com", filename: "a.zip" });
    expect(parseConfirm(msg({ kind: "popup", url: "https://x.example/p" }))?.url).toBe("https://x.example/p");
    expect(parseConfirm(msg({ kind: "external", url: "mailto:a@b.c" }))?.scheme).toBe("mailto");
    expect(parseConfirm(msg({ kind: "permission", permission: "camera" }))?.permission).toBe("camera");
  });
  test.each([
    null, "x", { type: "other" }, msg({ kind: "nope" }), msg({ id: "bad id!", kind: "popup", url: "https://a" }), msg({ id: 5, kind: "popup", url: "https://a" }),
    msg({ kind: "download" }), msg({ kind: "download", filename: "x".repeat(256) }),
    msg({ kind: "popup", url: "javascript:alert(1)" }), msg({ kind: "popup", url: "data:text/html,x" }),
    msg({ kind: "external", url: "javascript:alert(1)" }), msg({ kind: "external", url: "https://a" }), msg({ kind: "external", url: "nocolon" }),
    msg({ kind: "permission", permission: "toString" }), msg({ kind: "permission", permission: "usb" }),
    msg({ kind: "popup", url: "https://a", host: "<b>evil</b>" }), msg({ kind: "popup", url: "https://a", host: "" }),
  ])("rejects %j", (d) => { expect(parseConfirm(d)).toBeNull(); });
  test("control characters are stripped from filenames", () => {
    expect(parseConfirm(msg({ kind: "download", filename: "a\u0000b\nc.exe" })).filename).toBe("abc.exe");
  });
});

test("prompt wording", () => {
  expect(promptText({ kind: "download", filename: "a.zip", host: "x.com" }).title).toBe("Download a.zip?");
  expect(promptText({ kind: "popup", host: "x.com", url: "https://y" })).toMatchObject({ title: "x.com wants to open a pop-up", allow: "Open in new tab", block: "Block" });
  expect(promptText({ kind: "external", host: "x.com", scheme: "tel" }).title).toBe("Open external app?");
  expect(promptText({ kind: "permission", host: "x.com", permission: "camera" }).title).toBe("x.com wants to use your camera");
});

test("silent answers and session memory", () => {
  expect(silentAnswer({ kind: "download" })).toBe(true);
  expect(silentAnswer({ kind: "popup" })).toBe(false);
  expect(silentAnswer({ kind: "permission" })).toBeNull();
  const m = permissionMemory();
  const r = { host: "a.com", permission: "camera" };
  expect(m.get(r)).toBeUndefined();
  m.set(r, false);
  expect(m.get(r)).toBe(false);
  expect(m.get({ host: "b.com", permission: "camera" })).toBeUndefined();
});
