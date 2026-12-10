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
test("tiles with inappropriate names are red, blurred and tagged NSFW, and still play", async ({ page }) => {
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/health") return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) });
    if (url.pathname === "/sounds") return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify({ more: false, sounds: [
      { name: "VINE BOOM", sound: "/sound?p=%2Fmedia%2Fsounds%2Fa.mp3" }, { name: "what the f*ck", sound: "/sound?p=%2Fmedia%2Fsounds%2Fb.mp3" }, { name: "Samsung Bass", sound: "/sound?p=%2Fmedia%2Fsounds%2Fc.mp3" } ] }) });
    return route.fulfill({ status: 200, contentType: "audio/mpeg", headers: CORS, body: Buffer.alloc(0) });
  });
  await page.routeWebSocket(/wisp-ping/, () => {});
  await openEffects(page);
  const tiles = page.locator(".fx-tile");
  await expect(tiles).toHaveCount(3, { timeout: 15000 });
  await expect(page.locator(".fx-nsfw")).toHaveCount(1);
  const bad = tiles.nth(1);
  await expect(bad).toHaveClass(/fx-nsfw/);
  await expect(bad.locator(".fx-tag")).toHaveText("NSFW");
  await expect(bad).toHaveAttribute("title", "NSFW sound");
  expect(await bad.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(215, 38, 61)");
  expect(await bad.locator(".fx-blur").evaluate((e) => getComputedStyle(e).filter)).toContain("blur");
  const req = page.waitForRequest((r) => r.url().includes("%2Fb.mp3"));
  await bad.click();
  await req;
});
async function nsfwBoard(page) {
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/health") return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) });
    if (url.pathname === "/sounds") return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify({ more: false, sounds: [
      { name: "f*ck one", sound: "/sound?p=%2Fmedia%2Fsounds%2Fa.mp3" }, { name: "shit two", sound: "/sound?p=%2Fmedia%2Fsounds%2Fb.mp3" }, { name: "clean", sound: "/sound?p=%2Fmedia%2Fsounds%2Fc.mp3" } ] }) });
    return route.fulfill({ status: 200, contentType: "audio/mpeg", headers: CORS, body: Buffer.alloc(0) });
  });
  await page.routeWebSocket(/wisp-ping/, () => {});
  await openEffects(page);
  await expect(page.locator(".fx-nsfw")).toHaveCount(2, { timeout: 15000 });
}

test("hovering an NSFW tile for 2 seconds unlocks only that tile, and it stays unlocked", async ({ page }) => {
  await nsfwBoard(page);
  const [a, b] = [page.locator(".fx-nsfw").nth(0), page.locator(".fx-nsfw").nth(1)];
  await a.hover();
  await page.waitForTimeout(800);
  await page.locator(".fx-search-input").hover(); // left too early: still locked
  await expect(a).not.toHaveClass(/fx-open/);
  await a.hover();
  await expect(a).toHaveClass(/fx-open/, { timeout: 3000 });
  await expect(a).toHaveAttribute("title", "f*ck one");
  await expect.poll(() => a.locator(".fx-blur").evaluate((e) => getComputedStyle(e).filter)).toBe("none");
  await expect(a.locator(".fx-tag")).toBeHidden();
  await page.locator(".fx-search-input").hover();
  await expect(a).toHaveClass(/fx-open/);
  await expect(b).not.toHaveClass(/fx-open/);
  expect(await b.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe("rgb(215, 38, 61)");
});

test("Allow NSFW (off by default) shows every tile normally, live", async ({ page }) => {
  await nsfwBoard(page);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("stxry.settings") || "{}").allowNsfw ?? false)).toBe(false);
  await page.locator('.dock-btn[data-open="stxry://settings"], .dock-btn[aria-label="Settings"], .dock-btn:has-text("Settings")').first().click();
  await page.getByRole("button", { name: "Privacy" }).click();
  await page.getByRole("switch", { name: "Allow NSFW" }).click();
  await page.keyboard.press("Escape");
  const a = page.locator(".fx-nsfw").first();
  await expect(page.locator(".fx")).toHaveClass(/fx-allow/);
  await expect(a.locator(".fx-tag")).toBeHidden();
  await expect.poll(() => a.locator(".fx-blur").evaluate((e) => getComputedStyle(e).filter)).toBe("none");
  await expect(a).toHaveAttribute("title", "f*ck one");
});
test("a failed load stops (no retry loop) and offers Retry", async ({ page }) => {
  let calls = 0, fail = true;
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/health") return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) });
    if (url.pathname === "/sounds") { calls++; return fail ? route.fulfill({ status: 502, headers: CORS, body: "{}" }) : route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify(sounds("ok", 3, false)) }); }
    return route.fulfill({ status: 404, body: "" });
  });
  await page.routeWebSocket(/wisp-ping/, () => {});
  await openEffects(page);
  await expect(page.locator(".fx-status")).toContainText("Couldn't load sounds.", { timeout: 15000 });
  await page.waitForTimeout(1000);
  expect(calls).toBe(1);
  fail = false;
  await page.locator(".fx-retry").click();
  await expect(page.locator(".fx-tile")).toHaveCount(3);
});