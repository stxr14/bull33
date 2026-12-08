import { el } from "../dom.js";
import { saveSettings } from "../../lib/settings.js";
import { runCloak, CLOAK_BLOCKED } from "../../lib/cloak.js";
import { row, section, toggle, textInput, message } from "./controls.js";

export function renderPrivacy(ctx) {
  const s = ctx.settings;
  const msg = message();

  // Switching a cloak on acts immediately. If the popup is blocked nothing happened, so flip the switch back off.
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
      saveSettings({ [key]: true, [other]: false });
    });
    return t;
  };

  const title = textInput("Tab title", s.disguise.title, { maxlength: "80", placeholder: "Tab title" });
  const icon = textInput("Tab icon URL", s.disguise.icon, { maxlength: "2048", placeholder: "Icon URL" });
  const bad = message();
  const saveDisguise = () => {
    try { saveSettings({ disguise: { title: title.value, icon: icon.value } }); bad.clear(); }
    catch { bad.error("Could not save the disguise"); }
  };
  title.addEventListener("input", saveDisguise);
  icon.addEventListener("input", saveDisguise);
  const disguise = el("div", "sm-stack");
  disguise.append(title, icon);

  return section("Privacy",
    row("About:Blank Cloak", cloakToggle("About:Blank Cloak", "aboutBlankCloak", "aboutblank", "blobCloak"), "Reopens stxry in an about:blank tab"),
    row("Blob Cloak", cloakToggle("Blob Cloak", "blobCloak", "blob", "aboutBlankCloak"), "Same idea, using a blob: page"),
    msg.el,
    row("Prevent Close", toggle("Prevent Close", s.preventClose, (v) => saveSettings({ preventClose: v })), "Asks before this tab closes"),
    row("Tab disguise", disguise, "Title and icon shown on the browser tab"),
    bad.el,
    el("p", "sm-note", { text: "Settings and chats are saved in this browser on cdn.jsdelivr.net. Don't save passwords here." }),
  );
}
