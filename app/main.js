import { loadSettings, onSettings } from "./lib/settings.js";
import { ServerMonitor } from "./lib/servers.js";
import { idb } from "./lib/idb.js";
import { runBoot } from "./lib/boot.js";
import { mountBootScreen } from "./ui/boot-screen.js";

export async function start(root, base) {
  const ctx = { root, base, settings: loadSettings(), idb, servers: null, learny: false };
  window.stxry = ctx;
  onSettings((s) => { ctx.settings = s; });
  const boot = ctx.settings.bootScreen ? mountBootScreen(root) : null;
  let shell;
  const steps = [
    { id: "settings", label: "Loading settings", run: async () => { const { applyTheme } = await import("./ui/scene.js"); applyTheme(root, ctx.settings); } },
    { id: "storage", label: "Loading cookies & storage", run: async () => { localStorage.setItem("stxry.ping", "1"); localStorage.removeItem("stxry.ping"); await idb.ready(); } },
    { id: "server", label: "Finding server", run: async () => {
        ctx.servers = new ServerMonitor(() => ctx.settings.servers);
        const best = await ctx.servers.start();
        if (!best) {
          const login = ctx.servers.results.some((r) => r.reason === "login");
          throw new Error(login ? "Sign in to your proxy in Settings > Prxy" : "No server reachable, sites will open in new tabs");
        }
        return `${best.name} · ${best.ms} ms`;
      } },
    { id: "proxy", label: "Loading proxy", run: async () => { if (!ctx.servers?.current) throw new Error("Skipped, no server"); return "Ready"; } },
    { id: "learny", label: "Connecting to Learny AI", run: async () => {
        const { learnyAvailable } = await import("./pages/ai.js");
        ctx.learny = await learnyAvailable(); if (!ctx.learny) throw new Error("Learny AI unavailable, AI tab offline");
      } },
    { id: "ui", label: "Loading UI", run: async () => { const { mountShell } = await import("./ui/shell.js"); shell = await mountShell(root, ctx); } },
  ];
  const done = runBoot(steps, (s) => boot?.update(s));
  if (boot) { await Promise.race([done, boot.skipped.then(() => done.then(() => {}))]); await boot.finish(); } else await done;
  return shell;
}
