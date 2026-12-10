import { test, expect } from "./fixtures.js";

const ORIGIN = "http://127.0.0.1:8715";

// Fake proxy frame: on load it reports a page; it forwards a shortcut when asked, and answers Back with "home".
async function fakeProxy(page) {
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, (route) => {
    if (route.request().url().endsWith("/health")) return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": ORIGIN, "access-control-allow-credentials": "true" }, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) });
    return route.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><title>frame</title><script>
      const P = ${JSON.stringify(ORIGIN)};
      parent.postMessage({ type: "stxry:ready" }, P);
      parent.postMessage({ type: "stxry:nav", url: "https://example.com/", title: "Example" }, P);
      addEventListener("message", (e) => {
        if (e.data && e.data.type === "stxry:back") parent.postMessage({ type: "stxry:home" }, P);
        if (e.data && e.data.type === "test:key") parent.postMessage({ type: "stxry:key", cmd: e.data.cmd }, P);
      });
    </script>` });
  });
  await page.routeWebSocket(/wisp-ping/, () => { /* mocked */ });
}

async function openSite(page) {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await page.locator(".urlbar").fill("https://example.com/");
  await page.locator(".urlbar").press("Enter");
  await expect(page.locator(".web-frame")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Example");
}

test("Back on a fresh site returns the tab to the home screen", async ({ page }) => {
  await fakeProxy(page);
  await openSite(page);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("New Tab");
  await expect(page.locator(".nt-search")).toBeVisible();
  await expect(page.locator(".tab")).toHaveCount(1);
});

test("shortcuts pressed inside a page act on stxry tabs", async ({ page }) => {
  await fakeProxy(page);
  await openSite(page);
  const post = (cmd) => page.evaluate((c) => document.querySelector(".web-frame").contentWindow.postMessage({ type: "test:key", cmd: c }, "*"), cmd);
  await post("newtab");
  await expect(page.locator(".tab")).toHaveCount(2);
  await expect(page.locator(".tab.active .tab-title")).toHaveText("New Tab");
  await page.locator(".tab").first().click();
  await post("close");
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.locator(".tab.active .tab-title")).toHaveText("New Tab");
});

test("Back with the proxy offline goes home too, and no tab underline is drawn", async ({ page }) => {
  await page.route(/proxy2?\.learnyai\.net/, (r) => r.abort());
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".tab-ind")).toHaveCount(0);
  await page.locator(".urlbar").fill("https://example.com/");
  await page.locator(".urlbar").press("Enter");
  await expect(page.locator(".web-fallback")).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.locator(".nt-search")).toBeVisible();
});

test("Ctrl+T and Ctrl+W on the stxry page open and close stxry tabs", async ({ page }) => {
  await page.route(/proxy2?\.learnyai\.net/, (r) => r.abort());
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await page.locator(".nt-search").click();
  await page.keyboard.press("Control+t");
  await expect(page.locator(".tab")).toHaveCount(2);
  await page.keyboard.press("Control+w");
  await expect(page.locator(".tab")).toHaveCount(1);
});

test("Back on Effects (a wrapped tab) also goes home", async ({ page }) => {
  await fakeProxy(page);
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await page.locator('.dock-btn[data-open="stxry://effects"]').click();
  await expect(page.locator(".web-frame")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Effects");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("New Tab");
});
