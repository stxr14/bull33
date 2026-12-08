import { test, expect } from "@playwright/test";
test("tabs open, switch and close", async ({ page }) => {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.locator(".tab-new").click();
  await expect(page.locator(".tab")).toHaveCount(2);
  await page.locator(".urlbar").fill("stxry://effects");
  await page.locator(".urlbar").press("Enter");
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Effects");
  await page.locator(".tab.active .tab-close").click();
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.locator(".dock [data-open='stxry://ai']").click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("AI");
});
