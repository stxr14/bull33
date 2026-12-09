import { test, expect } from "./fixtures.js";

const ORIGIN = "http://127.0.0.1:8715";
const TARGET = "https://www.myinstants.com/en/index/us/";

// A fake proxy whose frame page reports a navigation to the real site, like a proxied page would.
async function fakeProxy(page) {
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, (route) => {
    if (route.request().url().endsWith("/health")) return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": ORIGIN, "access-control-allow-credentials": "true" }, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) });
    return route.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><title>frame</title><script>
      parent.postMessage({ type: "stxry:ready" }, ${JSON.stringify(ORIGIN)});
      parent.postMessage({ type: "stxry:nav", url: "https://www.myinstants.com/en/other/", title: "Other page" }, ${JSON.stringify(ORIGIN)});
    </script>` });
  });
  await page.routeWebSocket(/wisp-ping/, () => { /* mocked: opens without a server */ });
}

async function ready(page) {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
}

test("effects loads the soundboard through the proxy and keeps the stxry:// URL and title", async ({ page }) => {
  await fakeProxy(page);
  await ready(page);
  await page.locator('.dock-btn[data-open="stxry://effects"]').click();
  const frame = page.locator(".web-frame");
  await expect(frame).toHaveAttribute("src", `https://proxy.learnyai.net/?r=2#u=${encodeURIComponent(TARGET)}`, { timeout: 15000 });
  await page.waitForTimeout(500); // let the fake page's navigation message arrive; it must be ignored
  await expect(page.locator(".urlbar").evaluate((e) => e.value)).resolves.toBe("stxry://effects");
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Effects");
  await expect(page.locator(".fx-frame")).toHaveCount(0); // no direct embed
});

test("effects shows the web view's fallback when no proxy is usable", async ({ page }) => {
  await page.route(/proxy2?\.learnyai\.net/, (r) => r.abort());
  await ready(page);
  await page.locator('.dock-btn[data-open="stxry://effects"]').click();
  await expect(page.locator(".web-fallback")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".urlbar").evaluate((e) => e.value)).resolves.toBe("stxry://effects");
  await expect(page.locator(".tab.active .tab-title")).toHaveText("Effects");
});
