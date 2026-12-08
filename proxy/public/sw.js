// Scramjet 2.x controller service worker: only requests under the controller's /~/sj/ prefix are proxied.
importScripts("/controller/controller.sw.js");

self.addEventListener("fetch", (event) => {
  if ($scramjetController.shouldRoute(event)) {
    event.respondWith($scramjetController.route(event));
  }
});
