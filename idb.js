// IndexedDB backend for ProgressStore / CatalogStore. Browser only.
//
// transact(mode, fn): `fn` receives {get, put, delete, keys}. All of them return promises that resolve from IndexedDB
// requests. Inside `fn` only await those promises: any other asynchronous wait lets the transaction auto-commit.
// A read-write transaction is atomic: if `fn` throws, or the browser aborts it, nothing is written.
import { StoreError } from './store.js';

export const PROGRESS_DB = { name: 'learningapp.progress.v1', version: 1, stores: ['state', 'snapshots', 'quarantine', 'meta'] };
// Existing database of imported content packs; kept as is so already imported libraries stay readable.
export const LIBRARY_DB = { name: 'learningapp.library.v1', version: 1, stores: ['packs'] };

const request = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

export function createIdbBackend({ name, version, stores }) {
  const available = typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
  let opening = null;

  function open() {
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      let req;
      try { req = globalThis.indexedDB.open(name, version); } catch (e) { reject(e); return; }
      req.onupgradeneeded = () => { const db = req.result; for (const s of stores) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { db.close(); opening = null; };   // let another tab upgrade; reopen lazily
        db.onclose = () => { opening = null; };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new StoreError('UNAVAILABLE', 'Închide celelalte ferestre ale aplicației și reîncearcă.'));
    }).catch(e => { opening = null; throw e; });
    return opening;
  }

  async function transact(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      let tx;
      try { tx = mode === 'rw' ? db.transaction(stores, 'readwrite', { durability: 'strict' }) : db.transaction(stores, 'readonly'); }
      catch (e) { opening = null; reject(e); return; }
      let result, failure = null, settled = false;
      const done = (fnc, v) => { if (!settled) { settled = true; fnc(v); } };
      const t = {
        get: (s, k) => request(tx.objectStore(s).get(k)),
        put: (s, k, v) => request(tx.objectStore(s).put(v, k)),
        delete: (s, k) => request(tx.objectStore(s).delete(k)),
        keys: s => request(tx.objectStore(s).getAllKeys()).then(ks => ks.map(String).sort()),
      };
      tx.oncomplete = () => done(resolve, result);
      tx.onabort = () => done(reject, failure || tx.error || new DOMException('Tranzacție anulată', 'AbortError'));
      tx.onerror = () => { failure = failure || tx.error; };
      Promise.resolve().then(() => fn(t)).then(
        r => { result = r; },
        e => { failure = e; try { tx.abort(); } catch { /* already finished */ } done(reject, e); });
    });
  }

  return { available, transact, close: async () => { if (opening) { try { (await opening).close(); } catch { /* ignore */ } opening = null; } } };
}

// localStorage adapter used only for the legacy progress copy and the small "marker" key. Every call is guarded.
export function createLegacyAdapter(storage = globalThis.localStorage) {
  return {
    get: k => { try { return storage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { storage.setItem(k, v); } catch { /* best effort */ } },
  };
}
