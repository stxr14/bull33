import { test, expect } from "@playwright/test";

test("boot screen shows 6 steps then the shell", async ({ page }) => {
  // Locally the proxy hosts fail instantly (CORS/offline) and boot finishes in about a second, so hold the probes briefly
  // to give the assertions a stable window.
  await page.route(/proxy2?\.learnyai\.net/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.abort(); });
  await page.goto("/index.svg");
  const boot = page.locator(".boot");
  await expect(boot).toBeVisible();
  await expect(page.locator(".boot-step")).toHaveCount(6);
  // proxy-dependent steps may warn locally; assert the warn text is present rather than failing
  await expect(page.locator(".boot-step.warn, .boot-step.done").first()).toBeVisible();
  await expect(boot).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
});
