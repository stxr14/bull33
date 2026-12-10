import { test, expect } from "./fixtures.js";

const ORIGIN = "http://127.0.0.1:8715";
const CORS = { "access-control-allow-origin": ORIGIN, "access-control-allow-credentials": "true" };
const sounds = (prefix, n, more) => ({ sounds: Array.from({ length: n }, (_, i) => ({ name: `${prefix} ${i + 1}`, sound: `/sound?p=%2Fmedia%2Fsounds%2F${prefix}-${i + 1}.mp3` })), more });

// A fake proxy: /health, /sounds (two trending pages, or a search) and /sound.
async function fakeProxy(page, seen) {
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, (route) => {
    const url = new URL(route.request().url());
    seen?.push(url.pathname + url.search);
    if (url.pathname === "/health") return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) });
    if (url.pathname === "/sounds") {
      const q = url.searchParams.get("q"), p = Number(url.searchParams.get("page"));
      const body = q ? sounds(q, 3, false) : p === 1 ? sounds("trend", 36, true) : sounds("more", 5, false);
      return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(body) });
    }
    if (url.pathname === "/sound") return route.fulfill({ status: 200, contentType: "audio/mpeg", headers: CORS, body: Buffer.alloc(0) });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/wisp-ping/, () => { /* mocked: opens without a server */ });
}

async function openEffects(page) {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await page.locator('.dock-btn[data-open="stxry://effects"]').click();
  await expect(page.locator(".fx")).toBeVisible();
}

test("effects is stxry's own soundboard: trending tiles, more on scroll, stxry:// URL, no frames", async ({ page }) => {
  await fakeProxy(page);
  await openEffects(page);
  await expect(page.locator(".fx-tile").first()).toHaveText("trend 1", { timeout: 15000 });
  await expect(page.locator(".fx-brand")).toContainText("stxry");
  await expect(page.locator(".fx-search-input")).toHaveAttribute("placeholder", "Search soundboard...");
  await page.locator(".fx-scroll").evaluate((e) => e.scrollTo(0, e.scrollHeight));
  await expect(page.locator(".fx-tile")).toHaveCount(41);
  await expect(page.locator(".urlbar").evaluate((e) => e.value)).resolves.toBe("stxry://effects");
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Effects");
  await expect(page.locator("iframe")).toHaveCount(0);
});

test("search asks the proxy and replaces the grid; clicking a tile fetches its sound through the proxy", async ({ page }) => {
  const seen = [];
  await fakeProxy(page, seen);
  await openEffects(page);
  await expect(page.locator(".fx-tile")).not.toHaveCount(0, { timeout: 15000 });
  await page.locator(".fx-search-input").fill("bruh");
  await expect(page.locator(".fx-tile")).toHaveCount(3);
  await expect(page.locator(".fx-tile").first()).toHaveText("bruh 1");
  expect(seen).toContain("/sounds?q=bruh&page=1");
  const req = page.waitForRequest((r) => r.url().startsWith("https://proxy.learnyai.net/sound?p="));
  await page.locator(".fx-tile").first().click();
  expect((await req).url()).toBe("https://proxy.learnyai.net/sound?p=%2Fmedia%2Fsounds%2Fbruh-1.mp3");
});

test("volume is remembered", async ({ page }) => {
  await fakeProxy(page);
  await openEffects(page);
  await page.locator(".fx-vol").evaluate((e) => { e.value = "25"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  expect(await page.evaluate(() => localStorage.getItem("stxry.fxVolume"))).toBe("0.25");
  await page.reload();
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await page.locator('.dock-btn[data-open="stxry://effects"]').click();
  await expect(page.locator(".fx-vol").evaluate((e) => e.value)).resolves.toBe("25");
});

test("effects says so when no proxy is usable", async ({ page }) => {
  await page.route(/proxy2?\.learnyai\.net/, (r) => r.abort());
  await openEffects(page);
  await expect(page.locator(".fx-status")).toContainText(/Proxy offline|Connecting/, { timeout: 15000 });
});

test("one sound at a time: clicking the playing tile stops it, clicking another switches", async ({ page }) => {
  // A fake Audio that "plays" until paused, so playback state is observable without real media.
  await page.addInitScript(() => {
    window.__audios = [];
    window.Audio = class extends EventTarget {
      constructor(src) { super(); this.src = src; this.paused = true; this.volume = 1; window.__audios.push(this); }
      play() { this.paused = false; return Promise.resolve(); }
      pause() { this.paused = true; }
    };
  });
  await fakeProxy(page);
  await openEffects(page);
  const tiles = page.locator(".fx-tile");
  await expect(tiles.first()).toHaveText("trend 1", { timeout: 15000 });
  const playingCount = () => page.evaluate(() => window.__audios.filter((a) => !a.paused).length);
  await tiles.nth(0).click();
  await expect(tiles.nth(0)).toHaveClass(/\bon\b/);
  expect(await playingCount()).toBe(1);
  await tiles.nth(1).click();
  await expect(tiles.nth(0)).not.toHaveClass(/\bon\b/);
  await expect(tiles.nth(1)).toHaveClass(/\bon\b/);
  expect(await playingCount()).toBe(1);
  await tiles.nth(1).click();
  await expect(tiles.nth(1)).not.toHaveClass(/\bon\b/);
  expect(await playingCount()).toBe(0);
  expect(await page.evaluate(() => window.__audios.length)).toBe(2); // the stop click started nothing new
});