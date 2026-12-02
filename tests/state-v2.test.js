import test from 'node:test';
import assert from 'node:assert/strict';
import { blankState, validateState, migrateState1to2 } from '../core.js';
import { ProgressStore, LEGACY_KEY } from '../store.js';
import { parseBackupText, checksumOf, BACKUP_FORMAT } from '../backup.js';
import { MemoryBackend, domError } from './helpers/memory-backend.js';

const v1 = () => ({ version: 1, theme: 'aurora', goal: 45, journal: [{ id: 'j1', at: '2026-12-01T10:00:00.000Z', text: 'Reflecție' }], sessions: [{ at: '2026-12-01T10:00:00.000Z', seconds: 600 }],
  completed: [{ id: 'les.a', at: '2026-12-01T10:00:00.000Z' }], reviews: [{ id: 'crd.a', due: '2026-12-09T10:00:00.000Z', step: 2 }] });
const attempt = (o = {}) => ({ id: 'att1', itemId: 'itm.a', itemRev: 1, lessonId: 'les.a', lessonRev: 1, packId: 'pack.x', type: 'single-choice', at: '2026-12-02T10:00:00.000Z', result: 'correct', score: 1, response: { selected: ['a'] }, ...o });
const run = (o = {}) => ({ id: 'run1', simulationId: 'sim.a', simulationRev: 1, packId: 'pack.x', startedAt: '2026-12-02T10:00:00.000Z', updatedAt: '2026-12-02T10:00:00.000Z', status: 'in-progress', nodeId: 'start', vars: { trust: 1 }, path: [], endingNodeId: null, ...o });
const withState = o => ({ ...blankState(), ...o });
const bad = (o, re) => assert.throws(() => validateState(withState(o)), re || /./);

test('migrarea 1→2 este aditivă: datele F2 rămân identice, nu apare nicio încercare și nicio promovare', () => {
  const s = validateState(v1());
  assert.equal(s.version, 3);   // F4: 1→2→3, each step additive
  assert.deepEqual(s.diagnostics, []); assert.equal(s.dailyPlan, null);
  for (const k of ['theme', 'goal', 'journal', 'sessions', 'completed', 'reviews']) assert.deepEqual(s[k], v1()[k], k);
  assert.deepEqual(s.attempts, []); assert.deepEqual(s.simulationRuns, []); assert.deepEqual(s.notes, {}); assert.equal(s.legacyLearning, null);
  assert.deepEqual(migrateState1to2(v1()).completed, v1().completed);
  assert.equal(validateState(blankState()).version, 3);
  assert.equal(migrateState1to2(v1()).version, 2); assert.equal('diagnostics' in migrateState1to2(v1()), false);
});

test('stare v2 validă: încercări, parcurgeri de simulări, rev la lecții/misiuni, fișe și date păstrate', () => {
  const s = validateState(withState({ attempts: [attempt(), attempt({ id: 'att2', lessonId: null, packId: null, type: 'cloze', result: 'incorrect', score: 0, response: { answers: ['x'] }, durationSec: 12 })],
    simulationRuns: [run(), run({ id: 'run2', status: 'finished', endingNodeId: 'end-a', nodeId: 'end-a' })], completed: [{ id: 'les.a', at: '2026-12-01T10:00:00.000Z', rev: 3 }],
    missions: [{ id: 'mis.a', day: '2026-12-02', status: 'done', note: 'ok', rev: 2 }], personalCards: { c1: { id: 'c1', front: 'F', back: 'B', review: null } }, notes: { 'les.a': 'n' }, bookmarks: ['les.a'] }));
  assert.equal(s.attempts.length, 2); assert.equal(s.attempts[1].durationSec, 12); assert.equal(s.attempts[1].lessonRev, null); assert.equal(s.completed[0].rev, 3); assert.equal(s.simulationRuns[1].status, 'finished');
});

test('încercări invalide respinse (câte un câmp stricat)', () => {
  const cases = [{ itemRev: 0 }, { itemRev: 1.5 }, { itemId: 'id rău' }, { lessonRev: null }, { type: 'quiz' }, { result: 'passed' }, { score: 2 }, { score: -0.1 }, { at: 'ieri' }, { response: 'x' }, { response: [] }, { durationSec: -1 }, { id: '' }, { response: { t: 'x'.repeat(31000) } }];
  for (const c of cases) bad({ attempts: [attempt(c)] }, /Încercări invalide/);
  bad({ attempts: [attempt(), attempt()] }, /Încercări invalide/);       // id duplicat
  bad({ attempts: 'x' }, /Încercări invalide/);
  for (const ok of [{ result: 'self-assessed', score: null, type: 'rewrite', response: { text: 'x' } }, { lessonId: null, lessonRev: undefined }]) assert.doesNotThrow(() => validateState(withState({ attempts: [attempt(ok)] })), JSON.stringify(ok));
});

test('parcurgeri de simulări invalide respinse', () => {
  const cases = [{ status: 'x' }, { nodeId: 'NU' }, { vars: { a: 'x' } }, { vars: [] }, { path: [{ nodeId: 'a', choice: -1, at: '2026-12-02T10:00:00.000Z' }] }, { path: 'x' }, { simulationRev: 0 }, { endingNodeId: 'end' }, { status: 'finished', endingNodeId: null }, { updatedAt: 'x' }];
  for (const c of cases) bad({ simulationRuns: [run(c)] }, /Parcurgeri/);
  bad({ simulationRuns: [run(), run()] }, /Parcurgeri/);
});

test('versiune necunoscută (4) și forme de stare greșite respinse', () => {
  assert.throws(() => validateState({ ...blankState(), version: 4 }), /incompatibil/);
  for (const x of [null, 5, 'x', [], { version: 2 }]) assert.throws(() => validateState(x));
  bad({ completed: [{ id: 'a', at: '2026-12-01T10:00:00.000Z', rev: 0 }] }); bad({ notes: { 'id rău': 'x' } }); bad({ topics: ['Altceva'] }); bad({ missions: [{ id: 'm', day: 'azi', status: 'done', note: '' }] });
  bad({ personalCards: { c1: { id: 'altul', front: 'F', back: 'B', review: null } } }, /Fișe/); bad({ legacyLearning: { questions: 1 } });
});

// ---------------------------------------------------------------- în ProgressStore
const seedV1Envelope = async backend => {
  const old = new ProgressStore(backend, { stateVersion: 1, migrations: {}, validate: d => d, blank: () => v1() });
  await old.open(); await old.update(s => ({ ...s, goal: 60 }), { reason: 'x' }); return backend.raw('state', 'current');
};

test('plic existent v1 (F2): se migrează la 2, cu instantaneu «pre-migration» (versiunea 1), notificare, fără re-migrare, datele identice', async () => {
  const b = new MemoryBackend(), before = await seedV1Envelope(b);
  assert.equal(before.data.version, 1);
  const s = new ProgressStore(b, { legacy: { get: () => null, set() {} } }); const r = await s.open();
  assert.equal(r.status, 'ok'); assert.equal(r.state.version, 3); assert.equal(r.state.goal, 60); assert.deepEqual(r.state.journal, v1().journal);
  assert.equal(r.notices.length, 1);
  const snap = b.keys('snapshots').find(k => k.includes('pre-migration')); assert.ok(snap);
  assert.deepEqual(b.raw('snapshots', snap).env.data, before.data, 'copia originală diferă');
  assert.equal(b.raw('state', 'current').data.version, 3);
  assert.equal((await new ProgressStore(b, { legacy: { get: () => null, set() {} } }).open()).notices.length, 0);
});

test('migrare cu scriere eșuată: originalul v1 rămâne, aplicația intră în recuperare, nimic pierdut; după eliberarea spațiului migrarea reușește', async () => {
  const b = new MemoryBackend(), before = await seedV1Envelope(b);
  b.failNext({ op: 'put', store: 'state', key: 'current', mode: 'rw' }, domError('QuotaExceededError'), 1);
  const s = new ProgressStore(b, { legacy: { get: () => null, set() {} } }); const r = await s.open();
  assert.equal(r.status, 'recovery'); assert.equal(r.recovery.reason, 'migration-failed'); assert.deepEqual(b.raw('state', 'current'), before);
  const again = await new ProgressStore(b, { legacy: { get: () => null, set() {} } }).open(); assert.equal(again.status, 'ok'); assert.equal(again.state.version, 3);
});

test('copia veche din localStorage (v1, F2) se migrează la v2 la prima rulare', async () => {
  const ls = { [LEGACY_KEY]: JSON.stringify(v1()) };
  const r = await new ProgressStore(new MemoryBackend(), { legacy: { get: k => ls[k] ?? null, set: (k, v) => { ls[k] = v; } } }).open();
  assert.equal(r.status, 'ok'); assert.equal(r.state.version, 3); assert.equal(r.state.completed[0].id, 'les.a');
  assert.equal(ls[LEGACY_KEY], JSON.stringify(v1()), 'copia veche trebuie să rămână neatinsă');
});

test('stare mai nouă (versiunea 4) în plic: recuperare «newer-version», plicul rămâne neatins', async () => {
  const b = new MemoryBackend(), env = await seedV1Envelope(b), maker = new ProgressStore(b, {}), newer = await maker._makeEnvelope({ ...env.data, version: 4 }, env.revision + 1, 'x'); b.setRaw('state', 'current', newer);
  const r = await new ProgressStore(b, { legacy: { get: () => null, set() {} } }).open();
  assert.equal(r.status, 'recovery'); assert.equal(r.recovery.reason, 'newer-version'); assert.deepEqual(b.raw('state', 'current'), newer);
});

// ---------------------------------------------------------------- backup
const f2Backup = async () => { const data = v1(); return { format: BACKUP_FORMAT, backupVersion: 1, app: 'LearningApp', createdAt: '2026-12-01T10:00:00.000Z', contents: 'progress', summary: {}, checksum: await checksumOf(data), data }; };
test('backup F2 (progres v1, versiunea de backup 1) se citește și se ridică la v2; checksum-ul original rămâne valid', async () => {
  const doc = await f2Backup(); const p = await parseBackupText(JSON.stringify(doc));
  assert.equal(p.kind, 'backup'); assert.equal(p.data.version, 3); assert.equal(p.data.completed.length, 1); assert.equal(p.summary.completed, 1);
  const tampered = { ...doc, data: { ...doc.data, goal: 60 } }; await assert.rejects(parseBackupText(JSON.stringify(tampered)), e => e.code === 'CHECKSUM');
  const old = JSON.stringify(v1()); assert.equal((await parseBackupText(old)).data.version, 3);          // export vechi, fără format
});
test('restaurarea unui backup F2 într-un store v2 păstrează încercările?', async () => {
  const b = new MemoryBackend(), s = new ProgressStore(b, { legacy: { get: () => null, set() {} } }); await s.open();
  await s.update(st => ({ ...st, attempts: [attempt()] }), { reason: 'x' });
  const p = await parseBackupText(JSON.stringify(await f2Backup())); await s.restoreData(p.data);
  assert.equal(s.state.attempts.length, 0, 'backupul vechi nu are încercări');
  const snap = b.keys('snapshots').find(k => k.includes('pre-restore')); assert.equal(b.raw('snapshots', snap).env.data.attempts.length, 1, 'încercările dinainte se păstrează în copia automată');
});
