// Thin promise wrapper around IndexedDB. All user data lives here, on the
// device; nothing is uploaded.

const DB_NAME = 'world-traveler';
const DB_VERSION = 1;

export const STORES = ['trips', 'pins'];

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function openDatabase() {
  const open = indexedDB.open(DB_NAME, DB_VERSION);
  open.onupgradeneeded = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains('trips')) {
      db.createObjectStore('trips', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('pins')) {
      db.createObjectStore('pins', { keyPath: 'id' }).createIndex('tripId', 'tripId');
    }
  };
  const db = await request(open);

  return {
    getAll: (store) => request(db.transaction(store).objectStore(store).getAll()),

    // Applies several changes, possibly to several stores, in one
    // transaction: { store, value } writes a record, { store, delete: id }
    // removes one.
    apply(changes) {
      const stores = [...new Set(changes.map((c) => c.store))];
      const tx = db.transaction(stores, 'readwrite');
      for (const c of changes) {
        if ('delete' in c) tx.objectStore(c.store).delete(c.delete);
        else tx.objectStore(c.store).put(c.value);
      }
      return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    },
  };
}

// Same interface, kept in memory only. Used for the `?demo` test data, so
// screenshots never touch real data.
export function memoryDatabase(initial = {}) {
  const data = Object.fromEntries(STORES.map((s) => [s, new Map()]));
  for (const store of STORES) {
    for (const value of initial[store] ?? []) data[store].set(value.id, value);
  }
  return {
    getAll: async (store) => [...data[store].values()].map((v) => structuredClone(v)),
    async apply(changes) {
      for (const c of changes) {
        if ('delete' in c) data[c.store].delete(c.delete);
        else data[c.store].set(c.value.id, structuredClone(c.value));
      }
    },
  };
}
