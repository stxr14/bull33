import "fake-indexeddb/auto";
import { test, expect } from "vitest";
import { idb } from "../../app/lib/idb.js";

test("set/get/all/del round-trip in both stores", async () => {
  for (const store of ["sounds", "chats"]) {
    await idb.set(store, "k1", { a: 1 });
    await idb.set(store, "k2", "two");
    expect(await idb.get(store, "k1")).toEqual({ a: 1 });
    expect((await idb.all(store)).length).toBe(2);
    expect((await idb.keys(store)).sort()).toEqual(["k1", "k2"]);
    await idb.del(store, "k1");
    expect(await idb.get(store, "k1")).toBeUndefined();
  }
  await idb.clear();
  expect(await idb.all("sounds")).toEqual([]);
});

test("a failing request rejects instead of hanging", async () => {
  await expect(idb.set("sounds", "bad", () => {})).rejects.toBeTruthy();
  await idb.set("sounds", "ok", 1);
  expect(await idb.get("sounds", "ok")).toBe(1);
});
