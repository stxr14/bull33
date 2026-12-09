import { el } from "../dom.js";
import { saveSettings, exportSettings, importSettings, resetSettings } from "../../lib/settings.js";
import { checkShortcut, MAX_SHORTCUTS } from "../../lib/settings-ui.js";
import { row, section, select, segmented, toggle, textInput, button, message, SAVE_FAILED } from "./controls.js";

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = el("a", "hidden", { href: url, download: name });
  a.click(); // a detached anchor downloads fine; document.body does not exist in the SVG document
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderAdvanced(ctx, api, notice) {
  const msg = message();
  if (notice) msg.ok(notice);
  const scMsg = message();
  const s = ctx.settings;

  // Shortcuts: each row saves on edit when valid; invalid edits show the error and are not stored.
  const list = el("div", "sm-shortcuts");
  const saveList = (next) => {
    try { saveSettings({ shortcuts: next }); return true; } catch { scMsg.error("Couldn't save shortcuts"); return false; }
  };
  const drawList = () => {
    const items = ctx.settings.shortcuts;
    list.replaceChildren(...items.map((sc, i) => {
      const r = el("div", "sm-shortcut");
      const name = textInput(`Shortcut ${i + 1} name`, sc.name, { maxlength: "40", placeholder: "Name" });
      const url = textInput(`Shortcut ${i + 1} URL`, sc.url, { placeholder: "https://…" });
      const commit = () => {
        const res = checkShortcut({ name: name.value, url: url.value }, sc.icon);
        if (res.error) { scMsg.error(res.error); return; }
        scMsg.clear();
        saveList(ctx.settings.shortcuts.map((x, j) => (j === i ? res.value : x)));
      };
      name.addEventListener("change", commit);
      url.addEventListener("change", commit);
      const rm = button("Remove", () => { if (saveList(ctx.settings.shortcuts.filter((_, j) => j !== i))) { scMsg.clear(); drawList(); } }, "sm-small sm-danger");
      rm.setAttribute("aria-label", `Remove ${sc.name}`);
      r.append(name, url, rm);
      return r;
    }));
  };
  drawList();

  const newName = textInput("New shortcut name", "", { maxlength: "40", placeholder: "Name" });
  const newUrl = textInput("New shortcut URL", "", { placeholder: "https://…" });
  const addShortcut = () => {
    if (ctx.settings.shortcuts.length >= MAX_SHORTCUTS) { scMsg.error(`Up to ${MAX_SHORTCUTS} shortcuts`); return; }
    const res = checkShortcut({ name: newName.value, url: newUrl.value });
    if (res.error) { scMsg.error(res.error); return; }
    if (saveList([...ctx.settings.shortcuts, res.value])) { scMsg.clear(); newName.value = ""; newUrl.value = ""; drawList(); }
  };
  const addRow = el("div", "sm-shortcut");
  addRow.append(newName, newUrl, button("Add", addShortcut, "btn-primary sm-small"));

  const file = el("input", "hidden", { type: "file", accept: "application/json,.json", "aria-label": "Import settings file" });
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    if (!f) return;
    if (f.size > 256 * 1024) { msg.error("File too large"); file.value = ""; return; }
    try {
      importSettings(await f.text());
      ctx.servers?.check?.();
      api.refresh("Settings imported");
    } catch (err) { msg.error(err?.message ?? "Invalid settings"); }
    file.value = "";
  });

  const actions = el("div", "sm-actions");
  actions.append(
    button("Export", () => { download("stxry-settings.json", exportSettings()); msg.ok("Exported stxry-settings.json"); }),
    button("Import", () => file.click()),
    button("Reset settings", () => { resetSettings(); ctx.servers?.check?.(); api.refresh("Settings reset"); }),
    button("Clear all data", async () => {
      const yes = await api.confirm({ title: "Clear all data?", body: "This erases your settings, chats and saved data in this browser, then reloads. It can't be undone.", ok: "Clear everything" });
      if (!yes) return;
      localStorage.clear();
      try { await ctx.idb.clear(); } catch { /* reload anyway */ }
      location.reload();
    }, "sm-danger"),
    file,
  );

  return section("Advanced",
    row("Search engine", select("Search engine", [["google", "Google"], ["duckduckgo", "DuckDuckGo"], ["bing", "Bing"], ["brave", "Brave"], ["yahoo", "Yahoo"], ["startpage", "Startpage"], ["ecosia", "Ecosia"], ["ask", "Ask"]], s.engine, (v) => { msg.clear(); saveSettings({ engine: v }); }, () => msg.error(SAVE_FAILED))),
    row("Open shortcuts in", segmented("Open shortcuts in", [["current", "Current tab"], ["new", "New tab"]], s.shortcutTarget, (v) => { msg.clear(); saveSettings({ shortcutTarget: v }); }, () => msg.error(SAVE_FAILED))),
    row("Restore tabs on start", toggle("Restore tabs on start", s.restoreTabs, (v) => { msg.clear(); saveSettings(v ? { restoreTabs: true } : { restoreTabs: false, savedTabs: [] }); }, () => msg.error(SAVE_FAILED)), "Reopens the tabs you had open"),
    el("h4", "sm-sub", { text: "Shortcuts" }), list, addRow, scMsg.el,
    el("h4", "sm-sub", { text: "Data" }), actions, msg.el,
  );
}
