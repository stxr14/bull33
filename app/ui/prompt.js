import { el, icon } from "./dom.js";

// Styled stxry confirm card (shield icon). One prompt shows at a time; others wait in a queue.
// All text goes in with textContent. Resolves true for Allow, false for Block/Escape.
let queue = Promise.resolve();

export function securityPrompt(root, { title, body, allow = "Allow", block = "Block", iconName = "shield" }) {
  const run = () => new Promise((resolve) => {
    const overlay = el("div", "sp-overlay");
    const card = el("div", "sp", { role: "alertdialog", "aria-modal": "true", "aria-label": title });
    const badge = el("div", "sp-badge"); badge.append(icon(iconName, 22));
    const text = el("div", "sp-text");
    text.append(el("strong", "sp-title", { text: title }));
    if (body) text.append(el("span", "sp-body", { text: body }));
    const btns = el("div", "sp-btns");
    const no = el("button", "btn", { type: "button", text: block });
    const yes = el("button", "btn btn-primary", { type: "button", text: allow });
    btns.append(no, yes);
    card.append(badge, text, btns);
    overlay.append(card);
    const opener = document.activeElement;
    const done = (v) => { document.removeEventListener("keydown", onKey, true); overlay.remove(); opener?.focus?.(); resolve(v); };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === "Tab") { e.preventDefault(); (document.activeElement === no ? yes : no).focus(); }
    };
    no.addEventListener("click", () => done(false));
    yes.addEventListener("click", () => done(true));
    document.addEventListener("keydown", onKey, true);
    root.append(overlay);
    no.focus(); // safest choice has focus
  });
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  return p;
}
