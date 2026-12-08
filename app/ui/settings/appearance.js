import { saveSettings } from "../../lib/settings.js";
import { row, section, toggle, select, message, SAVE_FAILED } from "./controls.js";

export function renderAppearance(ctx) {
  const s = ctx.settings;
  const msg = message();
  const fail = () => msg.error(SAVE_FAILED);
  const tog = (label, key) => toggle(label, s[key], (v) => { msg.clear(); saveSettings({ [key]: v }); }, fail);
  return section("Appearance",
    row("Theme", select("Theme", [["christmas", "Christmas"], ["night", "Night"], ["orbs", "Orbs"]], s.theme, (v) => { msg.clear(); saveSettings({ theme: v }); }, fail)),
    row("Stars", tog("Stars", "stars")),
    row("Shooting Stars", tog("Shooting Stars", "shootingStars")),
    row("Boot screen", tog("Boot screen", "bootScreen")),
    msg.el,
  );
}
