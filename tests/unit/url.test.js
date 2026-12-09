import { describe, test, expect } from "vitest";
import { toNavigation } from "../../app/lib/url.js";

describe("toNavigation", () => {
  test("internal pages", () => {
    expect(toNavigation("stxry://ai", "google")).toEqual({ kind: "internal", url: "stxry://ai" });
  });
  test("full URL kept", () => {
    expect(toNavigation("https://example.com/a?b=1", "google")).toEqual({ kind: "web", url: "https://example.com/a?b=1" });
  });
  test("bare domain gets https", () => {
    expect(toNavigation("youtube.com", "google").url).toBe("https://youtube.com/");
    expect(toNavigation("sub.site.co.uk/path", "google").url).toBe("https://sub.site.co.uk/path");
  });
  test("words become a search", () => {
    expect(toNavigation("how tall is everest", "duckduckgo").url).toBe("https://duckduckgo.com/?q=how%20tall%20is%20everest");
  });
  test("single word without dot is a search", () => {
    expect(toNavigation("minecraft", "google").url).toBe("https://www.google.com/search?q=minecraft");
  });
  test("localhost and IPs are searches, never navigations", () => {
    expect(toNavigation("localhost:3000", "google").url).toContain("google.com/search");
    expect(toNavigation("192.168.1.1", "google").url).toContain("google.com/search");
  });
  test("javascript: and data: are searches", () => {
    expect(toNavigation("javascript:alert(1)", "google").url).toContain("google.com/search");
    expect(toNavigation("data:text/html,hi", "google").url).toContain("google.com/search");
  });
  test("trims and handles empty", () => {
    expect(toNavigation("   ", "google")).toEqual({ kind: "internal", url: "stxry://newtab" });
  });
});

describe("toNavigation edge cases", () => {
  test("out-of-range port falls back to search instead of throwing", () => {
    const nav = toNavigation("example.com:99999", "google");
    expect(nav.kind).toBe("web");
    expect(nav.url).toContain("google.com/search?q=");
  });
  test("https localhost path is a search", () => {
    expect(toNavigation("https://localhost/x", "google").url).toContain("google.com/search");
  });
  test("http 127.0.0.1 is a search", () => {
    expect(toNavigation("http://127.0.0.1", "google").url).toContain("google.com/search");
  });
});

import { toNavigation as nav2 } from "../../app/lib/url.js";
import { describe as d2, it as i2, expect as e2 } from "vitest";
d2("extra search engines", () => {
  i2.each([
    ["yahoo", "https://search.yahoo.com/search?p=a%20b"],
    ["startpage", "https://www.startpage.com/do/search?q=a%20b"],
    ["ecosia", "https://www.ecosia.org/search?q=a%20b"],
    ["ask", "https://www.ask.com/web?q=a%20b"],
  ])("%s", (engine, url) => e2(nav2("a b", engine).url).toBe(url));
});
