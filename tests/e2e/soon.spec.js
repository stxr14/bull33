import { test, expect } from "./fixtures.js";

const SHOTS = ".superpowers/sdd/2026-12-08-stxry-browser/shots";

async function ready(page) {
  await page.route(/proxy2?\.learnyai\.net/, (r) => r.abort());
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
}

for (const [title, url, ico] of [["Games", "stxry://games", "gamepad-2"], ["Movies", "stxry://movies", "clapperboard"]]) {
  test(`${title} is a Coming soon page`, async ({ page }) => {
    await ready(page);
    await page.locator(`.dock-btn[data-open="${url}"]`).click();
    await expect(page.locator(".soon-text")).toHaveText("Coming soon...");
    await expect(page.locator(".soon-sub")).toHaveText(title);
    await expect(page.locator(`.soon-badge .ico-${ico}`)).toBeVisible();
    await expect(page.locator(".tab.active .tab-title")).toHaveText(title);
    await expect.poll(() => page.locator(".urlbar").evaluate((e) => e.value)).toBe(url);
    await expect(page.locator("iframe")).toHaveCount(0);
  });
}

test("r6 coming soon screenshot", async ({ page }, info) => {
  test.skip(info.project.name === "phone");
  await ready(page);
  await page.locator('.dock-btn[data-open="stxry://movies"]').click();
  await expect(page.locator(".soon-text")).toBeVisible();
  await page.mouse.move(5, 300);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/r6-coming-soon.png` });
});
