// Tab cloaks: reopen stxry inside an about:blank or blob: page, then send this tab somewhere ordinary.
const escapeAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export const CLOAK_BLOCKED = "Allow pop-ups to use the cloak";

export function blobHtml(href) {
  return `<iframe src="${escapeAttr(href)}" style="border:0;position:fixed;inset:0;width:100%;height:100%"></iframe>`;
}

// Returns true when the cloak window opened (and this tab was redirected), false when the popup was blocked.
export function runCloak(kind, win = window) {
  const href = win.location.href;
  if (kind === "blob") {
    const url = URL.createObjectURL(new Blob([blobHtml(href)], { type: "text/html" }));
    const w = win.open(url);
    if (!w) { URL.revokeObjectURL(url); return false; }
  } else {
    const w = win.open("about:blank");
    if (!w) return false;
    w.document.body.style.margin = 0;
    const f = w.document.createElement("iframe");
    f.src = href;
    f.style.cssText = "border:0;width:100vw;height:100vh";
    w.document.body.append(f);
  }
  win.location.replace("https://www.google.com");
  return true;
}

// Applies the saved cloak on boot. Never inside a frame (the cloaked copy itself), so it cannot loop.
export function applyCloakOnBoot(settings, win = window) {
  if (win.top !== win) return false;
  if (settings.aboutBlankCloak) return runCloak("aboutblank", win);
  if (settings.blobCloak) return runCloak("blob", win);
  return false;
}
