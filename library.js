// Content library v2: full, verbatim storage of validated "catalog" packs (contract v2), with atomic import.
//
// Design (docs/DATA_CONTRACT.md §10):
//  - ONE validator: tools/content/contract.mjs, mode "catalog". There is no second implementation in the app.
//  - The stored record keeps every pack exactly as imported (all entities, reviews, rights, retirements). What the UI
//    shows is a separate, derived projection (catalog-view.js); nothing is simplified in storage.
//  - An import is: parse → validate → plan (pure, no write) → ONE read-write transaction that writes the new record and
//    keeps the previous one for rollback. Any failure before or inside the transaction leaves the library untouched.
//  - Progress is never rewritten by a library change. Retired lessons/cards are mapped to their replacements at read time
//    (progress-alias.js), so a rollback or a bad import cannot lose progress.
import { StoreError, classifyError } from './store.js';
import { canonicalJSON, checksumOf } from './backup.js';
import { validatePack, COLLECTIONS } from './tools/content/contract.mjs';
import { contentOf, isObj } from './tools/content/integrity.mjs';

export const LIBRARY_FORMAT = 'learningapp.library';
export const LIBRARY_VERSION = 1;
export const KEY = 'v2:library';
export const PREV_KEY = 'v2:library.previous';
const MAX_SHOWN = 5;

export class ImportError extends StoreError {
  constructor(code, message, errors = []) { super(code, message); this.name = 'ImportError'; this.errors = errors; }
}

const today0 = now => new Date(now()).toISOString().slice(0, 10);
const semver = v => String(v).split('.').map(Number);
export function compareSemver(a, b) { const x = semver(a), y = semver(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; }

function shown(errors, n = MAX_SHOWN) {
  return errors.slice(0, n).map(e => `• ${e.path}: ${e.msg}`).join('\n') + (errors.length > n ? `\n… și încă ${errors.length - n}.` : '');
}

// id -> {col, e} for every entity, tombstones included.
function indexPack(pack) {
  const m = new Map();
  for (const col of COLLECTIONS) for (const e of pack[col] ?? []) if (isObj(e) && typeof e.id === 'string') m.set(e.id, { col, e });
  return m;
}
const sameContent = (a, b) => canonicalJSON(contentOf(a)) === canonicalJSON(contentOf(b));
const replacedByOf = pack => new Map((Array.isArray(pack?.retired) ? pack.retired : []).filter(r => isObj(r) && typeof r.id === 'string').map(r => [r.id, typeof r.replacedBy === 'string' ? r.replacedBy : null]));

// Pure: decides whether `incoming` may replace/extend `record`. Returns { entry, report } or throws ImportError.
export async function planImport(record, incoming, { now = Date.now, legacy = {} } = {}) {
  if (!isObj(incoming) || incoming.format !== 'learningapp.pack') throw new ImportError('NOT_PACK', 'Fișierul nu este un pachet de conținut LearningApp (format «learningapp.pack»).');
  if (isObj(incoming.pack) && incoming.pack.channel === 'authoring') {
    throw new ImportError('AUTHORING', 'Pachetul este marcat «authoring» (în lucru, neaprobat). Catalogul activ acceptă numai pachete «catalog» aprobate; nu s-a modificat nimic.');
  }
  const today = today0(now);
  const v = validatePack(incoming, { mode: 'catalog', today });
  if (!v.ok) throw new ImportError('INVALID', `Pachetul nu respectă contractul de conținut (${v.errors.length} erori). Nu s-a modificat nimic.\n${shown(v.errors)}`, v.errors);

  const packId = incoming.pack.id, packs = record?.packs ?? [];
  const existing = packs.find(x => x.pack.pack.id === packId) ?? null;
  const incIdx = indexPack(incoming), problems = [];

  // identifiers must be globally unique across packs and must not alias legacy (v1) lessons/cards that carry progress
  for (const other of packs) {
    if (other === existing) continue;
    const oi = indexPack(other.pack);
    for (const id of incIdx.keys()) if (oi.has(id)) problems.push({ path: id, msg: `identificator deja folosit de pachetul ${other.pack.pack.id}` });
  }
  const legacyIds = new Set([...(legacy.lessonIds ?? []), ...(legacy.cardIds ?? [])]);
  for (const [id, { col }] of incIdx) if ((col === 'lessons' || col === 'cards') && legacyIds.has(id)) problems.push({ path: id, msg: 'același identificator ca un material v1 importat; progresul vechi ar fi atribuit conținutului nou' });
  if (problems.length) throw new ImportError('ID_COLLISION', `Identificatori în conflict. Nu s-a modificat nimic.\n${shown(problems)}`, problems);

  const report = { packId, title: incoming.pack.title, version: incoming.pack.version, previousVersion: existing?.pack.pack.version ?? null,
    added: [], updated: [], unchanged: 0, retired: [], aliases: [], warnings: v.warnings.length, counts: Object.fromEntries(COLLECTIONS.map(c => [c, (incoming[c] ?? []).length])) };
  const checksum = await checksumOf(incoming);

  if (existing) {
    const cmp = compareSemver(incoming.pack.version, existing.pack.pack.version);
    if (cmp < 0) throw new ImportError('DOWNGRADE', `Versiunea ${incoming.pack.version} este mai veche decât cea instalată (${existing.pack.pack.version}). Nu s-a modificat nimic.`);
    if (cmp === 0) {
      if (existing.checksum.value === checksum.value) { report.noop = true; return { entry: existing, report, noop: true }; }
      throw new ImportError('SAME_VERSION', `Pachetul ${packId} ${incoming.pack.version} are conținut diferit de versiunea instalată. Crește versiunea (semver) și reîncearcă.`);
    }
    const oldIdx = indexPack(existing.pack), oldAlias = replacedByOf(existing.pack), newAlias = replacedByOf(incoming), bad = [];
    for (const [id, { e: oe }] of oldIdx) {
      const nn = incIdx.get(id);
      if (!nn) { bad.push({ path: id, msg: 'a dispărut din versiunea nouă fără retragere; progresul asociat ar fi pierdut (marchează-l «retired»)' }); continue; }
      const ne = nn.e;
      if (oe.status === 'retired') {
        if (ne.status !== 'retired') bad.push({ path: id, msg: 'entitatea a fost retrasă și nu poate reveni; folosește un identificator nou' });
        else if ((oldAlias.get(id) ?? null) !== (newAlias.get(id) ?? null)) bad.push({ path: id, msg: 'înlocuitorul unei entități deja retrase nu mai poate fi schimbat' });
        continue;
      }
      if (ne.rev < oe.rev) bad.push({ path: id, msg: `rev scade de la ${oe.rev} la ${ne.rev}` });
      else if (ne.rev === oe.rev && !sameContent(oe, ne)) bad.push({ path: id, msg: `conținut schimbat fără creșterea rev (${oe.rev})` });
      else if (ne.status === 'retired') { report.retired.push(id); if (newAlias.get(id)) report.aliases.push({ from: id, to: newAlias.get(id), col: nn.col }); }
      else if (ne.rev > oe.rev) report.updated.push(id);
      else report.unchanged++;
    }
    if (bad.length) throw new ImportError('UPDATE_RULES', `Actualizarea ar pune progresul sau conținutul în pericol (${bad.length} probleme). Nu s-a modificat nimic.\n${shown(bad)}`, bad);
    for (const [id, { e, col }] of incIdx) if (!oldIdx.has(id)) { if (e.status === 'retired') { report.retired.push(id); if (newAlias.get(id)) report.aliases.push({ from: id, to: newAlias.get(id), col }); } else report.added.push(id); }
  } else {
    const al = replacedByOf(incoming);
    for (const [id, { e, col }] of incIdx) { if (e.status === 'retired') { report.retired.push(id); if (al.get(id)) report.aliases.push({ from: id, to: al.get(id), col }); } else report.added.push(id); }
  }
  return { entry: { packId, importedAt: new Date(now()).toISOString(), checksum, pack: incoming }, report };
}

// Retired id -> final replacement id (never throws; a cycle or an over-long chain resolves to nothing).
export function libraryAliases(packs) {
  const direct = new Map();
  for (const p of packs) for (const [from, to] of replacedByOf(p)) if (to) direct.set(from, to);
  const out = new Map();
  for (const from of direct.keys()) {
    let cur = from, hops = 0; const seen = new Set([from]);
    while (direct.has(cur) && hops++ < 20) { cur = direct.get(cur); if (seen.has(cur)) { cur = null; break; } seen.add(cur); }
    if (cur && cur !== from && !direct.has(cur)) out.set(from, cur);      // a chain longer than the limit resolves to nothing, never to a middle link
  }
  return out;
}

export class LibraryStore {
  constructor(backend, { now = Date.now, legacyIds = () => ({}) } = {}) { this.backend = backend; this.now = now; this.legacyIds = legacyIds; }

  _need() { if (!this.backend.available) throw new StoreError('UNAVAILABLE', 'Stocarea offline nu este disponibilă.'); }
  async _get(key) { this._need(); try { return await this.backend.transact('r', t => t.get('packs', key)); } catch (e) { throw classifyError(e); } }

  // Validates a stored record (shape, checksums, contract). Throws StoreError LIBRARY_INVALID / NEWER_VERSION; never writes.
  async verifyRecord(rec) {
    const bad = why => new StoreError('LIBRARY_INVALID', `Biblioteca de conținut stocată nu a putut fi verificată (${why}). Nu am șters nimic; poți reveni la copia anterioară din Setări.`);
    if (!isObj(rec) || rec.format !== LIBRARY_FORMAT || !Number.isInteger(rec.revision) || !Array.isArray(rec.packs)) throw bad('format necunoscut');
    if (!Number.isInteger(rec.libraryVersion) || rec.libraryVersion < 1) throw bad('versiune invalidă');
    if (rec.libraryVersion > LIBRARY_VERSION) throw new StoreError('NEWER_VERSION', 'Biblioteca a fost salvată de o versiune mai nouă a aplicației. Actualizează aplicația.');
    const ids = new Set();
    for (const e of rec.packs) {
      if (!isObj(e) || !isObj(e.pack) || !isObj(e.pack.pack) || !isObj(e.checksum) || typeof e.importedAt !== 'string') throw bad('intrare de pachet incompletă');
      if (ids.has(e.pack.pack.id)) throw bad('pachet duplicat');
      ids.add(e.pack.pack.id);
      if ((await checksumOf(e.pack)).value !== e.checksum.value) throw bad(`suma de control nu se potrivește pentru ${e.pack.pack.id}`);
      const v = validatePack(e.pack, { mode: 'catalog', today: e.importedAt.slice(0, 10) });
      if (!v.ok) throw bad(`pachetul ${e.pack.pack.id} nu mai respectă contractul: ${v.errors[0].path} ${v.errors[0].msg}`);
    }
    return rec;
  }

  async read() { const rec = await this._get(KEY); return rec === undefined ? null : this.verifyRecord(rec); }
  async previousSummary() {
    const rec = await this._get(PREV_KEY);
    return isObj(rec) && Array.isArray(rec.packs) ? { revision: rec.revision, packs: rec.packs.map(p => ({ id: p.pack?.pack?.id, version: p.pack?.pack?.version })) } : null;
  }

  async plan(incoming) {
    const record = await this.read();
    const p = await planImport(record, incoming, { now: this.now, legacy: await this.legacyIds() });
    return { ...p, expectedRevision: record?.revision ?? 0, base: record };
  }

  _nextRecord(base, packs) { return { format: LIBRARY_FORMAT, libraryVersion: LIBRARY_VERSION, revision: (base?.revision ?? 0) + 1, savedAt: new Date(this.now()).toISOString(), packs }; }

  // One transaction: the previous record is kept next to the new one; revision check protects against another tab.
  async _write(expectedRevision, next, extra = []) {
    this._need();
    try {
      await this.backend.transact('rw', async t => {
        const cur = await t.get('packs', KEY);
        if ((cur?.revision ?? 0) !== expectedRevision) throw new StoreError('CONFLICT');
        if (cur !== undefined) await t.put('packs', PREV_KEY, cur);
        if (next === null) await t.delete('packs', KEY); else await t.put('packs', KEY, next);
        for (const [k, v] of extra) { if (v === undefined) await t.delete('packs', k); else await t.put('packs', k, v); }
      });
    } catch (e) { throw classifyError(e); }
    if (next !== null) {
      let back; try { back = await this._get(KEY); } catch { back = undefined; }
      if (!back || back.revision !== next.revision || back.packs.length !== next.packs.length) {
        throw new StoreError('WRITE_FAILED', 'Salvarea bibliotecii nu a putut fi confirmată prin recitire. Verifică biblioteca din Setări; copia anterioară este păstrată.');
      }
    }
  }

  async commit(plan) {
    if (plan.noop) return plan.report;
    const packs = [...(plan.base?.packs ?? []).filter(p => p.pack.pack.id !== plan.entry.packId), plan.entry].sort((a, b) => (a.packId < b.packId ? -1 : 1));
    await this._write(plan.expectedRevision, this._nextRecord(plan.base, packs));
    return plan.report;
  }
  async importPack(incoming) { return this.commit(await this.plan(incoming)); }

  async removePack(packId) {
    const rec = await this.read(); if (!rec) throw new StoreError('NOT_FOUND', 'Biblioteca v2 este goală.');
    const packs = rec.packs.filter(p => p.pack.pack.id !== packId);
    if (packs.length === rec.packs.length) throw new StoreError('NOT_FOUND', 'Pachetul nu este instalat.');
    await this._write(rec.revision, packs.length ? this._nextRecord(rec, packs) : null);
  }

  // Swaps current and previous (so a rollback can itself be undone). Both are verified before anything is written.
  async rollback() {
    const cur = await this._get(KEY), prev = await this._get(PREV_KEY);
    if (!isObj(prev)) throw new StoreError('NOT_FOUND', 'Nu există o copie anterioară a bibliotecii.');
    await this.verifyRecord(prev);
    const next = { ...prev, revision: (cur?.revision ?? 0) + 1, savedAt: new Date(this.now()).toISOString() };
    await this._write(cur?.revision ?? 0, next);
    return next;
  }

  // Replaces the whole record (used by "restore backup"); `legacy` optionally replaces the v1 catalog in the SAME transaction.
  async replaceRecord(record, { legacy, extra = [] } = {}) {
    const cur = await this._get(KEY);
    let next = null;
    if (record !== null) { await this.verifyRecord(record); next = { ...record, revision: (cur?.revision ?? 0) + 1, savedAt: new Date(this.now()).toISOString() }; }
    const more = [...(legacy === undefined ? [] : [['active', legacy === null ? undefined : legacy]]), ...extra];
    await this._write(cur?.revision ?? 0, next, more);
  }
  getRaw(key) { return this._get(key); }
}
