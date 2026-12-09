import fs from "node:fs";
import path from "node:path";
import { test, expect } from "./fixtures.js";

const ORIGIN = "http://127.0.0.1:8715";
const SHOTS = ".superpowers/sdd/2026-12-08-stxry-browser/shots";
const GAMES_DIR = path.resolve("proxy/public/games");
const urlValue = (page) => page.locator(".urlbar").evaluate((e) => e.value);
// frameLocator rejects XHTML iframes inside the SVG document (lowercase nodeName), so find the game's frame by URL.
const gameFrame = (page, file) => page.frames().find((f) => f.url() === `https://proxy.learnyai.net/games/${file}`);
async function canvasIn(page, file) {
  await expect.poll(() => !!gameFrame(page, file), { timeout: 15000 }).toBe(true);
  const canvas = gameFrame(page, file).locator("canvas");
  await expect(canvas).toBeVisible({ timeout: 15000 });
  return gameFrame(page, file);
}

// A fake proxy that serves the real games files from proxy/public/games.
async function fakeProxy(page, requests = []) {
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/health") return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": ORIGIN, "access-control-allow-credentials": "true" }, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) });
    const m = /^\/games\/([\w-]+\.html)$/.exec(url.pathname);
    if (m && fs.existsSync(path.join(GAMES_DIR, m[1]))) {
      requests.push(url.pathname);
      return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: fs.readFileSync(path.join(GAMES_DIR, m[1])) });
    }
    return route.fulfill({ status: 404, body: "no" });
  });
  await page.routeWebSocket(/wisp-ping/, () => { /* mocked: opens without a server */ });
}

async function ready(page) {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
}

test("games hub shows 3 cards; Snake opens in a new tab at stxry://games/snake with a canvas", async ({ page }) => {
  const requests = [];
  await fakeProxy(page, requests);
  await ready(page);
  await page.locator('.dock-btn[data-open="stxry://games"]').click();
  await expect(page.locator(".gm-card")).toHaveCount(3);
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Games");
  await expect.poll(() => urlValue(page)).toBe("stxry://games");
  await page.waitForTimeout(900); // entrance animation
  await page.screenshot({ path: `${SHOTS}/r5-games.png` });
  await page.locator('.gm-card[data-game="snake"]').click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Snake");
  await expect.poll(() => urlValue(page)).toBe("stxry://games/snake");
  const frame = page.locator(".web-frame");
  await expect(frame).toHaveAttribute("src", "https://proxy.learnyai.net/games/snake.html", { timeout: 15000 });
  const doc = await canvasIn(page, "snake.html");
  expect(requests).toContain("/games/snake.html");
  await page.waitForTimeout(400);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(150);
  await doc.locator("#go").click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/r5-snake.png` });
  await expect.poll(() => urlValue(page)).toBe("stxry://games/snake");
});

test("each game loads a canvas through the proxy", async ({ page }) => {
  await fakeProxy(page);
  await ready(page);
  for (const [id, file] of [["2048", "2048.html"], ["flap", "flap.html"]]) {
    await page.locator('.dock-btn[data-open="stxry://games"]').click();
    await page.locator(`.gm-card[data-game="${id}"]`).click();
    await expect.poll(() => urlValue(page)).toBe(`stxry://games/${id}`);
    await canvasIn(page, file);
  }
});

test("a game tab shows the proxy fallback when no proxy is usable", async ({ page }) => {
  await page.route(/proxy2?\.learnyai\.net/, (r) => r.abort());
  await ready(page);
  await page.locator('.dock-btn[data-open="stxry://games"]').click();
  await page.locator('.gm-card[data-game="flap"]').click();
  await expect(page.locator(".web-fallback")).toBeVisible({ timeout: 15000 });
  await expect.poll(() => urlValue(page)).toBe("stxry://games/flap");
});
