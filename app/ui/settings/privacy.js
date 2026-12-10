import { el } from "../dom.js";
import { saveSettings } from "../../lib/settings.js";
import { runCloak, CLOAK_BLOCKED } from "../../lib/cloak.js";
import { row, section, toggle, textInput, message, SAVE_FAILED } from "./controls.js";

export function renderPrivacy(ctx) {
  const s = ctx.settings;
  const msg = message();

  // Switching a cloak on acts immediately. If the popup is blocked nothing happened, so flip the switch back off.
  const toggles = {};
  const cloakToggle = (label, key, kind, other) => {
    const t = toggle(label, s[key], (on) => {
      msg.clear();
      if (!on) { saveSettings({ [key]: false }); return; }
      let opened = false;
      try { opened = runCloak(kind); } catch { opened = false; }
      if (!opened) {
        t.setAttribute("aria-checked", "false");
        msg.error(CLOAK_BLOCKED);
        return;
      }
      toggles[other]?.setAttribute("aria-checked", "false");
      saveSettings({ [key]: true, [other]: false });
    }, () => msg.error(SAVE_FAILED));
    toggles[key] = t;
    return t;
  };
  const blank = cloakToggle("About:Blank Cloak", "aboutBlankCloak", "aboutblank", "blobCloak");
  const blob = cloakToggle("Blob Cloak", "blobCloak", "blob", "aboutBlankCloak");

  const title = textInput("Tab title", s.disguise.title, { maxlength: "80", placeholder: "Tab title" });
  const icon = textInput("Tab icon URL", s.disguise.icon, { maxlength: "2048", placeholder: "Icon URL" });
  const bad = message();
  const saveDisguise = () => {
    try { saveSettings({ disguise: { title: title.value, icon: icon.value } }); bad.clear(); }
    catch { bad.error("Couldn't save the disguise"); }
  };
  title.addEventListener("input", saveDisguise);
  icon.addEventListener("input", saveDisguise);
  const disguise = el("div", "sm-stack");
  disguise.append(title, icon);

  return section("Privacy",
    row("About:Blank Cloak", blank, "Reopens stxry in an about:blank tab"),
    row("Blob Cloak", blob, "Same idea, using a blob: page"),
    msg.el,
    el("p", "sm-note", { text: "If your browser blocks pop-ups when stxry starts, the cloak can't run automatically." }),
    row("Prevent Close", toggle("Prevent Close", s.preventClose, (v) => { msg.clear(); saveSettings({ preventClose: v }); }, () => msg.error(SAVE_FAILED)), "Asks before this tab closes"),
    row("Ask before downloads/pop-ups", toggle("Ask before downloads/pop-ups", s.askPrompts, (v) => { msg.clear(); saveSettings({ askPrompts: v }); }, () => msg.error(SAVE_FAILED)), "When off, pop-ups are blocked and downloads allowed"),
    row("Allow NSFW", toggle("Allow NSFW", s.allowNsfw === true, (v) => { msg.clear(); saveSettings({ allowNsfw: v }); }, () => msg.error(SAVE_FAILED)), "Shows inappropriate soundboard names normally instead of red and blurred"),
    row("Clear history on close", toggle("Clear history on close", s.clearHistoryOnClose, (v) => { msg.clear(); saveSettings({ clearHistoryOnClose: v }); }, () => msg.error(SAVE_FAILED)), "Forgets open tabs and history when stxry closes"),
    row("Tab disguise", disguise, "Title and icon shown on the browser tab"),
    bad.el,
    el("p", "sm-note", { text: "Settings and chats are saved in this browser on cdn.jsdelivr.net. Don't save passwords here." }),
  );
}
