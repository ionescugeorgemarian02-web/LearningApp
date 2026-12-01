// Imported content library ("catalog") storage + file helpers.
// Progress storage lives in store.js (ProgressStore); this file no longer touches progress.
import { validateCatalog } from './core.js';
import { StoreError, classifyError } from './store.js';
import { decodeUtf8Strict } from './backup.js';

// Same database/store/key as before, so catalogs imported with earlier versions remain readable.
export class CatalogStore {
  constructor(backend) { this.backend = backend; }

  // Throws if the stored catalog is invalid; never deletes or rewrites it (the user decides).
  async read() {
    if (!this.backend.available) throw new StoreError('UNAVAILABLE', 'Stocarea offline nu este disponibilă.');
    let local;
    try { local = await this.backend.transact('r', t => t.get('packs', 'active')); } catch (e) { throw classifyError(e); }
    return local === undefined ? null : validateCatalog(local);
  }

  // Validation happens BEFORE any write; the replacement is a single atomic transaction, so a rejected or failed import
  // leaves the current catalog untouched.
  async save(catalog) {
    const valid = validateCatalog(catalog);
    if (!this.backend.available) throw new StoreError('UNAVAILABLE', 'Stocarea offline nu este disponibilă.');
    try { await this.backend.transact('rw', t => t.put('packs', 'active', valid)); } catch (e) { throw classifyError(e); }
    return valid;
  }

  async clear() {
    if (!this.backend.available) throw new StoreError('UNAVAILABLE', 'Stocarea offline nu este disponibilă.');
    try { await this.backend.transact('rw', t => t.delete('packs', 'active')); } catch (e) { throw classifyError(e); }
  }
}

export function downloadText(text, name, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function downloadJSON(value, name) { downloadText(JSON.stringify(value, null, 2), name, 'application/json'); }

// Reads a user-selected file as strict UTF-8 text (size-limited). Errors are in Romanian.
export async function readFileText(file, max = 20 * 1024 * 1024) {
  if (!file) throw new Error('Nu a fost ales niciun fișier.');
  if (file.size === 0) throw new Error('Fișierul este gol.');
  if (file.size > max) throw new Error('Fișierul depășește 20 MB și nu poate fi importat.');
  let text = decodeUtf8Strict(new Uint8Array(await file.arrayBuffer()));
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return text;
}

export async function parseFile(file, max) {
  const text = await readFileText(file, max);
  try { return JSON.parse(text); } catch { throw new Error('Fișierul nu este JSON valid (poate fi trunchiat sau deteriorat). Nu s-a modificat nimic.'); }
}
