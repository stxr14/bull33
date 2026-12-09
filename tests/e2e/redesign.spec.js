import { test, expect } from "./fixtures.js";

const SHOTS = ".superpowers/sdd/2026-12-08-stxry-browser/shots";

async function ready(page) {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".nt-name")).toHaveText("stxry browser");
}

test("tiles use proxied favicons with a letter-badge fallback", async ({ page }) => {
  // A fake proxy serves one favicon and 404s another; nothing may reach icons.duckduckgo.com directly.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAGUlEQVR4nGNkYPhfz0AEYBxVSF+FIAIAANQjAV8sdh6aAAAAAElFTkSuQmCC", "base64");
  let direct = 0;
  await page.route(/icons\.duckduckgo\.com/, (route) => { direct++; return route.abort(); });
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, async (route) => {
    const url = route.request().url();
    if (url.endsWith("/health")) { return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "http://127.0.0.1:8715", "access-control-allow-credentials": "true" }, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) }); }
    if (/\/favicon\?host=www\.youtube\.com$/.test(url)) return route.fulfill({ status: 200, contentType: "image/png", body: png });
    return route.fulfill({ status: 404, contentType: "text/plain", body: "Not found" });
  });
  await page.routeWebSocket(/wisp-ping/, () => { /* mocked: opens without a server */ });
  await ready(page);
  const first = page.locator(".nt-tile").first();
  await expect(first.locator("img.nt-fav")).toHaveAttribute("src", "https://proxy.learnyai.net/favicon?host=www.youtube.com", { timeout: 15000 });
  await expect(first.locator("img.nt-fav")).toHaveAttribute("referrerpolicy", "no-referrer");
  await expect(page.locator(".nt-tile").nth(1).locator(".nt-badge")).toHaveText("T");
  await expect(page.locator('.nt-tile[title="Instagram"] .nt-badge')).toHaveText("I");
  expect(direct).toBe(0);
  expect(await page.locator("text=stxr14").count()).toBe(0);
});

test("dock marks the active page and tabs animate closed", async ({ page }) => {
  await ready(page);
  await page.locator('.dock-btn[data-open="stxry://games"]').click();
  await expect(page.locator('.dock-btn[data-open="stxry://games"]')).toHaveClass(/\bon\b/);
  await expect(page.locator(".tab")).toHaveCount(2);
  await page.locator(".tab.active .tab-close").click();
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.locator(".tab-ghost")).toHaveCount(0);
  await expect(page.locator('.dock-btn.on')).toHaveCount(0);
});

test("r1 screenshots", async ({ page }, info) => {
  const phone = info.project.name === "phone";
  await ready(page);
  await page.waitForTimeout(1500);
  if (phone) { await page.screenshot({ path: `${SHOTS}/r1-newtab-phone.png` }); return; }
  await page.screenshot({ path: `${SHOTS}/r1-newtab.png` });
  await page.locator(".nt-tile").nth(2).hover();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/r1-newtab-hover.png` });
  await page.mouse.move(5, 400);
  await page.locator('.dock-btn[data-action="settings"]').click();
  await expect(page.locator(".sm")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/r1-settings.png` });
});

test("r1 boot screenshot", async ({ page }, info) => {
  test.skip(info.project.name === "phone");
  await page.route(/proxy2?\.learnyai\.net/, async (route) => { await new Promise((r) => setTimeout(r, 2500)); await route.abort(); });
  await page.goto("/index.svg");
  await expect(page.locator(".boot-step")).toHaveCount(6);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/r1-boot.png` });
});
