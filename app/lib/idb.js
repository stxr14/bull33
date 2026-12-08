const DB = "stxry"; const STORES = ["sounds", "chats"]; let dbp;
function open() {
  dbp ??= new Promise((res, rej) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => STORES.forEach((s) => req.result.objectStoreNames.contains(s) || req.result.createObjectStore(s));
    req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); dbp = undefined; }; res(req.result); };
    req.onerror = () => { dbp = undefined; rej(req.error); };
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error ?? new Error("Transaction aborted"));
    let r;
    try { r = fn(t.objectStore(store)); } catch (e) { try { t.abort(); } catch {} rej(e); }
  });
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
