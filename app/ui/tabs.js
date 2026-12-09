// Pure helpers for the shell (no DOM), unit tested in tests/unit/shell-model.test.js.
export const PAGE_TITLES = { newtab: "New Tab", effects: "Effects", ai: "AI", games: "Games" };

import { GAMES, gameById } from "../lib/games.js";

// stxry://<page> or stxry://<page>/<sub> (e.g. stxry://games/snake).
export function internalRoute(url) {
  const m = /^stxry:\/\/([a-z]+)(?:\/([a-z0-9]+))?$/.exec(String(url));
  return m ? { key: m[1], sub: m[2] ?? null } : null;
}

// Pure URL -> route. stxry://games/<id> is the games page in game mode; unknown ids fall back to the hub.
export function resolveRoute(url) {
  const r = internalRoute(url);
  if (!r) return { page: null, mode: "web" };
  if (r.key === "games") {
    const game = r.sub ? gameById(r.sub) : null;
    return game ? { page: "games", mode: "game", game: game.id } : { page: "games", mode: "hub" };
  }
  return { page: r.key, mode: "page" };
}

export function internalKey(url) { return internalRoute(url)?.key ?? null; }

export function titleFor(url) {
  const r = internalRoute(url);
  if (r) {
    if (r.key === "games" && r.sub) return GAMES.find((g) => g.id === r.sub)?.name ?? PAGE_TITLES.games;
    return PAGE_TITLES[r.key] ?? "stxry";
  }
  try { return new URL(url).hostname || String(url); } catch { return String(url); }
}

export function nextActiveAfterClose(ids, closedId, activeId) {
  const i = ids.indexOf(closedId);
  if (i < 0) return activeId;
  if (closedId !== activeId) return activeId;
  const rest = ids.filter((id) => id !== closedId);
  if (!rest.length) return null;
  return rest[Math.min(i, rest.length - 1)];
}

export function cycle(ids, activeId, dir = 1) {
  if (!ids.length) return null;
  const i = ids.indexOf(activeId);
  return ids[(i + dir + ids.length) % ids.length];
}

// Status chip content derived from a ServerMonitor (may be null while booting).
export function chipState(servers) {
  if (!servers) return { state: "idle", text: "Starting…" };
  const cur = servers.current;
  if (cur) return { state: "ok", text: `${cur.name ?? "Server"} · ${Math.round(cur.ms)} ms` };
  const results = servers.results ?? [];
  if (!results.length) return { state: "idle", text: "Checking…" };
  if (results.some((r) => r.reason === "login")) return { state: "warn", text: "Sign in needed" };
  return { state: "bad", text: "Offline" };
}

const originOf = (base) => { try { return new URL(base).origin; } catch { return null; } };
export const isHttpUrl = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };

// What a web page view does when the ServerMonitor reports a round: "render" (build the frame), "refresh" (redraw the fallback) or "none".
// A fallback caused by a ready-timeout must not re-render on every re-probe, only when a different server took over.
export function serverChangeAction(mode, frameBase, { current, changed } = {}) {
  if (mode === "fallback") return current && changed === true ? "render" : "refresh";
  if (mode === "frame" && current && originOf(current.base) !== originOf(frameBase)) return "render";
  return "none";
}
