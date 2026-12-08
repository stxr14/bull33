import { test, expect } from "vitest";
import { runBoot } from "../../app/lib/boot.js";

test("runs steps in order and reports progress", async () => {
  const updates = [];
  const state = await runBoot([
    { id: "a", label: "A", run: async () => "ok" },
    { id: "b", label: "B", run: async () => { throw new Error("no server"); } },
    { id: "c", label: "C", run: async () => {} },
  ], (s) => updates.push(structuredClone(s)));
  expect(state.steps.map((s) => s.status)).toEqual(["done", "warn", "done"]);
  expect(state.steps[0].note).toBe("ok");
  expect(state.steps[1].note).toBe("no server");
  expect(state.progress).toBe(1);
  expect(updates.some((u) => u.steps[1].status === "running")).toBe(true);
});

import { bootWithSkip } from "../../app/lib/boot.js";

const mkScreen = () => {
  let skip; const skipped = new Promise((r) => (skip = r));
  return { skipped, skip, finished: 0, update() {}, async finish() { this.finished++; } };
};

test("skip before done mounts shell and finishes early; steps keep running", async () => {
  const screen = mkScreen(); let release; const gate = new Promise((r) => (release = r));
  let slowDone = false;
  const ensureShell = async () => "SHELL";
  const p = bootWithSkip({ steps: [{ id: "s", label: "S", run: async () => { await gate; slowDone = true; } }], ensureShell, screen });
  screen.skip();
  const r = await p;
  expect(r.shell).toBe("SHELL"); expect(screen.finished).toBe(1); expect(slowDone).toBe(false);
  release(); await r.done; expect(slowDone).toBe(true);
});

test("no skip finishes after done", async () => {
  const screen = mkScreen(); const order = [];
  const r = await bootWithSkip({ steps: [{ id: "a", label: "A", run: async () => { order.push("step"); } }], ensureShell: async () => { order.push("shell"); return "S"; }, screen });
  expect(r.shell).toBe("S"); expect(screen.finished).toBe(1); expect(order).toEqual(["step", "shell"]);
});

test("failed UI gives error and no finish", async () => {
  const screen = mkScreen(); let err;
  const r = await bootWithSkip({ steps: [], ensureShell: async () => { throw new Error("boom"); }, screen, onError: (e) => (err = e) });
  expect(r.shell).toBeNull(); expect(err.message).toBe("boom"); expect(screen.finished).toBe(0);
});

test("failed UI without boot screen also reports error", async () => {
  let err;
  await bootWithSkip({ steps: [], ensureShell: async () => { throw new Error("x"); }, screen: null, onError: (e) => (err = e) });
  expect(err.message).toBe("x");
});

test("throwing renderer cannot reject runBoot", async () => {
  const s = await runBoot([{ id: "a", label: "A", run: async () => {} }], () => { throw new Error("render"); });
  expect(s.progress).toBe(1);
});
