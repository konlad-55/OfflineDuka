// db.js - small IndexedDB wrapper written by hand (no libraries).
// Stores: 'kv' (key/value), 'products', 'orders'.
// Every record has: id, updated_at, sync_status ('pending' | 'synced'),
// and pending_action ('create' | 'update' | 'delete') while unsynced.

const DB_NAME = 'stockwise';
const DB_VERSION = 1;

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('products')) {
        const s = db.createObjectStore('products', { keyPath: 'id' });
        s.createIndex('updated_at', 'updated_at');
      }
      if (!db.objectStoreNames.contains('orders')) {
        const s = db.createObjectStore('orders', { keyPath: 'id' });
        s.createIndex('updated_at', 'updated_at');
        s.createIndex('status', 'status');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

// Run one operation inside a transaction and wait for it to finish.
async function tx(store, mode, fn) {
  const db = await open();
  const t = db.transaction(store, mode);
  const result = await fn(t.objectStore(store));
  await new Promise((resolve, reject) => {
    t.oncomplete = resolve;
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
  return result;
}

export const db = {
  // kv store uses out-of-line keys: get('kv','token')
  get(store, key) {
    return tx(store, 'readonly', (s) => req(s.get(key)));
  },
  put(store, value, key) {
    return tx(store, 'readwrite', (s) => req(s.put(value, key)));
  },
  del(store, key) {
    return tx(store, 'readwrite', (s) => req(s.delete(key)));
  },
  all(store) {
    return tx(store, 'readonly', (s) => req(s.getAll()));
  },
  clear(store) {
    return tx(store, 'readwrite', (s) => req(s.clear()));
  },
};

// Convenience helpers for the 'kv' store.
export const kv = {
  get: (key) => db.get('kv', key),
  set: (key, value) => db.put('kv', value, key),
};
