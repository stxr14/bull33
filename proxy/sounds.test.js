import { test, expect } from "vitest";
import { parseInstants, listUrl, SOUND_PATH } from "./sounds.js";

const block = (path, name) => `<div class="instant">
<div class="circle small-button-background" style="background-color:#FF0000;"></div>
<button class="small-button" onclick="play('${path}', 'loader-1', 'x-1')" title="Play" type="button"></button>
<a href="/en/instant/x-1/" class="instant-link link-secondary">${name}</a>
</div>`;

test("parses name and mp3 path from each instant, decoding entities", () => {
  const html = `<div id="instants_container">${block("/media/sounds/vine-boom.mp3", "VINE BOOM SOUND")}${block("/media/sounds/fart.mp3", "Tom &amp; Jerry &#39;scream&#39;")}</div>`;
  expect(parseInstants(html)).toEqual([
    { name: "VINE BOOM SOUND", path: "/media/sounds/vine-boom.mp3" },
    { name: "Tom & Jerry 'scream'", path: "/media/sounds/fart.mp3" },
  ]);
});

test("skips anything that is not a myinstants mp3 path, and duplicates", () => {
  const html = block("https://evil.example/a.mp3", "a") + block("/media/sounds/../../etc.mp3", "b") + block("/media/sounds/x.wav", "c")
    + block("/media/sounds/ok.mp3", "ok") + block("/media/sounds/ok.mp3", "ok again");
  expect(parseInstants(html)).toEqual([{ name: "ok", path: "/media/sounds/ok.mp3" }]);
});

test("the sound path pattern is strict", () => {
  expect(SOUND_PATH.test("/media/sounds/vine-boom.mp3")).toBe(true);
  expect(SOUND_PATH.test("/media/sounds/a%20b(1).mp3")).toBe(true);
  for (const bad of ["/media/sounds/a/b.mp3", "/media/sounds/.mp3", "/media/x.mp3", "//evil.com/media/sounds/a.mp3", "/media/sounds/a.mp3?x"]) expect(SOUND_PATH.test(bad), bad).toBe(false);
});

test("list URLs: trending by default, search when a query is given", () => {
  expect(listUrl("", 1)).toBe("https://www.myinstants.com/en/index/us/");
  expect(listUrl(null, 3)).toBe("https://www.myinstants.com/en/index/us/?page=3");
  expect(listUrl("bruh moment", 1)).toBe("https://www.myinstants.com/en/search/?name=bruh%20moment");
  expect(listUrl("a&b", 2)).toBe("https://www.myinstants.com/en/search/?name=a%26b&page=2");
});

test("a 404 search page (myinstants' no-results answer) is an empty list, not an error", async () => {
  const { handleSounds } = await import("./sounds.js");
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("<html>No results</html>", { status: 404 });
  try {
    let status = 0, body = "";
    const res = { headersSent: false, writeHead(s) { status = s; return this; }, end(b) { body = String(b ?? ""); } };
    await handleSounds({ method: "GET", url: "/sounds?q=zzzz-no-such-sound" }, res, { origin: "https://cdn.jsdelivr.net" });
    expect(status).toBe(200);
    expect(JSON.parse(body)).toEqual({ sounds: [], more: false });
  } finally { globalThis.fetch = realFetch; }
});
