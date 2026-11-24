// Copia local (IndexedDB): lo que guardas se queda en ESTE dispositivo, nunca en el servidor.
const DB = 'airme';
const STORE = 'vault';

let dbp;
function open() {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
}

/** entry: { id, kind, text?, blob?, name?, mime?, savedAt } */
export const vault = {
  put: (entry) => tx('readwrite', (s) => s.put({ ...entry, savedAt: Date.now() })).catch(() => null),
  remove: (id) => tx('readwrite', (s) => s.delete(id)).catch(() => null),
  async all() {
    try {
      const rows = await tx('readonly', (s) => s.getAll());
      return rows.sort((a, b) => b.savedAt - a.savedAt);
    } catch { return []; }
  },
  clear: () => tx('readwrite', (s) => s.clear()).catch(() => null),
};
