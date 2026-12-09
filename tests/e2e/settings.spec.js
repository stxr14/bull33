import { test, expect } from "./fixtures.js";

const SHOTS = ".superpowers/sdd/2026-12-08-stxry-browser/shots";

async function ready(page) {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
}
const openSettings = async (page) => {
  await page.locator('.dock-btn[data-action="settings"]').click();
  await expect(page.locator(".sm")).toBeVisible();
};
const input = (page, label) => page.getByLabel(label, { exact: true });
const val = (loc) => loc.evaluate((e) => e.value);
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("stxry.settings") ?? "{}"));

test("opens from dock; theme select changes root data-theme", async ({ page }) => {
  await ready(page);
  await openSettings(page);
  await expect(page.locator(".sm-nav-item.active")).toHaveText("Appearance");
  await page.locator(".sm select").selectOption("night");
  await expect(page.locator(".stxry-root")).toHaveAttribute("data-theme", "night");
  expect((await stored(page)).themeAuto).toBe(false);
  await page.locator(".sm select").selectOption("auto");
  expect((await stored(page)).themeAuto).toBe(true);
  await expect(page.locator(".stxry-root")).toHaveAttribute("data-theme", /^(christmas|aurora)$/);
});

test("countdown banner shows in every section and stops when closed", async ({ page }, info) => {
  await ready(page);
  await openSettings(page);
  const banner = page.locator(".sm-xmas");
  await expect(banner).toContainText(/Christmas in \d+d \d\d?h \d\d?m \d\d?s|Merry Christmas!/);
  if (info.project.name === "desktop") { await page.waitForTimeout(600); await page.screenshot({ path: `${SHOTS}/r3-countdown.png` }); }
  for (const name of ["Privacy", "Prxy", "Advanced"]) {
    await page.locator(".sm-nav-item", { hasText: name }).click();
    await expect(banner).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(page.locator(".sm")).toHaveCount(0);
});

test("stars toggle persists across reload", async ({ page }) => {
  await ready(page);
  await openSettings(page);
  const stars = page.getByRole("switch", { name: "Stars", exact: true });
  await expect(stars).toHaveAttribute("aria-checked", "true");
  await stars.click();
  await expect(stars).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await ready(page);
  await openSettings(page);
  await expect(page.getByRole("switch", { name: "Stars", exact: true })).toHaveAttribute("aria-checked", "false");
});

test("Esc closes, focus returns to dock, focus is trapped, one instance only", async ({ page }) => {
  await ready(page);
  const dockBtn = page.locator('.dock-btn[data-action="settings"]');
  await dockBtn.focus();
  await dockBtn.click();
  await expect(page.locator(".sm")).toBeVisible();
  await dockBtn.dispatchEvent("click");
  await expect(page.locator(".sm")).toHaveCount(1);
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement.closest(".sm"))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.locator(".sm")).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.getAttribute("data-action"))).toBe("settings");
});

test("prxy rows, https validation and 30 server cap", async ({ page }) => {
  await ready(page);
  await openSettings(page);
  await page.locator('.sm-nav-item[data-section="prxy"]').click();
  await expect(page.locator(".sm-server")).toHaveCount(2);
  await expect(page.locator(".sm-server-status").first()).not.toHaveText("");
  const add = input(page, "Server address");
  await add.fill("http://x.com");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator(".sm-msg[data-kind]")).toHaveText("Must be an https:// address");
  for (let i = 0; i < 28; i++) {
    await input(page, "Server address").fill(`https://s${i}.invalid`);
    await page.getByRole("button", { name: "Add", exact: true }).click();
  }
  await expect(page.locator(".sm-server")).toHaveCount(30);
  await input(page, "Server address").fill("https://one-more.invalid");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator(".sm-msg[data-kind]")).toHaveText("Up to 30 servers");
  await expect(page.locator(".sm-server")).toHaveCount(30);
});

test("blocked cloak popup shows message and keeps the switch off", async ({ page }) => {
  await page.addInitScript(() => { window.open = () => null; });
  await ready(page);
  await openSettings(page);
  await page.locator('.sm-nav-item[data-section="privacy"]').click();
  const t = page.getByRole("switch", { name: "About:Blank Cloak", exact: true });
  await t.click();
  await expect(page.locator(".sm-msg[data-kind]")).toHaveText("Allow pop-ups to use the cloak");
  await expect(t).toHaveAttribute("aria-checked", "false");
  expect((await stored(page)).aboutBlankCloak ?? false).toBe(false);
});

test("advanced: shortcuts, import error, reset, clear-all confirm", async ({ page }) => {
  await ready(page);
  await openSettings(page);
  await page.locator('.sm-nav-item[data-section="advanced"]').click();
  await input(page, "New shortcut name").fill("Example");
  await input(page, "New shortcut URL").fill("http://example.com");
  await page.locator(".sm-shortcut").last().getByRole("button", { name: "Add" }).click();
  await expect(page.locator(".sm-msg[data-kind]").first()).toHaveText("Must be an https:// address");
  await input(page, "New shortcut URL").fill("https://example.com");
  await page.locator(".sm-shortcut").last().getByRole("button", { name: "Add" }).click();
  expect((await stored(page)).shortcuts).toHaveLength(9);

  // setInputFiles rejects XHTML inputs inside the SVG document, so hand the input a file directly.
  await page.locator('input[type="file"]').evaluate((e) => {
    const dt = new DataTransfer();
    dt.items.add(new File(["{nope"], "bad.json", { type: "application/json" }));
    e.files = dt.files;
    e.dispatchEvent(new Event("change"));
  });
  await expect(page.getByText("Invalid settings")).toBeVisible();

  await page.getByRole("button", { name: "Reset settings" }).click();
  await expect(page.getByText("Settings reset")).toBeVisible();
  expect((await stored(page)).shortcuts).toHaveLength(8);

  await page.getByRole("button", { name: "Clear all data" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(page.locator(".sm")).toBeVisible();
});

test("shortcut edits show on New Tab immediately", async ({ page }) => {
  await ready(page);
  await expect(page.locator(".nt-tile")).toHaveCount(8);
  await openSettings(page);
  await page.locator('.sm-nav-item[data-section="advanced"]').click();
  await page.getByRole("button", { name: "Remove Twitch" }).click();
  await expect(page.locator(".nt-tile")).toHaveCount(7);
});

test("screenshot", async ({ page }, info) => {
  await ready(page);
  await openSettings(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${info.project.name === "phone" ? "settings-phone" : "settings-1280x800"}.png` });
});
