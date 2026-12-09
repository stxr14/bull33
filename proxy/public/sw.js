// Scramjet 2.x controller service worker: only requests under the controller's /~/sj/ prefix are proxied.
importScripts("/controller/controller.sw.js");

// Downloads (Content-Disposition: attachment on a page navigation) wait for the user's answer in stxry.
const waiting = new Map();
const preallowed = new Map(); // url -> expiry, for <a download> links the user already allowed
let seq = 0;

self.addEventListener("message", (e) => {
  const d = e.data;
  if (!d || typeof d.type !== "string") return;
  if (d.type === "stxry:sw-answer" && waiting.has(d.id)) { waiting.get(d.id)(d.allow === true); waiting.delete(d.id); }
  if (d.type === "stxry:sw-preallow" && typeof d.url === "string") preallowed.set(d.url, Date.now() + 15000);
});

function filenameOf(cd, url) {
  const star = /filename\*\s*=\s*[^']*'[^']*'([^;]+)/i.exec(cd);
  if (star) { try { return decodeURIComponent(star[1].trim()); } catch { /* fall through */ } }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(cd);
  if (plain) return plain[1].trim();
  try { return decodeURIComponent(new URL(url).pathname.split("/").pop()) || "file"; } catch { return "file"; }
}

async function guard(event, res) {
  const req = event.request;
  if (req.mode !== "navigate" && req.destination !== "document" && req.destination !== "iframe") return res;
  const cd = res.headers.get("content-disposition") || "";
  if (!/^\s*attachment/i.test(cd)) return res;
  const pre = preallowed.get(req.url);
  if (pre && pre > Date.now()) { preallowed.delete(req.url); return res; }
  const pages = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter((c) => new URL(c.url).pathname === "/");
  if (!pages.length) return new Response(null, { status: 204 });
  const id = `d${Date.now().toString(36)}${++seq}`;
  const allow = await new Promise((resolve) => {
    waiting.set(id, resolve);
    setTimeout(() => { if (waiting.delete(id)) resolve(false); }, 120000);
    for (const c of pages) c.postMessage({ type: "stxry:sw-confirm", id, filename: filenameOf(cd, req.url).slice(0, 255), url: req.url });
  });
  return allow ? res : new Response(null, { status: 204 }); // 204 leaves the page where it was
}

self.addEventListener("fetch", (event) => {
  if ($scramjetController.shouldRoute(event)) {
    event.respondWith($scramjetController.route(event).then((res) => guard(event, res)));
  }
});
