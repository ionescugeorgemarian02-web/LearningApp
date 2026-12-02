// Progress store: atomic, versioned, never overwrites data it could not read.
//
// Layout (backend stores):  state{current,previous}  snapshots{s-<time>-<reason>-<n>}  quarantine{q-<hash>}  meta{info}
// Every write is ONE transaction: new `current` + `previous` copy + optional snapshot (all or nothing).
// Invalid data is copied verbatim into `quarantine` and the store enters "recovery": all writes are refused until the
// user restores a valid copy or explicitly resets. The quarantined original is never deleted by a reset.
//
// IMPORTANT (IndexedDB): inside a transaction callback only `await` calls to `t.*`. Any other await (e.g. crypto)
// lets the transaction auto-commit. All hashing is therefore done BEFORE opening a transaction.
import { blankState, validateState, migrateState1to2, migrateState2to3, STATE_VERSION as CORE_STATE_VERSION } from './core.js';
import { canonicalJSON, checksumOf, sha256Hex, summarizeState, BackupError } from './backup.js';

export const ENVELOPE_FORMAT = 'learningapp.progress';
export const ENVELOPE_VERSION = 1;
export const STATE_VERSION = CORE_STATE_VERSION;
export const MAX_SNAPSHOTS = 8;
export const AUTO_SNAPSHOT_MS = 24 * 60 * 60 * 1000;
export const LEGACY_KEY = 'learningapp.state.v1';
export const MARKER_KEY = 'learningapp.storage.marker';

const MSG = {
  RECOVERY_REQUIRED: 'Datele de progres nu au putut fi citite, de aceea salvarea este blocată ca să nu le suprascrie. Alege o opțiune de recuperare.',
  UNAVAILABLE: 'Stocarea locală nu este disponibilă pe acest dispozitiv sau în acest mod de navigare. Modificarea nu a fost salvată.',
  QUOTA: 'Spațiul de stocare este plin. Modificarea nu a fost salvată; datele existente sunt intacte. Eliberează spațiu sau exportă un backup.',
  WRITE_FAILED: 'Salvarea a eșuat. Datele existente sunt intacte; încearcă din nou.',
  CONFLICT: 'Datele au fost modificate într-o altă fereastră a aplicației. Reîncarcă pagina înainte de a continua.',
  INVALID_STATE: 'Datele de salvat nu sunt valide, deci nu au fost salvate.',
  NOT_FOUND: 'Copia cerută nu mai există.',
  QUARANTINE_FAILED: 'Nu am putut salva o copie de siguranță a datelor nerecuperate, deci nu continui: originalul rămâne neatins. Exportă datele brute și eliberează spațiu.',
  NOT_ALLOWED: 'Operațiunea nu este permisă în starea curentă.',
};

export class StoreError extends Error {
  constructor(code, message, { cause, detail } = {}) { super(message || MSG[code] || code); this.name = 'StoreError'; this.code = code; if (cause) this.cause = cause; if (detail) this.detail = detail; }
}

// Text safe to show the user: our own errors are already in Romanian; anything unexpected gets a generic message
// (never a raw English browser message), and never claims data was lost.
export function userMessage(e) {
  if (e instanceof StoreError || e instanceof BackupError) return e.message;
  if (e && e.constructor === Error && typeof e.message === 'string') return e.message;
  return 'A apărut o eroare neașteptată. Datele existente nu au fost modificate.';
}

export function classifyError(e) {
  if (e instanceof StoreError) return e;
  const name = e?.name || '';
  if (name === 'QuotaExceededError' || e?.code === 22 || /quota/i.test(e?.message || '')) return new StoreError('QUOTA', null, { cause: e });
  if (name === 'SecurityError' || name === 'InvalidStateError' || name === 'NotAllowedError') return new StoreError('UNAVAILABLE', null, { cause: e });
  return new StoreError('WRITE_FAILED', null, { cause: e });
}

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
export function safeStringify(v) { if (typeof v === 'string') return v; try { const s = JSON.stringify(v); return s === undefined ? String(v) : s; } catch { return String(v); } }
const pad = n => String(n).padStart(15, '0');

// Applies migrations[from], migrations[from+1], ... until `to`. Each step must return an object with version === step+1.
export function runMigrations(data, to, migrations = {}) {
  let cur = data;
  for (let v = data.version; v < to; v++) {
    const fn = migrations[v];
    if (typeof fn !== 'function') throw new Error(`Lipsește migrarea de la versiunea ${v}.`);
    const out = fn(structuredClone(cur));
    if (!isObj(out) || out.version !== v + 1) throw new Error(`Migrarea de la versiunea ${v} a produs un rezultat invalid.`);
    cur = out;
  }
  return cur;
}

export class ProgressStore {
  constructor(backend, { legacy = null, now = Date.now, validate = validateState, blank = blankState, stateVersion = STATE_VERSION, migrations = { 1: migrateState1to2, 2: migrateState2to3 }, storageManager } = {}) {
    this.backend = backend; this.legacy = legacy; this.now = now; this.validate = validate; this.blank = blank;
    this.stateVersion = stateVersion; this.migrations = migrations;
    this.sm = storageManager !== undefined ? storageManager : (globalThis.navigator?.storage ?? null);
    this.status = 'init'; this.state = null; this.revision = 0; this.recovery = null; this.notices = [];
    this._queue = Promise.resolve(); this._seq = 0;
  }

  // ---------- helpers ----------
  _legacyGet(k) { try { return this.legacy?.get(k) ?? null; } catch { return null; } }
  _legacySet(k, v) { try { this.legacy?.set(k, v); } catch { /* marker is best-effort */ } }
  _enqueue(fn) { const run = this._queue.then(fn); this._queue = run.catch(() => {}); return run; }
  _marker() { try { const m = JSON.parse(this._legacyGet(MARKER_KEY)); return isObj(m) && Number.isInteger(m.revision) && m.revision >= 1 ? m : null; } catch { return null; } }
  _writeMarker(revision) { this._legacySet(MARKER_KEY, JSON.stringify({ revision, savedAt: new Date(this.now()).toISOString() })); }
  _key(prefix, reason = '') { return `${prefix}-${pad(this.now())}${reason ? '-' + reason : ''}-${String(++this._seq).padStart(4, '0')}`; }

  // Inspect a raw `current`/`previous`/snapshot envelope. Pure apart from hashing. Never throws.
  async inspectEnvelope(raw) {
    try {
      if (!isObj(raw) || raw.format !== ENVELOPE_FORMAT) return { ok: false, kind: 'corrupt', why: 'format necunoscut' };
      if (!Number.isInteger(raw.envelopeVersion) || raw.envelopeVersion < 1) return { ok: false, kind: 'corrupt', why: 'versiune de plic invalidă' };
      if (raw.envelopeVersion > ENVELOPE_VERSION) return { ok: false, kind: 'newer', why: 'plic mai nou' };
      if (!Number.isInteger(raw.revision) || raw.revision < 1 || !isObj(raw.data) || !isObj(raw.checksum) || raw.checksum.alg !== 'sha256') return { ok: false, kind: 'corrupt', why: 'câmpuri lipsă' };
      if (raw.checksum.value !== await sha256Hex(canonicalJSON(raw.data))) return { ok: false, kind: 'corrupt', why: 'suma de control nu se potrivește' };
      let data = raw.data, migrated = false;
      if (Number.isInteger(data.version) && data.version > this.stateVersion) return { ok: false, kind: 'newer', why: 'date mai noi' };
      if (Number.isInteger(data.version) && data.version < this.stateVersion) {
        try { data = runMigrations(data, this.stateVersion, this.migrations); migrated = true; }
        catch (e) { return { ok: false, kind: 'migration-failed', why: e.message }; }
      }
      try { data = this.validate(data); } catch (e) { return { ok: false, kind: migrated ? 'migration-failed' : 'corrupt', why: e.message }; }
      return { ok: true, env: raw, data, migrated };
    } catch (e) { return { ok: false, kind: 'corrupt', why: String(e?.message || e) }; }
  }

  inspectLegacy(rawText) {
    let doc;
    try { doc = JSON.parse(rawText); } catch { return { ok: false, kind: 'corrupt', why: 'JSON invalid sau trunchiat' }; }
    if (isObj(doc) && Number.isInteger(doc.version) && doc.version > this.stateVersion) return { ok: false, kind: 'newer', why: 'date mai noi' };
    try { return { ok: true, data: this.validate(doc) }; } catch (e) { return { ok: false, kind: 'corrupt', why: e.message }; }
  }

  // ---------- open ----------
  async open() {
    this.notices = []; this.recovery = null;
    if (!this.backend.available) return this._enterUnavailable('Stocarea (IndexedDB) nu este disponibilă.');
    let current;
    try { current = await this.backend.transact('r', t => t.get('state', 'current')); }
    catch (e) { return this._enterUnavailable(`Stocarea nu poate fi deschisă (cod browser: ${e?.name || 'necunoscut'}).`); }

    if (current !== undefined) {
      const r = await this.inspectEnvelope(current);
      if (r.ok) {
        if (!r.migrated) return this._ready(r.data, r.env.revision);
        return this._applyMigration(current, r);
      }
      return this._enterRecovery({ reason: r.kind === 'newer' ? 'newer-version' : r.kind === 'migration-failed' ? 'migration-failed' : 'corrupt', origin: 'indexeddb:current', raw: current, why: r.why });
    }

    // No primary copy.
    const legacyRaw = this._legacyGet(LEGACY_KEY), marker = this._marker();
    if (legacyRaw !== null) {
      const r = this.inspectLegacy(legacyRaw);
      if (!r.ok) return this._enterRecovery({ reason: r.kind === 'newer' ? 'newer-version' : 'corrupt', origin: 'localstorage:legacy', raw: legacyRaw, why: r.why });
      if (marker) return this._enterRecovery({ reason: 'primary-missing', origin: null, raw: null, why: 'copia principală lipsește' });
      return this._migrateLegacy(r.data, legacyRaw);
    }
    if (marker) return this._enterRecovery({ reason: 'primary-missing', origin: null, raw: null, why: 'copia principală lipsește' });
    return this._ready(this.blank(), 0); // fresh install: first save creates the record
  }

  _ready(data, revision) { this.status = 'ok'; this.state = data; this.revision = revision; this.recovery = null; return this._result(); }
  _result() { return { status: this.status, state: this.state, recovery: this.recovery, notices: this.notices }; }

  _enterUnavailable(why) {
    this.status = 'unavailable'; this.state = this.blank(); this.revision = 0;
    const legacyRaw = this._legacyGet(LEGACY_KEY);
    this.recovery = { reason: 'storage-unavailable', message: MSG.UNAVAILABLE, why, rawText: legacyRaw, quarantineId: null, quarantineSaved: false, sources: [], expectRaw: null, overwritesOriginal: false };
    return this._result();
  }

  async _enterRecovery({ reason, origin, raw, why }) {
    const rawText = raw === null ? null : safeStringify(raw);
    let quarantineId = null, quarantineSaved = false;
    if (rawText !== null) {
      quarantineId = 'q-' + (await sha256Hex(rawText)).slice(0, 16);
      try {
        await this.backend.transact('rw', async t => {
          if ((await t.get('quarantine', quarantineId)) === undefined) await t.put('quarantine', quarantineId, { key: quarantineId, at: new Date(this.now()).toISOString(), reason, origin, why, bytes: rawText.length, rawText });
        });
        quarantineSaved = true;
      } catch { quarantineSaved = false; }
    }
    const sources = await this._collectSources();
    const messages = {
      corrupt: 'Datele de progres de pe acest dispozitiv nu pot fi citite (sunt deteriorate). Nu am șters și nu am modificat nimic.',
      'newer-version': 'Datele de progres au fost create de o versiune mai nouă a aplicației. Actualizează aplicația; nu am modificat nimic.',
      'migration-failed': 'Actualizarea formatului datelor a eșuat. Datele originale sunt neatinse.',
      'primary-missing': 'Copia principală a progresului lipsește (browserul poate fi eliminat datele). Nu am pornit automat de la zero.',
    };
    this.status = 'recovery'; this.state = this.blank(); this.revision = 0;
    this.recovery = { reason, message: messages[reason] + (rawText !== null ? (quarantineSaved ? ' O copie exactă este păstrată separat.' : ' ATENȚIE: copia de siguranță nu a putut fi salvată; exportă imediat datele brute.') : ''),
      why, origin, rawText, quarantineId, quarantineSaved, sources,
      // what `current` must look like for a recovery action to proceed (guards against another tab changing it)
      expectRaw: origin === 'indexeddb:current' ? rawText : null,
      // only an IndexedDB `current` is physically replaced by a recovery action; the legacy localStorage copy is never touched
      overwritesOriginal: origin === 'indexeddb:current' };
    return this._result();
  }

  async _applyMigration(oldEnv, r) {
    const env = await this._makeEnvelope(r.data, oldEnv.revision + 1, 'migrare');
    try {
      await this._commit(env, { expectRaw: safeStringify(oldEnv), snapshot: { label: 'pre-migration', value: oldEnv }, verify: true });
    } catch (e) {
      return this._enterRecovery({ reason: 'migration-failed', origin: 'indexeddb:current', raw: oldEnv, why: 'migrarea nu a putut fi salvată: ' + (e?.message || e) });
    }
    this.notices.push('Datele au fost actualizate la formatul nou; o copie a versiunii anterioare a fost păstrată.');
    return this._ready(r.data, env.revision);
  }

  async _migrateLegacy(data, legacyRaw) {
    const env = await this._makeEnvelope(data, 1, 'migrare-din-stocarea-veche');
    try { await this._commit(env, { expectRaw: null, verify: true }); }
    catch (e) { return this._enterRecovery({ reason: 'migration-failed', origin: 'localstorage:legacy', raw: legacyRaw, why: 'mutarea progresului nu a putut fi salvată: ' + (e?.message || e) }); }
    this._writeMarker(1);
    this.notices.push('Progresul a fost mutat în noua stocare. Copia veche a rămas neatinsă pe dispozitiv.');
    return this._ready(data, 1);
  }

  async _collectSources() {
    const out = [];
    try {
      const { previous, snaps } = await this.backend.transact('r', async t => {
        const keys = await t.keys('snapshots');
        const snaps = []; for (const k of keys) snaps.push([k, await t.get('snapshots', k)]);
        return { previous: await t.get('state', 'previous'), snaps };
      });
      if (previous !== undefined) { const r = await this.inspectEnvelope(previous); if (r.ok) out.push({ id: 'previous', label: 'Ultima copie valabilă dinaintea ultimei salvări', at: previous.savedAt, summary: summarizeState(r.data) }); }
      for (const [k, s] of snaps.reverse()) { const r = await this.inspectEnvelope(s?.env); if (r.ok) out.push({ id: 'snapshot:' + k, label: 'Copie automată (' + (s.reason || 'auto') + ')', at: s.env.savedAt, summary: summarizeState(r.data) }); }
    } catch { /* sources are best-effort */ }
    const legacyRaw = this._legacyGet(LEGACY_KEY);
    if (legacyRaw !== null) { const r = this.inspectLegacy(legacyRaw); if (r.ok) out.push({ id: 'legacy', label: 'Copia din stocarea veche (localStorage)', at: null, summary: summarizeState(r.data) }); }
    return out;
  }

  // ---------- envelopes and the single write path ----------
  async _makeEnvelope(data, revision, reason) {
    return { format: ENVELOPE_FORMAT, envelopeVersion: ENVELOPE_VERSION, revision, savedAt: new Date(this.now()).toISOString(), reason, checksum: await checksumOf(data), data };
  }

  // One atomic transaction. `expectRaw`: null → `current` must not exist; string → serialised `current` must equal it; number → revision must equal it.
  // `snapshot`: {label,value} copied into snapshots in the same transaction. `keepPrevious`: copy current → previous (only when current is valid).
  async _commit(env, { expect, expectRaw, snapshot = null, keepPrevious = false, autoSnapshotValue = null, pruneAuto = false, verify = false } = {}) {
    const snapKey = snapshot ? this._key('s', snapshot.label) : null;
    const autoKey = autoSnapshotValue ? this._key('s', 'auto') : null;
    const now = this.now();
    try {
      await this.backend.transact('rw', async t => {
        const cur = await t.get('state', 'current');
        if (typeof expect === 'number') { if (cur === undefined ? expect !== 0 : cur?.revision !== expect) throw new StoreError('CONFLICT'); }
        else if (expectRaw === null) { if (cur !== undefined) throw new StoreError('CONFLICT'); }
        else if (typeof expectRaw === 'string') { if (cur === undefined || safeStringify(cur) !== expectRaw) throw new StoreError('CONFLICT'); }
        if (pruneAuto) for (const k of await t.keys('snapshots')) if (k.includes('-auto-')) await t.delete('snapshots', k);
        if (snapshot && snapshot.value !== undefined) await t.put('snapshots', snapKey, { at: new Date(now).toISOString(), reason: snapshot.label, env: snapshot.value });
        if (keepPrevious && cur !== undefined) await t.put('state', 'previous', cur);
        if (autoSnapshotValue !== null && cur !== undefined) {
          const keys = await t.keys('snapshots'); const newest = keys.filter(k => k.startsWith('s-')).pop();
          const newestAt = newest ? Number(newest.slice(2, 17)) : 0;
          if (!newest || now - newestAt >= AUTO_SNAPSHOT_MS) await t.put('snapshots', autoKey, { at: new Date(now).toISOString(), reason: 'auto', env: cur });
        }
        // keep at most MAX_SNAPSHOTS: drop the oldest automatic ones first, then the oldest of any kind
        const all = await t.keys('snapshots');
        let extra = all.length - MAX_SNAPSHOTS;
        for (const k of all) { if (extra <= 0) break; if (k.includes('-auto-')) { await t.delete('snapshots', k); extra--; } }
        for (const k of all) { if (extra <= 0) break; if (!k.includes('-auto-')) { await t.delete('snapshots', k); extra--; } }
        await t.put('state', 'current', env);
      });
    } catch (e) { throw classifyError(e); }
    if (verify) {
      let back;
      try { back = await this.backend.transact('r', t => t.get('state', 'current')); } catch (e) { throw classifyError(e); }
      if (!isObj(back) || back.revision !== env.revision || back.checksum?.value !== env.checksum.value) throw new StoreError('WRITE_FAILED', 'Verificarea după scriere a eșuat: datele salvate nu corespund.');
    }
  }

  // ---------- public: save ----------
  _assertWritable() {
    if (this.status === 'recovery') throw new StoreError('RECOVERY_REQUIRED');
    if (this.status === 'unavailable') throw new StoreError('UNAVAILABLE');
    if (this.status !== 'ok') throw new StoreError('NOT_ALLOWED');
  }

  // Applies a pure updater to the latest state and saves atomically. On a cross-tab conflict the updater is re-applied
  // to the newest data (safe because updaters are pure functions of the state). Nothing changes in memory on failure.
  update(updater, { reason = 'actualizare' } = {}) {
    return this._enqueue(async () => {
      this._assertWritable();
      for (let attempt = 0; ; attempt++) {
        let next;
        try { next = this.validate(updater(structuredClone(this.state))); }
        catch (e) { throw new StoreError('INVALID_STATE', MSG.INVALID_STATE + ' ' + (e?.message || ''), { cause: e }); }
        const env = await this._makeEnvelope(next, this.revision + 1, reason);
        try {
          try { await this._commit(env, { expect: this.revision, keepPrevious: true, autoSnapshotValue: true }); }
          catch (e) { if (e.code === 'QUOTA') await this._commit(env, { expect: this.revision, keepPrevious: true, pruneAuto: true }); else throw e; }
        } catch (e) {
          if (e.code === 'CONFLICT' && attempt < 2) { await this._reloadFromDisk(); continue; }
          throw e;
        }
        this.state = next; this.revision = env.revision; this._writeMarker(env.revision);
        return this.state;
      }
    });
  }

  async _reloadFromDisk() {
    let current;
    try { current = await this.backend.transact('r', t => t.get('state', 'current')); } catch (e) { throw classifyError(e); }
    if (current === undefined) { this.status = 'recovery'; throw new StoreError('RECOVERY_REQUIRED'); }
    const r = await this.inspectEnvelope(current);
    if (!r.ok) { await this._enterRecovery({ reason: 'corrupt', origin: 'indexeddb:current', raw: current, why: r.why }); throw new StoreError('RECOVERY_REQUIRED'); }
    this.state = r.data; this.revision = r.env.revision;
  }

  // ---------- public: recovery / backup restore / reset ----------
  // data: already validated by parseBackup* (or by a source). Works in 'ok' and 'recovery'.
  restoreData(data, { label = 'pre-restore' } = {}) {
    return this._enqueue(async () => {
      if (this.status === 'unavailable') throw new StoreError('UNAVAILABLE');
      let valid; try { valid = this.validate(structuredClone(data)); } catch (e) { throw new StoreError('INVALID_STATE', MSG.INVALID_STATE + ' ' + (e?.message || ''), { cause: e }); }
      return this._replaceWith(valid, label, 'restaurare');
    });
  }

  async _replaceWith(data, label, reason) {
    let curValue, prevValue;
    try { ({ curValue, prevValue } = await this.backend.transact('r', async t => ({ curValue: await t.get('state', 'current'), prevValue: await t.get('state', 'previous') }))); }
    catch (e) { throw classifyError(e); }
    const inRecovery = this.status === 'recovery';
    const baseRevision = Math.max(this.revision, Number.isInteger(curValue?.revision) ? curValue.revision : 0);
    const env = await this._makeEnvelope(data, baseRevision + 1, reason);
    const opts = { verify: true };
    if (inRecovery) {
      // Never replace an original whose safety copy could not be saved.
      if (this.recovery.overwritesOriginal && !this.recovery.quarantineSaved) throw new StoreError('QUARANTINE_FAILED');
      opts.expectRaw = this.recovery.expectRaw;
      // The invalid `current` is already quarantined and `previous` stays untouched. On reset, keep the last valid copy as a snapshot
      // so the next save (which rotates `previous`) cannot destroy it.
      if (label === 'pre-reset' && prevValue !== undefined && (await this.inspectEnvelope(prevValue)).ok) opts.snapshot = { label, value: prevValue };
    } else {
      opts.expect = this.revision; opts.snapshot = { label, value: curValue }; opts.keepPrevious = true;
    }
    try { await this._commit(env, opts); }
    catch (e) {
      if (e.code === 'CONFLICT' && !inRecovery) await this._reloadFromDisk().catch(() => {});
      throw e;
    }
    this.status = 'ok'; this.recovery = null; this.state = data; this.revision = env.revision; this._writeMarker(env.revision);
    return this.state;
  }

  // Re-attempt saving the safety copy of unreadable data (e.g. after freeing space).
  retryQuarantine() {
    return this._enqueue(async () => {
      const r = this.recovery; if (this.status !== 'recovery' || !r || r.rawText === null) throw new StoreError('NOT_ALLOWED');
      const key = r.quarantineId;
      try {
        await this.backend.transact('rw', async t => { if ((await t.get('quarantine', key)) === undefined) await t.put('quarantine', key, { key, at: new Date(this.now()).toISOString(), reason: r.reason, origin: r.origin, why: r.why, bytes: r.rawText.length, rawText: r.rawText }); });
      } catch (e) { throw classifyError(e); }
      r.quarantineSaved = true; return true;
    });
  }

  async _loadSource(id) {
    if (id === 'legacy') { const raw = this._legacyGet(LEGACY_KEY); if (raw === null) throw new StoreError('NOT_FOUND'); const r = this.inspectLegacy(raw); if (!r.ok) throw new StoreError('NOT_FOUND'); return r.data; }
    let env;
    try { env = await this.backend.transact('r', t => id === 'previous' ? t.get('state', 'previous') : t.get('snapshots', id.slice('snapshot:'.length)).then(s => s?.env)); } catch (e) { throw classifyError(e); }
    if (env === undefined) throw new StoreError('NOT_FOUND');
    const r = await this.inspectEnvelope(env); if (!r.ok) throw new StoreError('NOT_FOUND');
    return r.data;
  }

  restoreSource(id) {
    return this._enqueue(async () => {
      if (this.status === 'unavailable') throw new StoreError('UNAVAILABLE');
      if (!/^(previous|legacy|snapshot:.+)$/.test(id)) throw new StoreError('NOT_FOUND');
      const data = await this._loadSource(id);
      return this._replaceWith(data, 'pre-restore', 'restaurare-copie');
    });
  }

  // Explicit user reset. In ok mode a snapshot is kept. In recovery it requires that the quarantine copy is saved.
  reset({ keepSettings = true } = {}) {
    return this._enqueue(async () => {
      if (this.status === 'unavailable') throw new StoreError('UNAVAILABLE');
      const fresh = this.blank();
      if (keepSettings && this.status === 'ok') { fresh.theme = this.state.theme; fresh.goal = this.state.goal; }
      return this._replaceWith(fresh, 'pre-reset', 'resetare');
    });
  }

  // ---------- public: lists, exports, quarantine ----------
  async listSnapshots() {
    try {
      const rows = await this.backend.transact('r', async t => { const out = []; for (const k of await t.keys('snapshots')) out.push([k, await t.get('snapshots', k)]); return out; });
      const out = [];
      for (const [key, s] of rows.reverse()) { const r = await this.inspectEnvelope(s?.env); out.push({ id: 'snapshot:' + key, at: s?.at || null, reason: s?.reason || 'auto', valid: r.ok, summary: r.ok ? summarizeState(r.data) : null }); }
      return out;
    } catch (e) { throw classifyError(e); }
  }

  async listQuarantine() {
    try {
      const rows = await this.backend.transact('r', async t => { const out = []; for (const k of await t.keys('quarantine')) out.push(await t.get('quarantine', k)); return out; });
      return rows.filter(Boolean).map(({ key, at, reason, origin, bytes }) => ({ key, at, reason, origin, bytes })).reverse();
    } catch (e) { throw classifyError(e); }
  }

  async getQuarantineRaw(key) {
    try { const row = await this.backend.transact('r', t => t.get('quarantine', key)); if (!row) throw new StoreError('NOT_FOUND'); return row.rawText; } catch (e) { throw classifyError(e); }
  }

  // Explicit deletion of an isolated copy; never called automatically.
  deleteQuarantine(key) {
    return this._enqueue(async () => {
      if (this.status === 'recovery' && this.recovery?.quarantineId === key) throw new StoreError('NOT_ALLOWED', 'Copia izolată este singura copie a datelor nerecuperate; exportă-o sau restaurează înainte de a o șterge.');
      try { await this.backend.transact('rw', t => t.delete('quarantine', key)); } catch (e) { throw classifyError(e); }
    });
  }

  // ---------- public: persistence ----------
  async persistence() {
    const sm = this.sm; const out = { supported: !!sm?.persisted, persisted: null, usage: null, quota: null };
    try { if (sm?.persisted) out.persisted = await sm.persisted(); } catch { out.persisted = null; }
    try { if (sm?.estimate) { const e = await sm.estimate(); out.usage = e.usage ?? null; out.quota = e.quota ?? null; } } catch { /* optional */ }
    return out;
  }

  async requestPersistence() {
    const sm = this.sm;
    if (!sm?.persist) return { supported: false, granted: false };
    try { const granted = await sm.persist(); return { supported: true, granted: !!granted }; }
    catch { return { supported: true, granted: false, error: true }; }
  }

  async getMeta() { try { return (await this.backend.transact('r', t => t.get('meta', 'info'))) || {}; } catch { return {}; } }
  async setMeta(patch) {
    return this._enqueue(async () => { try { await this.backend.transact('rw', async t => { const cur = (await t.get('meta', 'info')) || {}; await t.put('meta', 'info', { ...cur, ...patch }); }); } catch (e) { throw classifyError(e); } });
  }
}
