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
