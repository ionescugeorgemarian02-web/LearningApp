import {mergeCatalogs} from './catalog-import.js';
import {blankState, validateCatalog, validateState} from './core.js';
import {blankLearning, validateLearning} from './engine.js';
import {makeBackup, validateBackup} from './backup.js';

const LEGACY_KEY = 'learningapp.state.v1';
export const MAX_BACKUP_SIZE = 50 * 1024 * 1024;

function getLegacy() {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    return {state: raw ? validateState(JSON.parse(raw)) : blankState(), warning: ''};
  } catch {
    return {state: blankState(), warning: 'Progresul din versiunea anterioară nu a putut fi citit.'};
  }
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(Error('Stocarea offline nu este disponibilă.')); return; }
    const request = indexedDB.open('learningapp.library.v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('packs');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(Error('Închide celelalte ferestre ale aplicației.'));
  });
}

async function transaction(mode, operation) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('packs', mode);
      let result;
      let error;
      const fail = cause => { error = cause; tx.abort(); };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(error || tx.error || Error('Operațiune anulată.'));
      try {
        operation(tx.objectStore('packs'), value => { result = value; }, fail);
      } catch (cause) {
        fail(cause);
      }
    });
  } finally {
    db.close();
  }
}

function update(key, fallback, change) {
  return transaction('readwrite', (store, result, fail) => {
    const request = store.get(key);
    request.onsuccess = () => {
      try {
        const value = change(request.result ?? fallback);
        store.put(value, key);
        result(value);
      } catch (error) {
        fail(error);
      }
    };
  });
}

export async function initializeData() {
  const legacy = getLegacy();
  const state = await update('state', legacy.state, validateState);
  if (!legacy.warning) {
    try { localStorage.removeItem(LEGACY_KEY); } catch { /* IndexedDB is authoritative. */ }
  }
  const data = await exportProgress();
  return {...data, state: data.state ?? state, warning: legacy.warning};
}

export function updateState(change) {
  return update('state', blankState(), current => validateState(change(validateState(current))));
}

export function updateLearning(change) {
  return update('learning', blankLearning(), current => validateLearning(change(validateLearning(current))));
}

export function saveCatalog(catalog) {
  const valid = validateCatalog(catalog);
  return transaction('readwrite', store => { store.put(valid, 'active'); });
}

export function addCatalog(incoming, bundled) {
  return update('active', bundled, existing => mergeCatalogs(validateCatalog(existing), incoming));
}

export function clearCatalog() {
  return transaction('readwrite', store => { store.delete('active'); });
}

export async function exportProgress() {
  return transaction('readonly', (store, result) => {
    const state = store.get('state');
    const learning = store.get('learning');
    const catalog = store.get('active');
    catalog.onsuccess = () => result(makeBackup({
      state: state.result, learning: learning.result, catalog: catalog.result,
    }));
  });
}

export async function importProgress(value) {
  const data = validateBackup(value);
  return transaction('readwrite', store => {
    store.put(data.state, 'state');
    if (data.legacy) return;
    store.put(data.learning, 'learning');
    if (data.catalog) store.put(data.catalog, 'active');
    else store.delete('active');
  });
}

export async function deleteData() {
  const empty = makeBackup();
  await importProgress(empty);
  try {
    localStorage.removeItem(LEGACY_KEY);
    localStorage.removeItem('learningapp.theme');
  } catch { /* The authoritative data was reset. */ }
  return empty;
}

export function downloadJSON(value, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value)], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function parseFile(file, max = 20 * 1024 * 1024) {
  if (!file || file.size > max) throw Error('Fișier absent sau mai mare de ' + Math.round(max / 1048576) + ' MB.');
  try { return JSON.parse(await file.text()); }
  catch { throw Error('Fișier JSON invalid.'); }
}
