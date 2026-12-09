import { test, expect } from "./fixtures.js";

const SHOTS = ".superpowers/sdd/2026-12-08-stxry-browser/shots";
const ORIGIN = "http://127.0.0.1:8715";

async function ready(page) {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
}
const save = (page, patch) => page.evaluate((p) => {
  const s = JSON.parse(localStorage.getItem("stxry.settings") || "{}");
  localStorage.setItem("stxry.settings", JSON.stringify({ ...s, ...p }));
}, patch);
const openSettings = async (page) => { await page.locator('.dock-btn[data-action="settings"]').click(); await expect(page.locator(".sm")).toBeVisible(); };

// A fake proxy: healthy /health, an open wisp socket, and a frame page that asks for a download.
async function fakeProxy(page, request) {
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, (route) => {
    const url = route.request().url();
    if (url.endsWith("/health")) return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": ORIGIN, "access-control-allow-credentials": "true" }, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) });
    return route.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><title>frame</title><script>
      const P = ${JSON.stringify(ORIGIN)};
      parent.postMessage({ type: "stxry:ready" }, P);
      addEventListener("message", (e) => {
        if (e.data && e.data.type === "stxry:confirm-result") parent.postMessage({ type: "stxry:nav", url: "https://example.com/", title: "answer " + e.data.allow }, P);
      });
      const target = decodeURIComponent(location.hash.slice(3));
      if (target.includes("ask")) parent.postMessage(Object.assign({ type: "stxry:confirm", id: "t" + Math.random().toString(36).slice(2) }, ${JSON.stringify(request)}), P);
      else parent.postMessage({ type: "stxry:nav", url: target, title: "loaded" }, P);
    </script>` });
  });
  await page.routeWebSocket(/wisp-ping/, () => { /* mocked: opens without a server */ });
}

test.describe("security prompts", () => {
  test("download prompt: Block answers false, Allow answers true", async ({ page }, info) => {
    await fakeProxy(page, { kind: "download", filename: "report<b>.pdf", host: "files.example.com" });
    await ready(page);
    await page.locator(".urlbar").fill("https://files.example.com/ask");
    await page.locator(".urlbar").press("Enter");
    const prompt = page.getByRole("alertdialog");
    await expect(prompt).toBeVisible({ timeout: 15000 });
    await expect(prompt.locator(".sp-title")).toHaveText("Download report<b>.pdf?"); // rendered as text, not markup
    await expect(prompt.locator(".sp-body")).toHaveText("From files.example.com");
    if (info.project.name === "desktop") { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}/r2-security-prompt.png` }); }
    await prompt.getByRole("button", { name: "Block" }).click();
    await expect(page.locator(".tab.active .tab-title")).toHaveText("answer false");
    await page.locator(".urlbar").fill("https://files.example.com/ask-again");
    await page.locator(".urlbar").press("Enter");
    await page.getByRole("alertdialog").getByRole("button", { name: "Allow" }).click();
    await expect(page.locator(".tab.active .tab-title")).toHaveText("answer true");
  });

  test("pop-up allowed opens a stxry tab; with prompts off it is blocked silently", async ({ page }) => {
    await fakeProxy(page, { kind: "popup", url: "https://popup.example/", host: "site.example" });
    await ready(page);
    await page.locator(".urlbar").fill("https://site.example/ask");
    await page.locator(".urlbar").press("Enter");
    const prompt = page.getByRole("alertdialog");
    await expect(prompt.locator(".sp-title")).toHaveText("site.example wants to open a pop-up", { timeout: 15000 });
    await prompt.getByRole("button", { name: "Open in new tab" }).click();
    await expect(page.locator(".tab")).toHaveCount(2);
    await expect(page.locator(".tab.active .tab-title")).toHaveText("loaded");
    await expect.poll(() => page.locator(".urlbar").evaluate((e) => e.value)).toBe("https://popup.example/");

    await save(page, { askPrompts: false });
    await page.reload();
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    await page.locator(".urlbar").fill("https://site.example/ask");
    await page.locator(".urlbar").press("Enter");
    await expect(page.locator(".tab.active .tab-title")).toHaveText("answer false", { timeout: 15000 });
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page.locator(".tab")).toHaveCount(1);
  });

  test("permission answers are remembered per host for the session", async ({ page }) => {
    await fakeProxy(page, { kind: "permission", permission: "camera", host: "cam.example" });
    await ready(page);
    await page.locator(".urlbar").fill("https://cam.example/ask");
    await page.locator(".urlbar").press("Enter");
    const prompt = page.getByRole("alertdialog");
    await expect(prompt.locator(".sp-title")).toHaveText("cam.example wants to use your camera", { timeout: 15000 });
    await page.keyboard.press("Escape");
    await expect(page.locator(".tab.active .tab-title")).toHaveText("answer false");
    await page.locator(".urlbar").fill("https://cam.example/ask2");
    await page.locator(".urlbar").press("Enter");
    await expect(page.locator(".tab.active .tab-title")).toHaveText("answer false");
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
  });
});

test.describe("devtools lock", () => {
  test.use({ devtoolsLock: true });
  test("a detection blacks out the app until reload and drops every frame", async ({ page }, info) => {
    await ready(page);
    await expect(page.locator(".dt-lock")).toHaveCount(0);
    await page.evaluate(() => window.stxry.devtools.simulate());
    const lock = page.locator(".dt-lock");
    await expect(lock).toBeVisible();
    await expect(lock).toContainText("Developer tools are restricted");
    await expect(lock.locator("svg")).toHaveCount(1);
    await expect(page.locator("iframe")).toHaveCount(0);
    if (info.project.name === "desktop") await page.screenshot({ path: `${SHOTS}/r2-devtools-lock.png` });
    await page.waitForTimeout(1500);
    await expect(lock).toBeVisible(); // it does not lift by itself
    // F12 and Ctrl+Shift+I are swallowed
    const prevented = await page.evaluate(() => {
      const ev = new KeyboardEvent("keydown", { key: "F12", code: "F12", bubbles: true, cancelable: true });
      document.dispatchEvent(ev); return ev.defaultPrevented;
    });
    expect(prevented).toBe(true);
    await save(page, { devtoolsLock: false });
    await page.reload();
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".dt-lock")).toHaveCount(0);
  });
});

test.describe("appearance settings", () => {
  test("accent, tile size, labels, clock, animations and scale reach the page", async ({ page }) => {
    await ready(page);
    await openSettings(page);
    await page.getByRole("radio", { name: "Violet" }).click();
    await page.getByRole("radiogroup", { name: "Tile size" }).getByRole("radio", { name: "Large" }).click();
    await page.getByRole("radiogroup", { name: "Animations" }).getByRole("radio", { name: "Off" }).click();
    await page.getByRole("radiogroup", { name: "UI scale" }).getByRole("radio", { name: "110%" }).click();
    await page.getByRole("switch", { name: "Show tile labels" }).click();
    await page.getByRole("switch", { name: "Show clock on New Tab" }).click();
    await page.getByRole("switch", { name: "24-hour clock" }).click();
    const root = page.locator(".stxry-root");
    await expect(root).toHaveAttribute("data-accent", "violet");
    await expect(root).toHaveAttribute("data-tiles", "large");
    await expect(root).toHaveAttribute("data-motion", "off");
    await expect(root).toHaveAttribute("data-scale", "110");
    await expect(root).toHaveAttribute("data-labels", "off");
    await page.keyboard.press("Escape");
    await expect(page.locator(".nt-clock")).toBeVisible();
    await expect(page.locator(".nt-clock-time")).toHaveText(/^\d{2}:\d{2}$/);
    await expect(page.locator(".nt-tile-label").first()).toBeHidden();
  });

  test("shortcuts can open in a new tab; tabs restore on start", async ({ page }) => {
    await ready(page);
    await save(page, { shortcutTarget: "new", restoreTabs: true });
    await page.reload();
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    await page.locator(".urlbar").fill("stxry://effects");
    await page.locator(".urlbar").press("Enter");
    await page.locator(".tab-new").click();
    await page.locator(".nt-tile").first().click();
    await expect(page.locator(".tab")).toHaveCount(3);
    await expect.poll(async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("stxry.settings")).savedTabs))).toEqual(["stxry://effects", "stxry://newtab", "https://www.youtube.com/"]);
    await page.reload();
    await expect(page.locator(".tab")).toHaveCount(3, { timeout: 15000 });
    await expect(page.locator(".tab").first()).toHaveClass(/active/);
  });
});

const THEME_SHOTS = ["aurora", "ocean", "galaxy", "snowfall"];
test("r2 screenshots", async ({ page }, info) => {
  test.skip(info.project.name === "phone");
  await page.route(/icons\.duckduckgo\.com/, (r) => r.continue());
  await ready(page);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/r2-newtab.png` });
  for (const t of THEME_SHOTS) {
    await save(page, { theme: t });
    await page.reload();
    await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${SHOTS}/r2-theme-${t}.png` });
  }
  await save(page, { theme: "christmas", showClock: true });
  await page.reload();
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await openSettings(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/r2-settings-appearance.png` });
});

test.describe("devtools lock in normal use", () => {
  test.use({ devtoolsLock: true });
  test("does not trigger while browsing normally", async ({ page }) => {
    await ready(page);
    await page.locator(".tab-new").click();
    await page.locator(".urlbar").fill("stxry://effects");
    await page.locator(".urlbar").press("Enter");
    await page.waitForTimeout(5000); // five size/console checks and two timing checks
    await expect(page.locator(".dt-lock")).toHaveCount(0);
  });
});
