// F4: progress state v3 = v2 + per-module diagnostic records + the composed daily plan. Additive migration only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { blankState, validateState, migrateState2to3, STATE_VERSION } from '../core.js';
import { ProgressStore } from '../store.js';
import { parseBackupText, checksumOf, canonicalJSON, sha256Hex, BACKUP_FORMAT, buildFullBackup } from '../backup.js';
import { MemoryBackend, domError } from './helpers/memory-backend.js';

const at = '2026-12-02T10:00:00.000Z';
const attempt = (o = {}) => ({ id: 'att1', itemId: 'itm.a', itemRev: 1, lessonId: 'les.a', lessonRev: 1, packId: 'pack.x', type: 'single-choice', at, result: 'correct', score: 1, response: { selected: ['a'] }, ...o });
// A realistic F3C (v2) state: attempts, simulation runs, notes, cards, missions.
const v2 = () => { const b = blankState(); delete b.diagnostics; delete b.dailyPlan; return { ...b, version: 2, goal: 45,
  attempts: [attempt(), attempt({ id: 'att2', result: 'incorrect', score: 0, at: '2026-12-03T10:00:00.000Z' }), attempt({ id: 'att3', itemRev: 2, lessonRev: 2 })],
  simulationRuns: [{ id: 'run1', simulationId: 'sim.a', simulationRev: 1, packId: 'pack.x', startedAt: at, updatedAt: at, status: 'in-progress', nodeId: 'start', vars: { t: 1 }, path: [], endingNodeId: null }],
  completed: [{ id: 'les.a', at, rev: 1 }], notes: { 'les.a': 'notă' }, bookmarks: ['les.a'], missions: [{ id: 'mis.a', day: '2026-12-02', status: 'done', note: '', rev: 1 }],
  personalCards: { c1: { id: 'c1', front: 'F', back: 'B', review: null } }, reviews: [{ id: 'crd.a', due: at, step: 1 }] }; };
const diag = (o = {}) => ({ id: 'dg1', moduleId: 'mod.a', moduleRev: 1, packId: 'pack.x', startedAt: at, finishedAt: null, itemIds: ['itm.a', 'itm.b'], attemptIds: ['att1'], ...o });
const plan = (o = {}) => ({ day: '2026-12-02', goal: 30, createdAt: at, entries: [{ kind: 'review', refId: 'itm.a', lessonId: 'les.a', minutes: 1.5, reason: 'Scadent azi.' }], ...o });
const withV3 = o => ({ ...blankState(), attempts: [attempt()], ...o });

test('migrarea 2→3 este strict aditivă: toate încercările, reviziile și datele rămân identice; nu se acordă nimic', () => {
  const before = v2(), s = validateState(before);
  assert.equal(STATE_VERSION, 3); assert.equal(s.version, 3);
  for (const k of ['attempts', 'simulationRuns', 'completed', 'notes', 'bookmarks', 'missions', 'personalCards', 'reviews', 'goal']) assert.deepEqual(s[k], before[k], k);
  assert.deepEqual(s.diagnostics, []); assert.equal(s.dailyPlan, null);
  assert.deepEqual(migrateState2to3(before).attempts, before.attempts);
  assert.equal(s.attempts.find(a => a.id === 'att3').itemRev, 2, 'revizia exactă a încercării se păstrează');
});

test('diagnostice valide se păstrează; cele incoerente sunt respinse (încercare inexistentă, duplicate, revizie greșită)', () => {
  const s = validateState(withV3({ diagnostics: [diag(), diag({ id: 'dg2', finishedAt: at, attemptIds: [] })] }));
  assert.equal(s.diagnostics.length, 2); assert.deepEqual(s.diagnostics[0].attemptIds, ['att1']);
  for (const bad of [{ attemptIds: ['att-lipsă'] }, { attemptIds: ['att1', 'att1'] }, { itemIds: [] }, { moduleRev: 0 }, { finishedAt: 'ieri' }, { itemIds: ['itm.a', 'itm.a'] }, { moduleId: 'id rău' }])
    assert.throws(() => validateState(withV3({ diagnostics: [diag(bad)] })), /Diagnostice invalide/, JSON.stringify(bad));
  assert.throws(() => validateState(withV3({ diagnostics: [diag(), diag()] })), /Diagnostice invalide/);
});

test('planul zilnic: valid se păstrează; tip necunoscut, durată invalidă sau intrări duplicate sunt respinse', () => {
  assert.deepEqual(validateState(withV3({ dailyPlan: plan() })).dailyPlan, plan());
  for (const bad of [{ day: '2-12-2026' }, { goal: 25 }, { entries: [{ kind: 'quiz', refId: 'a', lessonId: null, minutes: 1, reason: 'x' }] }, { entries: [{ kind: 'new', refId: 'a', lessonId: null, minutes: 0, reason: 'x' }] },
    { entries: [{ kind: 'new', refId: 'a', lessonId: null, minutes: 1, reason: '' }] }, { entries: [plan().entries[0], plan().entries[0]] }])
    assert.throws(() => validateState(withV3({ dailyPlan: plan(bad) })), /Planul zilnic/, JSON.stringify(bad));
});

// ---------------------------------------------------------------- ProgressStore
const seedV2Envelope = async backend => {
  const old = new ProgressStore(backend, { stateVersion: 2, migrations: {}, validate: d => d, blank: () => v2() });
  await old.open(); await old.update(s => ({ ...s, goal: 60 }), { reason: 'x' }); return backend.raw('state', 'current');
};
const noLegacy = { get: () => null, set() {} };

test('plic F3C (v2) existent: se migrează la 3 cu instantaneu «pre-migration» identic cu originalul; încercările rămân toate', async () => {
  const b = new MemoryBackend(), before = await seedV2Envelope(b);
  const r = await new ProgressStore(b, { legacy: noLegacy }).open();
  assert.equal(r.status, 'ok'); assert.equal(r.state.version, 3); assert.equal(r.state.goal, 60);
  assert.deepEqual(r.state.attempts, v2().attempts); assert.deepEqual(r.state.diagnostics, []);
  const snap = b.keys('snapshots').find(k => k.includes('pre-migration')); assert.ok(snap);
  assert.deepEqual(b.raw('snapshots', snap).env.data, before.data);
  assert.equal(b.raw('state', 'current').data.version, 3, 'migrarea este verificată prin recitire și scrisă');
});

test('migrare 2→3 eșuată la scriere: originalul v2 rămâne neatins, recuperare; la a doua pornire reușește', async () => {
  const b = new MemoryBackend(), before = await seedV2Envelope(b);
  b.failNext({ op: 'put', store: 'state', key: 'current', mode: 'rw' }, domError('QuotaExceededError'), 1);
  const r = await new ProgressStore(b, { legacy: noLegacy }).open();
  assert.equal(r.status, 'recovery'); assert.equal(r.recovery.reason, 'migration-failed'); assert.deepEqual(b.raw('state', 'current'), before);
  const again = await new ProgressStore(b, { legacy: noLegacy }).open(); assert.equal(again.status, 'ok'); assert.deepEqual(again.state.attempts, v2().attempts);
});

test('migrare cu funcție defectă: datele originale rămân, nimic nu se scrie', async () => {
  const b = new MemoryBackend(), before = await seedV2Envelope(b);
  const r = await new ProgressStore(b, { legacy: noLegacy, migrations: { 2: () => { throw new Error('boom'); } } }).open();
  assert.equal(r.status, 'recovery'); assert.deepEqual(b.raw('state', 'current'), before);
});

// ---------------------------------------------------------------- backup
const fullDoc = async (data, library = { v2: null, v1: null, published: null }) => ({ format: BACKUP_FORMAT, backupVersion: 2, app: 'LearningApp', createdAt: at, contents: 'progress+library', summary: {}, checksum: await checksumOf({ data, library }), data, library });

test('backup complet F3C (date v2) se restaurează în v3 fără pierderi: toate încercările și parcurgerile', async () => {
  const p = await parseBackupText(JSON.stringify(await fullDoc(v2())));
  assert.equal(p.kind, 'full-backup'); assert.equal(p.data.version, 3);
  assert.deepEqual(p.data.attempts, v2().attempts); assert.deepEqual(p.data.simulationRuns, v2().simulationRuns); assert.deepEqual(p.data.personalCards, v2().personalCards);
});

test('backup v3 cu diagnostice și plan: exportul și citirea înapoi păstrează câmpurile F4; checksum modificat este respins', async () => {
  const s = validateState(withV3({ diagnostics: [diag()], dailyPlan: plan() }));
  const doc = await buildFullBackup(s, { v2: null, v1: null, published: null });
  const back = await parseBackupText(JSON.stringify(doc));
  assert.deepEqual(back.data.diagnostics, s.diagnostics); assert.deepEqual(back.data.dailyPlan, s.dailyPlan);
  const tampered = structuredClone(doc); tampered.data.diagnostics[0].finishedAt = at;
  await assert.rejects(parseBackupText(JSON.stringify(tampered)), e => e.code === 'CHECKSUM');
  const future = structuredClone(doc); future.data.version = 4; future.checksum.value = await sha256Hex(canonicalJSON({ data: future.data, library: future.library }));
  await assert.rejects(parseBackupText(JSON.stringify(future)), e => e.code === 'NEWER_VERSION');
});
