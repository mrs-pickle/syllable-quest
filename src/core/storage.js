import { REV_KEY } from './one-window.js';

const DB_NAME = 'syllable-quest';
const DB_VERSION = 1;
const KV = 'kv';
const BLOBS = 'blobs';



function makeStore(persistent, kv, blobs) {
  const held = new Map();
  const landed = new Map();
  let turns = 0;
  const write = (entries, { lasting = false } = {}) => {
    const turn = turns += 1;
    const taken = [...held].filter(([k]) => !entries.some(([key]) => key === k)).map(([k, h]) => [k, h.value]);
    const all = [...taken, ...entries];
    return kv.putMany(all).then(() => {
      for (const [k] of all) {
        landed.set(k, Math.max(turn, landed.get(k) ?? 0));
        if ((held.get(k)?.turn ?? turn) <= turn) held.delete(k);
      }
    }, (err) => {
      if (lasting) {
        const mine = entries.filter(([k]) => k !== REV_KEY && Math.max(landed.get(k) ?? 0, held.get(k)?.turn ?? 0) < turn);
        try { for (const [k, value] of structuredClone(mine)) held.set(k, { turn, value }); } catch { }
      }
      throw err;
    });
  };
  return {
    persistent,
    get: async (k) => (held.has(k) ? structuredClone(held.get(k)?.value) : kv.get(k)),
    set: (k, v) => write([[k, v]]),
    setMany: write,
    del: (k) => write([[k, undefined]]),
    keys: async () => {
      const keys = new Set(await kv.keys());
      for (const [k, h] of held) { if (h.value === undefined) keys.delete(k); else keys.add(k); }
      return [...keys].sort();
    },
    unsaved: () => held.size,
    dropUnsaved: () => { held.clear(); },
    getBlob: (id) => blobs.get(id),
    putBlob: async (id, blob) => {
      if (!(blob instanceof Blob)) throw new TypeError('putBlob needs a Blob');
      await blobs.put(id, blob);
    },
    delBlob: (id) => blobs.del(id),
    blobIds: () => blobs.keys(),
  };
}

function memoryTable(copy) {
  const map = new Map();
  return {
    get: async (k) => (map.has(k) ? copy(map.get(k)) : undefined),
    put: async (k, v) => { map.set(k, copy(v)); },
    putMany: async (entries) => {
      const copies = entries.map(([k, v]) => [k, v === undefined ? undefined : copy(v)]);
      for (const [k, v] of copies) { if (v === undefined) map.delete(k); else map.set(k, v); }
    },
    del: async (k) => { map.delete(k); },
    keys: async () => [...map.keys()].sort(),
  };
}


function connect(first) {
  let opening = null;
  const use = (db) => {
    connection.db = db;
    db.onclose = () => { if (connection.db === db) connection.db = null; };
  };
  const connection = {
    db: null,
    reopen() {
      opening ??= openDatabase({ existing: true }).then((db) => { if (db) use(db); return db !== null; }).finally(() => { opening = null; });
      return opening;
    },
  };
  use(first);
  return connection;
}

const lostConnection = (err) => ['InvalidStateError', 'UnknownError', 'AbortError'].includes(err?.name)
  || /connection|transaction aborted/i.test(String(err?.message));

function idbTable(connection, storeName) {
  const database = () => {
    if (!connection.db) throw new DOMException('The database connection is closed.', 'InvalidStateError');
    return connection.db;
  };
  const steady = (attempt) => {
    const used = connection.db;
    return attempt().catch(async (err) => {
      if (!lostConnection(err)) throw err;
      if ((connection.db === null || connection.db === used) && !(await connection.reopen())) throw err;
      return attempt();
    });
  };
  const run = (mode, start) => steady(() => new Promise((resolve, reject) => {
    try {
      const tx = database().transaction(storeName, mode);
      const request = start(tx.objectStore(storeName));
      let result;
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error ?? request.error);
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    } catch (err) {
      reject(err);
    }
  }));
  const putMany = (entries) => steady(() => new Promise((resolve, reject) => {
    let tx;
    try {
      tx = database().transaction(storeName, 'readwrite');
    } catch (err) {
      reject(err);
      return;
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    try {
      const objects = tx.objectStore(storeName);
      for (const [k, v] of entries) {
        if (v === undefined) objects.delete(k);
        else objects.put(v, k);
      }
    } catch (err) {
      try { tx.abort?.(); } catch { }
      reject(err);
      return;
    }
    try { tx.commit?.(); } catch { }
  }));
  return {
    get: (k) => run('readonly', (s) => s.get(k)),
    put: (k, v) => run('readwrite', (s) => s.put(v, k)).then(() => undefined),
    putMany,
    del: (k) => run('readwrite', (s) => s.delete(k)).then(() => undefined),
    keys: () => run('readonly', (s) => s.getAllKeys()).then((ks) => ks.map(String)),
  };
}

function openDatabase({ existing = false } = {}) {
  return new Promise((resolve) => {
    try {
      const factory = globalThis.indexedDB;
      if (!factory) { resolve(null); return; }
      const request = factory.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        if (existing) { request.transaction?.abort(); return; }
        const db = request.result;
        for (const name of [KV, BLOBS]) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function requestPersistence() {
  try {
    globalThis.navigator?.storage?.persist?.()?.catch?.(() => {});
  } catch { }
}

export async function openStore({ backend = 'indexeddb' } = {}) {
  if (backend !== 'memory') {
    const db = await openDatabase();
    if (db) {
      requestPersistence();
      const connection = connect(db);
      return makeStore(true, idbTable(connection, KV), idbTable(connection, BLOBS));
    }
  }
  return makeStore(false, memoryTable(structuredClone), memoryTable((blob) => blob));
}
