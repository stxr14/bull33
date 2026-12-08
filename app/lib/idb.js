const DB = "stxry"; const STORES = ["sounds", "chats"]; let dbp;
function open() {
  dbp ??= new Promise((res, rej) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => STORES.forEach((s) => req.result.objectStoreNames.contains(s) || req.result.createObjectStore(s));
    req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => { const t = db.transaction(store, mode); const r = fn(t.objectStore(store)); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); });
}
export const idb = {
  get: (s, k) => tx(s, "readonly", (o) => o.get(k)),
  set: (s, k, v) => tx(s, "readwrite", (o) => o.put(v, k)),
  del: (s, k) => tx(s, "readwrite", (o) => o.delete(k)),
  all: (s) => tx(s, "readonly", (o) => o.getAll()),
  keys: (s) => tx(s, "readonly", (o) => o.getAllKeys()),
  clear: async () => { for (const s of STORES) await tx(s, "readwrite", (o) => o.clear()); },
  ready: open,
};
