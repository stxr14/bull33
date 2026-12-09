import { el, icon } from "../ui/dom.js";
import { titleFor, isHttpUrl, serverChangeAction } from "../ui/tabs.js";
import { parseConfirm } from "../lib/security.js";

const READY_TIMEOUT_MS = 10_000;
// Bump when proxy/public/index.html changes, so browsers don't keep a day-old copy of the proxy page.
const HOST_REV = 2;
const originOf = (base) => { try { return new URL(base).origin; } catch { return null; } };

// Button with a leading Lucide icon; the accessible name stays the label text.
function btnI(name, text, cls) {
  const b = el("button", `${cls} btn-i`, { type: "button" });
  b.append(icon(name, 15), el("span", "", { text }));
  return b;
}

// Web page view: shows a URL through the proxy frame, or a "Proxy offline" panel when no server is usable.
export function mount(container, ctx, tab) {
  const wrap = el("div", "web");
  container.append(wrap);
  let frame = null, frameBase = null, mode = "none", readyTimer = 0, offChange = null, pollTimer = 0, destroyed = false;
  let focusHandler = null;

  const startUrl = () => tab.url;
  const clearTimers = () => { clearTimeout(readyTimer); readyTimer = 0; };
  const loading = (v) => tab.setLoading?.(v);
  const dropFrame = () => { clearTimers(); loading(false); frame?.remove(); frame = null; frameBase = null; };
  const dropFocus = () => { if (focusHandler) { removeEventListener("focus", focusHandler); focusHandler = null; } };

  function post(type, extra) {
    const origin = frameBase && originOf(frameBase);
    if (frame?.contentWindow && origin) frame.contentWindow.postMessage({ type, ...extra }, origin);
  }

  function showFrame(base) {
    if (!isHttpUrl(startUrl())) { showFallback(); return; }
    dropFrame(); dropFocus(); wrap.replaceChildren();
    mode = "frame"; frameBase = base;
    frame = el("iframe", "web-frame", { src: `${base.replace(/\/$/, "")}/?r=${HOST_REV}#u=${encodeURIComponent(startUrl())}`, allow: "fullscreen; autoplay; clipboard-write; clipboard-read; camera; microphone; geolocation", title: tab.title || "Page" });
    wrap.append(frame);
    loading(true);
    const failed = frame;
    const fail = () => {
      if (destroyed || frame !== failed) return;
      ctx.servers?.reportFailure?.();
      showFallback();
    };
    readyTimer = setTimeout(fail, READY_TIMEOUT_MS);
  }

  function showFallback() {
    dropFrame(); dropFocus(); wrap.replaceChildren();
    mode = "fallback";
    const servers = ctx.servers;
    const loginRes = (servers?.results ?? []).find((r) => r.reason === "login");
    const needsLogin = !servers?.current && !!loginRes;
    const safe = isHttpUrl(startUrl());
    const box = el("div", "web-fallback");
    const badge = el("div", "web-fb-badge");
    badge.append(icon("globe", 26));
    box.append(
      badge,
      el("strong", "web-fb-title", { text: titleFor(startUrl()) }),
      el("div", "web-fb-url", { text: startUrl() }),
      el("div", "web-fb-msg", { text: servers ? (needsLogin ? "Sign in to your proxy" : "Proxy offline") : "Proxy is still starting" }),
    );
    const row = el("div", "web-fb-actions");
    if (!safe) { box.append(row); wrap.append(box); return; }
    if (needsLogin) {
      const b = btnI("log-in", "Sign in", "btn btn-primary");
      b.addEventListener("click", () => {
        window.open(`${loginRes.base.replace(/\/$/, "")}/health`, "_blank", "noopener");
        dropFocus();
        focusHandler = () => { dropFocus(); recheck(); };
        addEventListener("focus", focusHandler);
      });
      row.append(b);
    }
    if (servers?.current) {
      const retry = btnI("rotate-cw", "Retry", "btn btn-primary");
      retry.addEventListener("click", () => render());
      row.append(retry);
    }
    const check = btnI("refresh-cw", "Check servers", "btn");
    check.disabled = !servers;
    check.addEventListener("click", () => recheck());
    if (isHttpUrl(startUrl())) {
      const open = btnI("external-link", "Open in new tab", "btn");
      open.addEventListener("click", () => window.open(startUrl(), "_blank", "noopener"));
      row.append(open);
    }
    row.append(check);
    box.append(row);
    wrap.append(box);
  }

  async function recheck() {
    try { await ctx.servers?.check(); } catch { /* shown as offline */ }
    if (!destroyed) render();
  }

  function render() {
    const base = ctx.servers?.current?.base;
    if (base) showFrame(base); else showFallback();
  }

  function onMessage(e) {
    // Only the current proxy frame may talk to us, and only from its exact origin.
    if (!frame || e.source !== frame.contentWindow || e.origin !== originOf(frameBase)) return;
    const d = e.data;
    if (!d || typeof d.type !== "string") return;
    if (d.type === "stxry:ready") { clearTimers(); loading(false); }
    else if (d.type === "stxry:nav" && typeof d.url === "string" && /^https?:\/\//i.test(d.url)) {
      clearTimers(); loading(false);
      tab.setUrl(d.url);
      tab.setTitle(typeof d.title === "string" && d.title.trim() ? d.title.trim() : titleFor(d.url));
    } else if (d.type === "stxry:key" && typeof d.cmd === "string") {
      ctx.shell?.shortcut?.(d.cmd, { repeat: d.repeat === true });
    } else if (d.type === "stxry:home") {
      ctx.shell?.home?.(tab);
    } else if (d.type === "stxry:confirm") {
      const req = parseConfirm(d);
      if (!req) return;
      const from = frame;
      Promise.resolve(ctx.security ? ctx.security.ask(req) : false).catch(() => false)
        .then((allow) => { if (frame === from && !destroyed) post("stxry:confirm-result", { id: req.id, allow: allow === true }); });
    }
  }
  addEventListener("message", onMessage);

  function watchServers() {
    const attach = () => {
      offChange = ctx.servers.onChange((payload) => {
        if (destroyed) return;
        const act = serverChangeAction(mode, frameBase, payload);
        if (act === "render") render(); else if (act === "refresh") showFallback();
      });
    };
    if (ctx.servers) attach();
    else {
      let tries = 0;
      pollTimer = setInterval(() => {
        if (ctx.servers) { clearInterval(pollTimer); pollTimer = 0; attach(); if (mode === "fallback") render(); }
        else if (++tries > 240) { clearInterval(pollTimer); pollTimer = 0; }
      }, 500);
    }
  }

  render();
  watchServers();

  return {
    title: tab.title || titleFor(startUrl()),
    onNav(cmd) {
      if (mode === "frame") {
        if (cmd === "back" || cmd === "forward" || cmd === "reload") post(`stxry:${cmd}`);
      } else if (cmd === "reload") recheck();
      else if (cmd === "back") ctx.shell?.home?.(tab);
    },
    unmount() {
      destroyed = true;
      removeEventListener("message", onMessage);
      dropFocus(); dropFrame();
      clearInterval(pollTimer);
      offChange?.();
      wrap.remove();
    },
  };
}
