import { el, icon } from "./dom.js";
import { chipState } from "./tabs.js";

const BUTTONS = [
  { label: "Games", icon: "gamepad-2", open: "stxry://games" },
  { label: "Movies", icon: "clapperboard", open: "stxry://movies" },
  { label: "Effects", icon: "audio-lines", open: "stxry://effects" },
  { label: "AI", icon: "sparkles", open: "stxry://ai" },
  { label: "Settings", icon: "settings", action: "settings" },
];

let warned = false;
async function openSettingsModal(ctx) {
  try {
    const mod = await import("./settings-modal.js");
    await mod.openSettings(ctx);
  } catch (err) {
    if (!warned) { warned = true; console.info("stxry: settings modal not available yet", err?.message ?? err); }
  }
}

// Bottom dock: status chip on the left, page buttons on the right.
export function createDock(ctx, shell) {
  const dock = el("div", "dock");
  const chip = el("div", "chip", { "data-state": "idle", role: "status" });
  chip.append(el("i", "chip-dot"), el("span", "chip-text", { text: "Starting…" }));
  const group = el("div", "dock-btns");
  for (const b of BUTTONS) {
    const btn = el("button", "dock-btn", { type: "button", "aria-label": b.label });
    if (b.open) btn.setAttribute("data-open", b.open);
    if (b.action) btn.setAttribute("data-action", b.action);
    btn.append(icon(b.icon, 18), el("span", "dock-label", { text: b.label }), el("i", "dock-dot"));
    btn.addEventListener("click", () => {
      btn.classList.remove("press"); void btn.offsetWidth; btn.classList.add("press"); if (b.open) shell.openOrFocus(b.open); else openSettingsModal(ctx); });
    btn.addEventListener("animationend", () => btn.classList.remove("press"));
    group.append(btn);
  }
  dock.append(chip, group);

  let monitor = null, off = null;
  const refresh = () => {
    const s = chipState(monitor);
    chip.setAttribute("data-state", s.state);
    chip.querySelector(".chip-text").textContent = s.text;
  };
  return {
    el: dock,
    // Idempotent for the same monitor; switching monitors drops the old subscription.
    attach(next) {
      if (!next || next === monitor) return;
      off?.();
      monitor = next;
      off = next.onChange(refresh);
      refresh();
    },
    // Marks the button whose page is showing in the active tab.
    setActive(url) {
      for (const b of group.children) b.classList.toggle("on", !!url && b.getAttribute("data-open") === url);
    },
    destroy() { off?.(); },
  };
}
