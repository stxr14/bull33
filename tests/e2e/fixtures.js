import { test as base, expect } from "@playwright/test";

// Playwright attaches over CDP, which DevTools detectors can see, so every spec runs with devtoolsLock off
// (merged into stored settings before the app loads) unless it opts in with test.use({ devtoolsLock: true }).
export const test = base.extend({
  devtoolsLock: [false, { option: true }],
  page: async ({ page, devtoolsLock }, use) => {
    if (!devtoolsLock) {
      await page.addInitScript(() => {
        try {
          if (location.port !== "8715") return;
          const s = JSON.parse(localStorage.getItem("stxry.settings") || "{}");
          if (s.devtoolsLock !== false) { s.devtoolsLock = false; localStorage.setItem("stxry.settings", JSON.stringify(s)); }
        } catch { /* storage unavailable */ }
      });
    }
    await use(page);
  },
});
export { expect };
