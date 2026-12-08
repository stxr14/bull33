import { test, expect } from "@playwright/test";

const SHOTS = ".superpowers/sdd/2026-12-08-stxry-browser/shots";

// Playwright's toHaveValue rejects XHTML inputs inside the SVG document (lowercase nodeName), so read .value directly.
const urlValue = (page) => page.locator(".urlbar").evaluate((e) => e.value);

async function ready(page) {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".nt-name")).toHaveText("stxry browser");
}

test("new tab shows wordmark, search and 11 tiles; search navigates", async ({ page }) => {
  await ready(page);
  await expect(page.locator(".nt-search")).toBeVisible();
  await expect(page.locator(".nt-tile")).toHaveCount(11);
  await expect(page.locator(".tab.active .tab-title")).toHaveText("New Tab");
  await page.locator(".nt-search").fill("example.com");
  await page.locator(".nt-search").press("Enter");
  await expect.poll(() => urlValue(page)).toBe("https://example.com/");
});

test("tile right-click menu opens in new tab, removes, and closes on Esc", async ({ page }) => {
  await ready(page);
  await page.locator(".nt-tile").first().click({ button: "right" });
  await expect(page.locator(".nt-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".nt-menu")).toHaveCount(0);

  await page.locator(".nt-tile").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Open in new tab" }).click();
  await expect(page.locator(".tab")).toHaveCount(2);
  await expect.poll(() => urlValue(page)).toBe("https://www.youtube.com/");

  await page.locator(".tab").first().click();
  await expect(page.locator(".nt-tile")).toHaveCount(11);
  await page.locator(".nt-tile").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await expect(page.locator(".nt-tile")).toHaveCount(10);
  await expect(page.locator(".nt-tile-label").first()).toHaveText("TikTok");
});

test("screenshot", async ({ page }, info) => {
  await ready(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/${info.project.name === "phone" ? "newtab-phone" : "newtab-1280x800"}.png` });
});
