// Backup format, integrity checks and validation. Pure functions: no DOM, no storage access.
// A backup is a JSON document with a SHA-256 checksum over the canonical form of `data`.
import { validateState, STATE_VERSION } from './core.js';

export const BACKUP_FORMAT = 'learningapp.backup';
export const BACKUP_VERSION = 1;          // progress-only backup (F2); still produced by buildBackup and always accepted
export const FULL_BACKUP_VERSION = 2;     // progress + imported library (F3B)
export const MAX_SUPPORTED_BACKUP_VERSION = 2;
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

export class BackupError extends Error {
  constructor(code, message) { super(message); this.name = 'BackupError'; this.code = code; }
}

// ---------- canonical JSON (stable key order) ----------
export function canonicalJSON(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonicalJSON).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canonicalJSON(v[k])).join(',') + '}';
}

// ---------- SHA-256 ----------
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256HexSync(text) {
  const msg = new TextEncoder().encode(text);
  const l = msg.length, padded = new Uint8Array(((l + 9 + 63) >> 6) << 6);
  padded.set(msg); padded[l] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((l * 8) / 0x100000000));
  view.setUint32(padded.length - 4, (l * 8) >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return Array.from(H, x => x.toString(16).padStart(8, '0')).join('');
}

// Uses the platform implementation when available (fast); falls back to the JS one (insecure contexts).
export async function sha256Hex(text) {
  try {
    if (globalThis.crypto?.subtle) {
      const d = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch { /* fall through */ }
  return sha256HexSync(text);
}

export async function checksumOf(data) { return { alg: 'sha256', value: await sha256Hex(canonicalJSON(data)) }; }

// ---------- build / parse ----------
export function summarizeState(s) {
  return { journal: s.journal.length, sessions: s.sessions.length, completed: s.completed.length, reviews: s.reviews.length, theme: s.theme, goal: s.goal };
}

export async function buildBackup(state, now = Date.now()) {
  const data = validateState(state);
  return { format: BACKUP_FORMAT, backupVersion: BACKUP_VERSION, app: 'LearningApp', createdAt: new Date(now).toISOString(), contents: 'progress', summary: summarizeState(data), checksum: await checksumOf(data), data };
}

// Full backup: progress plus the imported library. `library` = { v2: record|null, v1: catalog|null, published: {state, learning}|null }.
// The checksum covers `data` AND `library`, so neither section can be altered or truncated without detection.
export async function buildFullBackup(state, library, now = Date.now()) {
  const data = validateState(state);
  const lib = { v2: library?.v2 ?? null, v1: library?.v1 ?? null, published: library?.published ?? null };
  const summary = { ...summarizeState(data), library: { packs: lib.v2?.packs?.length ?? 0, v1: !!lib.v1, published: !!lib.published } };
  return { format: BACKUP_FORMAT, backupVersion: FULL_BACKUP_VERSION, app: 'LearningApp', createdAt: new Date(now).toISOString(), contents: 'progress+library', summary,
    checksum: await checksumOf({ data, library: lib }), data, library: lib };
}

export function decodeUtf8Strict(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new BackupError('NOT_UTF8', 'Fișierul nu este text UTF-8 valid. Pare deteriorat sau nu este un backup LearningApp.'); }
}

function stateProblem(e) {
  return e instanceof Error ? e.message : String(e);
}

// Returns { kind: 'backup' | 'legacy-unsigned', data, createdAt, summary, warnings }. Never mutates anything.
export async function parseBackupText(text, { validate = validateState } = {}) {
  if (typeof text !== 'string') throw new BackupError('NOT_JSON', 'Conținutul fișierului nu poate fi citit.');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  let doc;
  try { doc = JSON.parse(text); }
  catch { throw new BackupError('NOT_JSON', 'Fișierul nu este JSON valid. Probabil este trunchiat sau deteriorat; datele existente nu au fost modificate.'); }
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) throw new BackupError('NOT_BACKUP', 'Fișierul nu este un backup LearningApp.');

  if (doc.format === BACKUP_FORMAT) {
    if (!Number.isInteger(doc.backupVersion) || doc.backupVersion < 1) throw new BackupError('INCOMPATIBLE', 'Versiunea backupului este invalidă.');
    if (doc.backupVersion > MAX_SUPPORTED_BACKUP_VERSION) throw new BackupError('NEWER_VERSION', 'Backupul a fost creat de o versiune mai nouă a aplicației. Actualizează aplicația înainte de restaurare.');
    const full = doc.backupVersion === FULL_BACKUP_VERSION;
    if (full && (doc.library === null || typeof doc.library !== 'object' || Array.isArray(doc.library))) throw new BackupError('INCOMPLETE', 'Backup incomplet: lipsește secțiunea bibliotecii.');
    if (doc.data === null || typeof doc.data !== 'object' || Array.isArray(doc.data)) throw new BackupError('INCOMPLETE', 'Backup incomplet: lipsește secțiunea de date.');
    const c = doc.checksum;
    if (!c || c.alg !== 'sha256' || typeof c.value !== 'string' || !/^[0-9a-f]{64}$/.test(c.value)) throw new BackupError('INCOMPLETE', 'Backup incomplet: lipsește suma de control.');
    if ((await sha256Hex(canonicalJSON(full ? { data: doc.data, library: doc.library } : doc.data))) !== c.value) throw new BackupError('CHECKSUM', 'Suma de control nu se potrivește: fișierul a fost modificat sau deteriorat.');
    if (Number.isInteger(doc.data.version) && doc.data.version > STATE_VERSION) throw new BackupError('NEWER_VERSION', 'Datele din backup provin de la o versiune mai nouă a aplicației.');
    let data;
    try { data = validate(doc.data); } catch (e) { throw new BackupError('INVALID_DATA', 'Datele din backup nu sunt valide: ' + stateProblem(e)); }
    if (full) {
      const L = doc.library, okPart = x => x === null || (typeof x === 'object' && !Array.isArray(x));
      if (!['v2', 'v1', 'published'].every(k => Object.hasOwn(L, k) && okPart(L[k]))) throw new BackupError('INCOMPLETE', 'Backup incomplet: secțiunea bibliotecii este deteriorată.');
      return { kind: 'full-backup', data, library: { v2: L.v2, v1: L.v1, published: L.published }, createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : null,
        summary: summarizeState(data), warnings: [] };
    }
    return { kind: 'backup', data, createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : null, summary: summarizeState(data), warnings: [] };
  }

  // Older exports were the bare state object, without a checksum.
  if (Number.isInteger(doc.version) && Array.isArray(doc.journal) && Array.isArray(doc.sessions)) {
    if (doc.version > STATE_VERSION) throw new BackupError('NEWER_VERSION', 'Fișierul provine de la o versiune mai nouă a aplicației.');
    let data;
    try { data = validate(doc); } catch (e) { throw new BackupError('INVALID_DATA', 'Datele din fișier nu sunt valide: ' + stateProblem(e)); }
    return { kind: 'legacy-unsigned', data, createdAt: null, summary: summarizeState(data), warnings: ['Format vechi, fără sumă de control: integritatea nu poate fi verificată.'] };
  }
  throw new BackupError('NOT_BACKUP', 'Fișierul nu este un backup LearningApp.');
}

export async function parseBackupBytes(bytes, opts) {
  if (!bytes || bytes.byteLength === undefined) throw new BackupError('NOT_JSON', 'Fișier absent.');
  if (bytes.byteLength > MAX_BACKUP_BYTES) throw new BackupError('TOO_LARGE', 'Fișierul depășește 20 MB și nu poate fi importat.');
  if (bytes.byteLength === 0) throw new BackupError('NOT_JSON', 'Fișierul este gol.');
  return parseBackupText(decodeUtf8Strict(bytes), opts);
}
