import { el, icon } from "./dom.js";
import { christmasCountdown } from "../lib/seasonal.js";
import { renderAppearance } from "./settings/appearance.js";
import { renderPrivacy } from "./settings/privacy.js";
import { renderPrxy } from "./settings/prxy.js";
import { renderAdvanced } from "./settings/advanced.js";

const SECTIONS = [
  ["appearance", "Appearance", renderAppearance],
  ["privacy", "Privacy", renderPrivacy],
  ["prxy", "Prxy", renderPrxy],
  ["advanced", "Advanced", renderAdvanced],
];
const FOCUSABLE = "button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])";

let current = null; // only one settings modal at a time

export function openSettings(ctx, section = "appearance") {
  if (current) { current.show(section); return current; }
  const opener = document.activeElement;
  const overlay = el("div", "sm-overlay");
  const card = el("div", "sm", { role: "dialog", "aria-modal": "true", "aria-label": "Settings" });
  const head = el("header", "sm-head");
  const brand = el("div", "sm-brand");
  brand.append(el("span", "sm-logo", { text: "stxry" }), el("span", "sm-title", { text: "SETTINGS" }));
  const closeBtn = el("button", "sm-close", { type: "button", "aria-label": "Close settings" });
  closeBtn.append(icon("x", 18));
  head.append(brand, closeBtn);

  const nav = el("nav", "sm-nav", { "aria-label": "Settings sections" });
  const pane = el("div", "sm-pane");
  const body = el("div", "sm-body");
  body.append(nav, pane);
  const xmas = el("div", "sm-xmas", { role: "timer", "aria-label": "Christmas countdown" });
  const xmasIcon = el("span", "sm-xmas-icon");
  xmasIcon.append(icon("gift", 15));
  const xmasText = el("span", "sm-xmas-text");
  xmas.append(xmasIcon, xmasText);
  const p2 = (n) => String(n).padStart(2, "0");
  function tickXmas() {
    const c = christmasCountdown(new Date());
    xmas.classList.toggle("sm-xmas-on", c.isChristmas);
    if (c.isChristmas) xmasText.textContent = "Merry Christmas!";
    else xmasText.textContent = `Christmas in ${c.days}d ${p2(c.hours)}h ${p2(c.minutes)}m ${p2(c.seconds)}s`;
  }
  tickXmas();
  const xmasTimer = setInterval(tickXmas, 1000);
  card.append(head, xmas, body);
  overlay.append(card);

  let active = null, part = null, confirmEl = null;
  const navBtns = new Map();
  for (const [id, label] of SECTIONS) {
    const b = el("button", "sm-nav-item", { type: "button", text: label, "data-section": id });
    b.addEventListener("click", () => show(id));
    navBtns.set(id, b); nav.append(b);
  }

  const api = { refresh: (notice) => show(active, notice), confirm };

  function show(id, notice) {
    const def = SECTIONS.find((s) => s[0] === id) ?? SECTIONS[0];
    part?.destroy?.();
    active = def[0];
    for (const [k, b] of navBtns) { b.classList.toggle("active", k === active); if (k === active) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
    const out = def[2](ctx, api, notice);
    part = out.el ? out : { el: out };
    pane.replaceChildren(part.el);
    pane.scrollTop = 0;
    pane.classList.remove("sm-fade"); void pane.offsetWidth; pane.classList.add("sm-fade");
  }

  // In-modal confirm dialog (window.confirm is unavailable to us and not themeable).
  function confirm({ title, body: text, ok }) {
    return new Promise((resolve) => {
      const box = el("div", "sm-confirm-wrap");
      const dlg = el("div", "sm-confirm", { role: "alertdialog", "aria-modal": "true", "aria-label": title });
      const done = (v) => { box.remove(); confirmEl = null; resolve(v); (opener2 ?? closeBtn).focus?.(); };
      const opener2 = document.activeElement;
      const cancel = el("button", "btn", { type: "button", text: "Cancel" });
      const yes = el("button", "btn btn-primary sm-danger-solid", { type: "button", text: ok });
      cancel.addEventListener("click", () => done(false));
      yes.addEventListener("click", () => done(true));
      dlg.append(el("strong", "", { text: title }), el("p", "", { text }), el("div", "sm-confirm-btns"));
      dlg.lastChild.append(cancel, yes);
      box.append(dlg);
      box.cancel = () => done(false);
      confirmEl = box;
      card.append(box);
      cancel.focus();
    });
  }

  function close() {
    document.removeEventListener("keydown", onKey, true);
    clearInterval(xmasTimer);
    part?.destroy?.();
    // Fade out, but drop the modal's classes now so selectors and focus only ever see a live modal.
    overlay.setAttribute("class", "sm-overlay-gone");
    card.setAttribute("class", "sm-gone");
    overlay.setAttribute("aria-hidden", "true");
    overlay.setAttribute("inert", "");
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) overlay.remove();
    else setTimeout(() => overlay.remove(), 200);
    current = null;
    if (opener?.isConnected) opener.focus?.();
  }

  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (confirmEl) confirmEl.cancel(); else close(); return; }
    if (e.key !== "Tab") return;
    const scope = confirmEl ?? card;
    const items = [...scope.querySelectorAll(FOCUSABLE)].filter((n) => !n.closest(".hidden"));
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    const a = document.activeElement;
    if (!scope.contains(a)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }

  closeBtn.addEventListener("click", close);
  overlay.addEventListener("pointerdown", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", onKey, true);

  show(section);
  ctx.root.append(overlay);
  current = { show, close, el: overlay };
  navBtns.get(active).focus();
  return current;
}
