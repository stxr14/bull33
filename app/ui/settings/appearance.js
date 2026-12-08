import { saveSettings } from "../../lib/settings.js";
import { row, section, toggle, select } from "./controls.js";

export function renderAppearance(ctx) {
  const s = ctx.settings;
  return section("Appearance",
    row("Theme", select("Theme", [["christmas", "Christmas"], ["night", "Night"], ["orbs", "Orbs"]], s.theme, (v) => saveSettings({ theme: v }))),
    row("Stars", toggle("Stars", s.stars, (v) => saveSettings({ stars: v }))),
    row("Shooting Stars", toggle("Shooting Stars", s.shootingStars, (v) => saveSettings({ shootingStars: v }))),
    row("Boot screen", toggle("Boot screen", s.bootScreen, (v) => saveSettings({ bootScreen: v }))),
  );
}
