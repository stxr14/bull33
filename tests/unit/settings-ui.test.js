import { describe, test, expect } from "vitest";
import { reasonText, needsSignIn, checkNewServer, checkShortcut, normaliseServer } from "../../app/lib/settings-ui.js";
import { blobHtml } from "../../app/lib/cloak.js";

describe("reasonText", () => {
  test("maps every reason", () => {
    expect(reasonText({ ok: false, reason: "login" })).toBe("Sign in needed");
    expect(reasonText({ ok: false, reason: "timeout" })).toBe("Timed out");
    expect(reasonText({ ok: false, reason: "wisp" })).toBe("Proxy not responding");
    expect(reasonText({ ok: false, reason: "version" })).toBe("Update the proxy");
    expect(reasonText({ ok: false, reason: "error" })).toBe("Unreachable");
    expect(reasonText({ ok: false, reason: "weird" })).toBe("Unreachable");
    expect(reasonText({ ok: true, ms: 40 })).toBe("Online");
    expect(reasonText(undefined)).toBe("Checking…");
  });
  test("sign-in is offered for login and error only", () => {
    expect(needsSignIn({ ok: false, reason: "login" })).toBe(true);
    expect(needsSignIn({ ok: false, reason: "error" })).toBe(true);
    expect(needsSignIn({ ok: false, reason: "timeout" })).toBe(false);
    expect(needsSignIn({ ok: true })).toBe(false);
    expect(needsSignIn(undefined)).toBe(false);
  });
});

describe("checkNewServer", () => {
  test("accepts https and strips trailing slashes", () => {
    expect(checkNewServer([], " https://a.example.com// ")).toEqual({ value: "https://a.example.com" });
    expect(normaliseServer("https://x.io/")).toBe("https://x.io");
  });
  test("rejects non-https and junk", () => {
    expect(checkNewServer([], "http://x.com").error).toBe("Must be an https:// address");
    expect(checkNewServer([], "nonsense").error).toBe("Must be an https:// address");
    expect(checkNewServer([], "").error).toBe("Must be an https:// address");
  });
  test("rejects duplicates ignoring slash and case", () => {
    expect(checkNewServer(["https://a.example.com"], "https://A.example.com/").error).toBe("Already in the list");
  });
  test("caps at 30", () => {
    const thirty = Array.from({ length: 30 }, (_, i) => `https://s${i}.example.com`);
    expect(checkNewServer(thirty, "https://new.example.com").error).toBe("Up to 30 servers");
    expect(checkNewServer(thirty.slice(1), "https://new.example.com").value).toBe("https://new.example.com");
  });
});

describe("checkShortcut", () => {
  test("validates name and https url", () => {
    expect(checkShortcut({ name: " Foo ", url: "https://foo.com" }, "x").value).toEqual({ name: "Foo", url: "https://foo.com", icon: "x" });
    expect(checkShortcut({ name: "", url: "https://foo.com" }).error).toBeTruthy();
    expect(checkShortcut({ name: "a", url: "http://foo.com" }).error).toBe("Must be an https:// address");
    expect(checkShortcut({ name: "a".repeat(41), url: "https://foo.com" }).error).toBeTruthy();
  });
});

describe("cloak", () => {
  test("blob html escapes the href", () => {
    expect(blobHtml('https://x/"><b>')).toContain('src="https://x/&quot;>&lt;b>"');
  });
});
