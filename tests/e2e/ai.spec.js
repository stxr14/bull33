import { test, expect } from "./fixtures.js";

const ORIGIN = "http://127.0.0.1:8715";
const SHOTS = ".superpowers/sdd/2026-12-08-stxry-browser/shots";
const CORS = { "access-control-allow-origin": ORIGIN, "access-control-allow-credentials": "true" };

const ndjson = (...events) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";
const answer = (text, sessionId = "sess1") => ndjson(
  { event: "ready", padding: " ".repeat(32) },
  { event: "meta", sessionId, rateSessionId: "rate1.sig" },
  ...text.match(/[\s\S]{1,12}/g).map((t) => ({ event: "chunk", text: t })),
  { event: "done", sessionId, answer: text },
);

// A fake proxy: healthy /health, an open wisp socket, and /learny/* answered by `learny(request)`.
async function fakeProxy(page, learny, log = []) {
  await page.route(/proxy2\.learnyai\.net/, (r) => r.abort());
  await page.route(/https:\/\/proxy\.learnyai\.net\/.*/, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/health") return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: JSON.stringify({ ok: true, version: "1", name: "Test" }) });
    if (url.pathname === "/learny/status") return route.fulfill({ status: 200, contentType: "application/json", headers: CORS, body: '{"ok":true,"platform":{"available":true}}' });
    if (url.pathname.startsWith("/learny/")) {
      const body = JSON.parse(route.request().postData() || "{}");
      log.push({ path: url.pathname, body, type: route.request().headers()["content-type"] });
      const r = await learny(url.pathname, body, log);
      if (r === null) return; // never answer (a stream that hangs until Stop)
      return route.fulfill({ status: r.status ?? 200, contentType: r.type ?? "application/x-ndjson; charset=utf-8", headers: CORS, body: r.body });
    }
    return route.fulfill({ status: 404, headers: CORS, body: "no" });
  });
  await page.routeWebSocket(/wisp-ping/, () => { /* mocked: opens without a server */ });
}

async function openAI(page) {
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await page.locator('.dock-btn[data-open="stxry://ai"]').click();
  await expect(page.locator(".ai-input")).toBeVisible({ timeout: 15000 });
}

const openSide = async (page, info) => { if (info.project.name === "phone") { await page.locator(".ai-toggle").click(); await page.waitForTimeout(350); } };

test("empty state, send, streamed reply, Recent, New chat", async ({ page }, info) => {
  const log = [];
  await fakeProxy(page, (path, body) => (path === "/learny/ask-stream" ? { body: answer(body.message === "hi" ? "Hello! **How** can I help?" : "Second answer") } : { body: "{}", type: "application/json" }), log);
  await openAI(page);
  await expect(page.locator(".ai-empty-h")).toHaveText("What can I help with?");
  await expect(page.locator(".ai-empty-h .ai-accent")).toHaveText("What");
  await expect(page.locator(".ai-model option")).toHaveText(["Learny 1"]);
  await expect(page.locator(".ai-send")).toBeDisabled();
  await expect(page.locator(".tab.active .tab-title")).toHaveText("AI");

  await page.locator(".ai-input").fill("hi");
  await page.locator(".ai-input").press("Enter");
  await expect(page.locator(".ai-user .ai-bubble")).toHaveText("hi");
  await expect(page.locator(".ai-reply").last()).toHaveText("Hello! How can I help?");
  await expect(page.locator(".ai-reply strong")).toHaveText("How");
  await expect(page.locator(".ai-empty")).toBeHidden();
  await expect(page.locator(".ai-caret")).toHaveCount(0);
  expect(log[0]).toMatchObject({ path: "/learny/ask-stream", body: { message: "hi" }, type: "text/plain;charset=UTF-8" });

  // follow-up reuses the chat's Learny session; Shift+Enter makes a newline instead of sending
  await page.locator(".ai-input").press("Shift+Enter");
  await expect(page.locator(".ai-user")).toHaveCount(1);
  await page.locator(".ai-input").fill("more");
  await page.locator(".ai-send").click();
  await expect(page.locator(".ai-reply").last()).toHaveText("Second answer");
  expect(log[1].body).toMatchObject({ message: "more", sessionId: "sess1", rateSession: "rate1.sig" });

  await openSide(page, info);
  await expect(page.locator(".ai-item")).toHaveCount(1);
  await expect(page.locator(".ai-item.on .ai-item-t")).toHaveText("hi");
  await page.locator(".ai-new").click();
  await expect(page.locator(".ai-empty")).toBeVisible();
  await expect(page.locator(".ai-msg")).toHaveCount(0);
  await expect(page.locator(".ai-item.on")).toHaveCount(0);

  // the chat survives a reload and reopens from Recent
  await page.reload();
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await page.locator('.dock-btn[data-open="stxry://ai"]').click();
  await openSide(page, info);
  await page.locator(".ai-item-open").first().click();
  await expect(page.locator(".ai-msg")).toHaveCount(4);
  await openSide(page, info);
  await page.locator(".ai-item").first().hover();
  await page.locator(".ai-item-del").first().click();
  await expect(page.locator(".ai-item")).toHaveCount(0);
  await expect(page.locator(".ai-empty")).toBeVisible();
});

test("Stop aborts the stream and cancels the request", async ({ page }) => {
  const log = [];
  await fakeProxy(page, (path) => (path === "/learny/ask-stream" ? null : { body: '{"ok":true}', type: "application/json" }), log);
  await openAI(page);
  await page.locator(".ai-input").fill("tell me a long story");
  await page.locator(".ai-input").press("Enter");
  const send = page.locator(".ai-send");
  await expect(send).toHaveAttribute("aria-label", "Stop");
  await expect(page.locator(".ai-thinking")).toBeVisible();
  await send.click();
  await expect(send).toHaveAttribute("aria-label", "Send");
  await expect(page.locator(".ai-assistant")).toHaveCount(0);
  await expect.poll(() => log.find((l) => l.path === "/learny/cancel")?.body.requestId).toBe(log[0].body.requestId);
});

test("errors show inline with Retry", async ({ page }) => {
  let calls = 0;
  await fakeProxy(page, (path) => {
    if (path !== "/learny/ask-stream") return { body: "{}", type: "application/json" };
    calls++;
    return calls === 1 ? { body: ndjson({ event: "ready" }, { event: "error", error: "Learny AI was unable to give a response. Please try again later.", status: 500, retryable: true }) } : { body: answer("Worked this time.") };
  });
  await openAI(page);
  await page.locator(".ai-input").fill("hello");
  await page.locator(".ai-input").press("Enter");
  await expect(page.locator(".ai-error")).toContainText("unable to give a response");
  await page.locator(".ai-retry").click();
  await expect(page.locator(".ai-error")).toHaveCount(0);
  await expect(page.locator(".ai-reply")).toHaveText("Worked this time.");
  await expect(page.locator(".ai-user")).toHaveCount(1);
});

test("a busy proxy answer (429) is shown inline", async ({ page }) => {
  await fakeProxy(page, () => ({ status: 429, type: "application/json", body: '{"error":"Something went wrong."}' }));
  await openAI(page);
  await page.locator(".ai-input").fill("hello");
  await page.locator(".ai-input").press("Enter");
  await expect(page.locator(".ai-error")).toContainText("Learny is busy");
});

test("links open as new stxry tabs", async ({ page }) => {
  await fakeProxy(page, (path) => (path === "/learny/ask-stream" ? { body: answer("See [example](https://example.com/) and [bad](javascript:alert(1)).") } : { body: "{}", type: "application/json" }));
  await openAI(page);
  await page.locator(".ai-input").fill("link?");
  await page.locator(".ai-input").press("Enter");
  await expect(page.locator(".ai-reply a")).toHaveCount(1);
  await expect(page.locator(".ai-reply a")).toHaveAttribute("rel", "noopener noreferrer");
  await page.locator(".ai-reply a").click();
  await expect(page.locator(".tab")).toHaveCount(3);
  await expect.poll(() => page.locator(".urlbar").evaluate((e) => e.value)).toBe("https://example.com/");
});

test("no proxy: the sign-in/offline fallback", async ({ page }) => {
  await page.route(/proxy2?\.learnyai\.net/, (r) => r.abort());
  await page.goto("/index.svg");
  await expect(page.locator(".shell")).toBeVisible({ timeout: 15000 });
  await page.locator('.dock-btn[data-open="stxry://ai"]').click();
  await expect(page.locator(".ai .web-fallback")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".web-fb-msg")).toHaveText("Proxy offline");
  await expect(page.locator(".ai-input")).toHaveCount(0);
});

test("r6 AI screenshots", async ({ page }, info) => {
  test.skip(info.project.name === "phone");
  const reply = [
    "Here's a quick way to **reverse a string** in JavaScript:",
    "",
    "```js",
    "const reverse = (s) => [...s].reverse().join(\"\");",
    "reverse(\"stxry\"); // \"yrxts\"",
    "```",
    "",
    "A few things to know:",
    "- Spreading with `[...s]` splits by *code points*, so emoji stay intact",
    "- `split(\"\")` is shorter but breaks surrogate pairs",
    "- For huge strings, a simple loop is fastest",
    "",
    "Read more on [MDN](https://developer.mozilla.org/).",
  ].join("\n");
  await fakeProxy(page, (path, body) => (path === "/learny/ask-stream" ? { body: answer(body.message.startsWith("Plan") ? "Sure! Start with the basics and build up." : reply) } : { body: "{}", type: "application/json" }));
  await openAI(page);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${SHOTS}/r6-ai-empty.png` });
  for (const q of ["Plan a study session for chemistry", "Explain recursion simply", "How do I reverse a string in JS?"]) {
    if (await page.locator(".ai-msg").count()) await page.locator(".ai-new").click();
    await page.locator(".ai-input").fill(q);
    await page.locator(".ai-input").press("Enter");
    await expect(page.locator(".ai-caret")).toHaveCount(0);
    await expect(page.locator(".ai-send")).toHaveAttribute("aria-label", "Send");
  }
  await expect(page.locator(".md-code")).toBeVisible();
  await page.mouse.move(5, 300);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/r6-ai-chat.png` });
});
