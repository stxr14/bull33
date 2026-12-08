import { test, expect } from "@playwright/test";

test("boot screen shows 6 steps then the shell", async ({ page }) => {
  await page.goto("/index.svg");
  const boot = page.locator(".boot");
  await expect(boot).toBeVisible();
  await expect(page.locator(".boot-step")).toHaveCount(6);
  // proxy-dependent steps may warn locally; assert the warn text is present rather than failing
  await expect(page.locator(".boot-step.warn, .boot-step.done").first()).toBeVisible();
  await expect(boot).toHaveCount(0, { timeout: 15000 });
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
});
