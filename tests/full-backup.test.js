import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseBackupText, buildBackup, buildFullBackup, checksumOf, BackupError } from '../backup.js';
import { LibraryStore, KEY } from '../library.js';
import { CatalogStore } from '../storage.js';
import { ProgressStore } from '../store.js';
import { collectLibrary, exportBackupFile, restoreFullBackup, checkFullBackup } from '../full-backup.js';
import { readPublished } from '../published.js';
import { blankState } from '../core.js';
import { MemoryBackend, domError } from './helpers/memory-backend.js';
import { pack1, otherPack } from './helpers/library-fixtures.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/published-gh-pages.json', import.meta.url), 'utf8')).keys;
const NOW = Date.parse('2026-12-02T10:00:00Z');
const v1cat = () => ({ version: 1, modules: [{ id: 'm1', title: 'Modul', description: 'D' }], sources: [{ id: 's1', title: 'T', author: 'A', license: 'CC-BY' }],
  lessons: [{ id: 'l1', moduleId: 'm1', title: 'L', minutes: 5, sections: [{ heading: 'H', text: 'Text' }], references: [{ sourceId: 's1', locator: 'p. 1' }], questions: [{ prompt: 'Q?', options: [{ text: 'a', correct: true, feedback: 'f' }, { text: 'b', correct: false, feedback: 'f' }] }] }], cards: [] });
const device = async ({ progress = true, v2 = true, v1 = true, published = true } = {}) => {
  const lb = new MemoryBackend(), pb = new MemoryBackend();
  const library = new LibraryStore(lb, { now: () => NOW }), catalogStore = new CatalogStore(lb), ps = new ProgressStore(pb, { legacy: { get: () => null, set() {} } });
  await ps.open();
  if (progress) await ps.update(s => ({ ...s, completed: [{ id: 'les.test-lesson', at: '2026-12-01T10:00:00.000Z' }], goal: 45 }), { reason: 't' });
  if (v2) { await library.importPack(pack1()); await library.importPack(otherPack('b')); }
  if (v1) await catalogStore.save(v1cat());
  if (published) for (const [k, v] of Object.entries(fx)) if (k !== 'active') lb.setRaw('packs', k, v);
  return { lb, pb, library, catalogStore, ps, published: published ? await readPublished(lb) : { found: false } };
};
const ctx = d => ({ progress: d.ps, library: d.library, catalogStore: d.catalogStore });
const fullDoc = async d => JSON.stringify(await exportBackupFile(d.ps.state, await collectLibrary(d)));

test('backup complet: progres + bibliotecă v2 + catalog v1 + date publicate; reîncărcat pe un dispozitiv gol, totul revine identic', async () => {
  const a = await device(), doc = JSON.parse(await fullDoc(a));
  assert.equal(doc.backupVersion, 2); assert.equal(doc.contents, 'progress+library'); assert.equal(doc.summary.library.packs, 2);
  const parsed = await parseBackupText(JSON.stringify(doc));
  assert.equal(parsed.kind, 'full-backup');
  const b = await device({ progress: false, v2: false, v1: false, published: false });
  await restoreFullBackup(parsed, ctx(b));
  assert.deepEqual((await b.library.read()).packs.map(p => p.pack), (await a.library.read()).packs.map(p => p.pack));
  assert.deepEqual(await b.catalogStore.read(), v1cat());
  assert.equal(b.ps.state.completed.length, 1); assert.equal(b.ps.state.goal, 45);
  assert.deepEqual(b.lb.raw('packs', 'state'), fx.state); assert.deepEqual(b.lb.raw('packs', 'learning'), fx.learning);
});

test('fără bibliotecă: se produce backupul F2 (versiunea 1), compatibil cu aplicațiile vechi', async () => {
  const d = await device({ v2: false, v1: false, published: false });
  const doc = await exportBackupFile(d.ps.state, await collectLibrary(d));
  assert.equal(doc.backupVersion, 1); assert.equal(doc.contents, 'progress');
  assert.equal((await parseBackupText(JSON.stringify(doc))).kind, 'backup');
});

test('compatibilitate F2: un backup F2 existent se citește neschimbat; un backup F3B în aplicația F2 ar fi refuzat clar (versiune)', async () => {
  const f2 = await buildBackup({ ...blankState(), theme: 'aurora' }, NOW);
  assert.equal(f2.backupVersion, 1); assert.equal((await parseBackupText(JSON.stringify(f2))).kind, 'backup');
  const full = await buildFullBackup(blankState(), { v2: null, v1: null, published: null }, NOW);
  // regula veche (F2): backupVersion > 1 => NEWER_VERSION
  assert.ok(full.backupVersion > 1);
});

test('backup complet deteriorat: sumă de control, secțiune lipsă sau trunchiată, bibliotecă invalidă cu sumă de control „reparată”', async () => {
  const a = await device(), doc = JSON.parse(await fullDoc(a));
  const rejects = async (mut, code) => { const d = structuredClone(doc); mut(d); await assert.rejects(parseBackupText(JSON.stringify(d)), e => e instanceof BackupError && e.code === code, code); };
  await rejects(d => { d.library.v2.packs[0].pack.lessons[0].title = 'altul'; }, 'CHECKSUM');
  await rejects(d => { delete d.library; }, 'INCOMPLETE');
  await rejects(d => { d.library = null; }, 'INCOMPLETE');
  await rejects(d => { delete d.library.v1; }, 'CHECKSUM');
  await assert.rejects(parseBackupText(JSON.stringify(doc).slice(0, 5000)), e => e.code === 'NOT_JSON');
  // atacator/greșeală: biblioteca modificată și suma de control recalculată: verificarea structurală o prinde
  const tampered = structuredClone(doc); tampered.library.v2.packs[0].pack.lessons[0].title = 'altul';
  tampered.checksum = await checksumOf({ data: tampered.data, library: tampered.library });
  const parsed = await parseBackupText(JSON.stringify(tampered));
  const b = await device({ progress: false, v2: false, v1: false, published: false }); const before = b.lb.snapshot(), pbefore = b.pb.snapshot();
  await assert.rejects(restoreFullBackup(parsed, ctx(b)), e => e instanceof BackupError && /nu este validă/.test(e.message) && /Nu s-a modificat nimic/.test(e.message));
  assert.equal(b.lb.snapshot(), before); assert.equal(b.pb.snapshot(), pbefore);
});

test('restaurare: eșec la bibliotecă (cotă) = nici progresul, nici biblioteca nu se schimbă', async () => {
  const a = await device(), parsed = await parseBackupText(await fullDoc(a));
  const b = await device({ progress: true, v2: false, v1: true, published: false }); const lb = b.lb.snapshot(), pb = b.pb.snapshot();
  b.lb.failNext({ op: 'put', store: 'packs', key: KEY }, domError('QuotaExceededError'), 1);
  await assert.rejects(restoreFullBackup(parsed, ctx(b)), e => e.code === 'QUOTA');
  assert.equal(b.lb.snapshot(), lb); assert.equal(b.pb.snapshot(), pb);
});

test('restaurare: eșec la progres = biblioteca (v2 și v1) revine exact la starea dinainte', async () => {
  const a = await device(), parsed = await parseBackupText(await fullDoc(a));
  const b = await device({ progress: true, v2: false, v1: true, published: false });
  await b.library.importPack(otherPack('z'));
  const libBefore = JSON.stringify((await b.library.read()).packs.map(p => p.pack)), v1Before = JSON.stringify(await b.catalogStore.read());
  b.pb.failNext({ op: 'put', store: 'state' }, domError('QuotaExceededError'), 1);
  await assert.rejects(restoreFullBackup(parsed, ctx(b)), e => e.code === 'QUOTA' && /readusă la starea anterioară/.test(e.message));
  assert.equal(JSON.stringify((await b.library.read()).packs.map(p => p.pack)), libBefore);
  assert.equal(JSON.stringify(await b.catalogStore.read()), v1Before);
});

test('datele versiunii publicate nu sunt suprascrise la restaurare dacă există deja', async () => {
  const a = await device(), parsed = await parseBackupText(await fullDoc(a));
  const b = await device({ progress: true, v2: false, v1: false, published: true });
  const own = { ...fx.state, notes: { 'lectie-1': 'notă mai nouă' } }; b.lb.setRaw('packs', 'state', own);
  await restoreFullBackup(parsed, ctx(b));
  assert.deepEqual(b.lb.raw('packs', 'state'), own);
});

test('bibliotecă stocată coruptă: exportul complet refuză (nu salvează date deteriorate); exportul doar al progresului rămâne posibil', async () => {
  const a = await device(); const rec = a.lb.raw('packs', KEY); rec.packs[0].pack.lessons[0].title = 'x'; a.lb.setRaw('packs', KEY, rec);
  await assert.rejects(collectLibrary(a), e => e.code === 'LIBRARY_INVALID' && /doar progresul/.test(e.message));
  const f2 = await buildBackup(a.ps.state, NOW); assert.equal(f2.backupVersion, 1);
});

test('checkFullBackup descrie conținutul', async () => {
  const a = await device(), parsed = await parseBackupText(await fullDoc(a));
  const lines = await checkFullBackup(parsed, a);
  assert.ok(lines.some(l => /2 pachete v2/.test(l)) && lines.some(l => /catalog v1/.test(l)) && lines.some(l => /versiunea publicată/.test(l)));
});
