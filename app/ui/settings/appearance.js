import { saveSettings } from "../../lib/settings.js";
import { row, section, toggle, select, segmented, swatches, message, SAVE_FAILED } from "./controls.js";

const THEME_OPTIONS = [["auto", "Auto (seasonal)"], ["christmas", "Christmas"], ["night", "Night"], ["orbs", "Orbs"], ["aurora", "Aurora"], ["ocean", "Ocean"], ["galaxy", "Galaxy"], ["snowfall", "Snowfall"], ["minimal", "Minimal"]];
const ACCENTS = [["sky", "Sky", "#7cc4ff"], ["ice", "Ice", "#cdeaff"], ["cobalt", "Cobalt", "#3f72f0"], ["teal", "Teal", "#2fc9b8"], ["violet", "Violet", "#9b86ff"]];

export function renderAppearance(ctx) {
  const s = ctx.settings;
  const msg = message();
  const fail = () => msg.error(SAVE_FAILED);
  const set = (key) => (v) => { msg.clear(); saveSettings({ [key]: v }); };
  const pickTheme = (v) => { msg.clear(); saveSettings(v === "auto" ? { themeAuto: true } : { theme: v, themeAuto: false }); };
  const tog = (label, key) => toggle(label, s[key], set(key), fail);
  return section("Appearance",
    row("Theme", select("Theme", THEME_OPTIONS, s.themeAuto ? "auto" : s.theme, pickTheme, fail), "Auto: Christmas through Dec 25, Night after"),
    row("Accent colour", swatches("Accent colour", ACCENTS, s.accent, set("accent"), fail)),
    row("Animations", segmented("Animations", [["full", "Full"], ["reduced", "Reduced"], ["off", "Off"]], s.animations, set("animations"), fail), "Off also freezes the background"),
    row("UI scale", segmented("UI scale", [[90, "90%"], [100, "100%"], [110, "110%"]], s.uiScale, set("uiScale"), fail)),
    row("Tile size", segmented("Tile size", [["small", "Small"], ["medium", "Medium"], ["large", "Large"]], s.tileSize, set("tileSize"), fail)),
    row("Show tile labels", tog("Show tile labels", "tileLabels")),
    row("Show clock on New Tab", tog("Show clock on New Tab", "showClock")),
    row("24-hour clock", tog("24-hour clock", "clock24")),
    row("Stars", tog("Stars", "stars")),
    row("Shooting Stars", tog("Shooting Stars", "shootingStars")),
    row("Boot screen", tog("Boot screen", "bootScreen")),
    msg.el,
  );
}
