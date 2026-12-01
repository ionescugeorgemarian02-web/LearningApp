import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mapPublishedState, readPublished, legacyWithPublished, publishedNotice } from '../published.js';
import { ProgressStore, LEGACY_KEY } from '../store.js';
import { validateState } from '../core.js';
import { MemoryBackend } from './helpers/memory-backend.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/published-gh-pages.json', import.meta.url), 'utf8')).keys;
const seeded = () => { const lib = new MemoryBackend(); for (const [k, v] of Object.entries(fx)) lib.setRaw('packs', k, v); return lib; };
const noLs = () => ({ get: () => null, set() {} });
const lsWith = (map = {}) => ({ get: k => map[k] ?? null, set: (k, v) => { map[k] = v; }, map });

test('R9→ obiectivul de 10 minute al versiunii publicate este mapat la cea mai apropiată valoare permisă și starea devine validă', () => {
  assert.equal(fx.state.goal, 10);
  const m = mapPublishedState(fx.state);
  assert.equal(m.ok, true); assert.equal(m.state.goal, 15); assert.equal(m.goalAdjusted, true);
  assert.doesNotThrow(() => validateState(m.state));
  for (const [g, want] of [[15, 15], [16, 20], [45, 45], [60, 60], [1, 15]]) assert.equal(mapPublishedState({ ...fx.state, goal: g }).state.goal, want);
});

test('maparea preia TOT ce a scris versiunea publicată (nimic nu rămâne fără echivalent în starea v2)', () => {
  const m = mapPublishedState(fx.state, fx.learning);
  assert.equal(m.ok, true); assert.equal(m.partial, false); assert.equal(m.state.version, 2);
  for (const k of ['journal', 'sessions', 'completed', 'reviews', 'bookmarks', 'notes', 'missions', 'simulations', 'topics', 'recentLesson', 'onboardDone', 'diagnosticDone']) assert.deepEqual(m.state[k], fx.state[k], k);
  assert.equal(m.state.theme, 'aurora'); assert.deepEqual(m.state.legacyLearning, { questions: fx.learning.questions, cards: fx.learning.cards, checkpoints: {} });
  assert.deepEqual(m.state.attempts, []); assert.deepEqual(m.state.simulationRuns, []);
  assert.ok(m.carried.includes('note personale') && m.carried.includes('misiuni') && m.carried.includes('simulări'));
  assert.match(publishedNotice({ found: true, ok: true, carried: m.carried, left: [] }), /s-au preluat și/);
  const withCards = mapPublishedState(fx.state, { ...fx.learning, personalCards: { c1: { id: 'c1', front: 'Î?', back: 'R', review: null } } });
  assert.equal(withCards.state.personalCards.c1.back, 'R'); assert.ok(withCards.carried.includes('fișe personale'));
});

test('extras invalide (ex. notițe corupte): se preia progresul de bază, extrasele rămân în stocarea veche, cu mesaj', () => {
  const m = mapPublishedState({ ...fx.state, notes: { 'id rău!': 5 } }, fx.learning);
  assert.equal(m.ok, true); assert.equal(m.partial, true); assert.equal(m.state.completed.length, 1); assert.deepEqual(m.state.notes, {});
  assert.ok(m.left.includes('note personale')); assert.match(publishedNotice({ found: true, ok: true, carried: [], left: m.left }), /au rămas neatinse în stocarea veche/);
});

test('versiune mai nouă decât cea suportată: refuzată chiar dacă restul datelor sunt valide', () => {
  const m = mapPublishedState({ ...fx.state, version: 2 }); assert.equal(m.ok, false); assert.match(m.why, /mai nouă/);
  assert.equal(mapPublishedState({ ...fx.state, version: 1 }).ok, true);
});
test('date publicate invalide sau mai noi: nu se mapează, nu aruncă; motivul este raportat', () => {
  for (const bad of [null, 'x', 5, [], { version: 2 }, { ...fx.state, completed: [{ id: 'id rău!', at: 'x' }] }, { ...fx.state, theme: 'neon' }, { ...fx.state, journal: 'nu' }]) {
    const m = mapPublishedState(bad); assert.equal(m.ok, false, JSON.stringify(bad)); assert.ok(m.why);
  }
});

test('citirea din baza bibliotecii este doar-citire: nicio cheie nu se schimbă', async () => {
  const lib = seeded(), before = lib.snapshot();
  const p = await readPublished(lib);
  assert.equal(p.found, true); assert.equal(p.ok, true); assert.deepEqual(p.learning, fx.learning);
  assert.equal(lib.snapshot(), before);
  assert.equal((await readPublished(new MemoryBackend())).found, false);
  const off = new MemoryBackend(); off.available = false; assert.equal((await readPublished(off)).found, false);
  const broken = new MemoryBackend(); broken.failNext({ op: 'get', store: 'packs' }, new Error('x'), 5); assert.equal((await readPublished(broken)).found, false);
});

test('prima rulare după trecerea la acest cod: progresul publicat devine progres F2, originalul rămâne neatins', async () => {
  const lib = seeded(), libBefore = lib.snapshot(), progress = new MemoryBackend();
  const pub = await readPublished(lib);
  const store = new ProgressStore(progress, { legacy: legacyWithPublished(noLs(), pub) });
  const r = await store.open();
  assert.equal(r.status, 'ok'); assert.equal(r.state.version, 2); assert.equal(r.state.notes['lectie-1'], 'Notă personală despre lecție.'); assert.deepEqual(r.state.bookmarks, ['lectie-1']);
  assert.equal(r.state.completed.length, 1); assert.equal(r.state.journal[0].text, 'Reflecție din versiunea publicată.'); assert.equal(r.state.sessions.length, 2);
  assert.equal(r.state.reviews[0].step, 2); assert.equal(r.state.goal, 15);
  assert.match(r.notices.join(' '), /Progresul a fost mutat/);
  assert.equal(lib.snapshot(), libBefore, 'înregistrările versiunii publicate au fost modificate');
  assert.equal(progress.raw('state', 'current').revision, 1);
  // a doua pornire: se citește `current`, nu se migrează din nou
  const again = new ProgressStore(progress, { legacy: legacyWithPublished(lsWith({ [LEGACY_KEY]: null }), pub) });
  const r2 = await again.open(); assert.equal(r2.notices.length, 0); assert.equal(r2.state.completed.length, 1);
});

test('modificările ulterioare nu sunt suprascrise de datele publicate vechi la redeschidere', async () => {
  const lib = seeded(), progress = new MemoryBackend(), pub = await readPublished(lib), ls = lsWith();
  const mk = () => new ProgressStore(progress, { legacy: legacyWithPublished(ls, pub) });
  const s1 = mk(); await s1.open();
  await s1.update(s => ({ ...s, completed: [...s.completed, { id: 'lectie-2', at: '2026-12-02T10:00:00.000Z' }] }), { reason: 'test' });
  const s2 = mk(); const r = await s2.open();
  assert.equal(r.state.completed.length, 2, 'progresul nou a fost pierdut la redeschidere');
});

test('există deja progres F2: câștigă; datele publicate nu îl înlocuiesc', async () => {
  const progress = new MemoryBackend(), pub = await readPublished(seeded());
  const first = new ProgressStore(progress, { legacy: noLs() }); await first.open();
  await first.update(s => ({ ...s, goal: 60 }), { reason: 'x' });
  const r = await new ProgressStore(progress, { legacy: legacyWithPublished(noLs(), pub) }).open();
  assert.equal(r.state.goal, 60); assert.equal(r.state.completed.length, 0);
});

test('localStorage vechi (F2) are prioritate față de copia publicată', async () => {
  const pub = await readPublished(seeded());
  const f2 = { version: 1, theme: 'obsidian', goal: 45, journal: [], sessions: [], completed: [], reviews: [] };
  const r = await new ProgressStore(new MemoryBackend(), { legacy: legacyWithPublished(lsWith({ [LEGACY_KEY]: JSON.stringify(f2) }), pub) }).open();
  assert.equal(r.state.theme, 'obsidian');
});

test('date publicate ilizibile: aplicația pornește cu stare goală, fără blocare, cu avertisment; nimic nu se șterge', async () => {
  const lib = seeded(); lib.setRaw('packs', 'state', { ...fx.state, completed: 'stricat' }); const before = lib.snapshot();
  const pub = await readPublished(lib);
  assert.equal(pub.found, true); assert.equal(pub.ok, false); assert.match(publishedNotice(pub), /nu au putut fi citite.*neatinse/);
  const r = await new ProgressStore(new MemoryBackend(), { legacy: legacyWithPublished(noLs(), pub) }).open();
  assert.equal(r.status, 'ok'); assert.equal(r.state.completed.length, 0);
  assert.equal(lib.snapshot(), before);
});

test('scriere eșuată în timpul migrării: originalul rămâne, aplicația intră în recuperare, nu pierde nimic', async () => {
  const lib = seeded(), libBefore = lib.snapshot(), progress = new MemoryBackend(), pub = await readPublished(lib);
  progress.failNext({ op: 'put', store: 'state' }, Object.assign(new Error('q'), { name: 'QuotaExceededError' }), 1);
  const r = await new ProgressStore(progress, { legacy: legacyWithPublished(noLs(), pub) }).open();
  assert.equal(r.status, 'recovery'); assert.equal(r.recovery.reason, 'migration-failed');
  assert.equal(lib.snapshot(), libBefore);
});
