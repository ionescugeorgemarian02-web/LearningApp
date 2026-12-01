import test from 'node:test';
import assert from 'node:assert/strict';
import { itemStatus, lessonStatus, competencyPractice, RETENTION_GAP_MS } from '../pedagogy.js';
import { projectPacks } from '../catalog-view.js';
import { gradeItem, buildAttempt, selfAssess } from '../exercises.js';
import { blankState, validateState } from '../core.js';
import { packAllTypes } from './helpers/library-fixtures.js';

const pack = packAllTypes(), { catalog, index } = projectPacks([pack]);
const lesson = index.lessons.get('les.test-lesson'), item = id => index.items.get(id);
const T0 = Date.parse('2026-12-02T10:00:00Z');
const right = { 'itm.test-single': { selected: ['a'] }, 'itm.test-multi': { selected: ['a', 'c'] }, 'itm.test-error': { selected: ['a', 'c'] }, 'itm.test-order': { order: [0, 1, 2] }, 'itm.test-match': { pairs: [[0, 0], [1, 1], [2, 2]] }, 'itm.test-cloze': { answers: ['Târgoviște', 'Iași'] } };
const wrong = { 'itm.test-single': { selected: ['b'] }, 'itm.test-multi': { selected: ['b'] }, 'itm.test-error': { selected: ['b'] }, 'itm.test-order': { order: [2, 1, 0] }, 'itm.test-match': { pairs: [[0, 1], [1, 0], [2, 2]] }, 'itm.test-cloze': { answers: ['x', 'y'] } };
let n = 0;
const att = (id, resp, at = T0, over = {}) => { const it = { ...item(id), ...(over.itemRev ? { rev: over.itemRev } : {}) }; const l = { ...lesson, ...(over.lessonRev ? { rev: over.lessonRev } : {}) }; return { ...buildAttempt({ item: it, lesson: l, response: resp, graded: gradeItem(item(id), resp), now: at, id: 'a' + n++ }) }; };
const st = (attempts = [], extra = {}) => validateState({ ...blankState(), attempts, ...extra });
const ids = Object.keys(right);

test('proiecția expune itemii, lecția, modulul și entitățile cerute de motor (fără a inventa câmpuri)', () => {
  assert.equal(index.items.size, 8); assert.equal(index.lessons.get('les.test-lesson').rev, 1); assert.equal(index.modules.get('mod.test-module').masteryThreshold, 0.8);
  assert.deepEqual(catalog.lessons[0].itemIds.length, 8); assert.equal(catalog.lessons[0].missionId, 'mis.test-mission'); assert.equal(index.simulations.size, 1);
});

test('lecție parcursă NU înseamnă încercat, corect, promovat, reținut sau competență exersată', () => {
  const s = st([], { completed: [{ id: 'les.test-lesson', at: '2026-12-02T10:00:00.000Z', rev: 1 }] }), ls = lessonStatus(s, index, lesson);
  assert.equal(ls.completed, true); assert.equal(ls.items.attempted, 0); assert.equal(ls.items.correct, 0); assert.equal(ls.assessmentPassed, false); assert.equal(ls.retention, false);
  assert.equal(competencyPractice(s, index).size, 0);
  assert.equal(itemStatus(s, item('itm.test-single'), lesson).attempted, false);
});

test('exercițiu încercat ≠ răspuns corect: o încercare greșită este «încercat», nu «corect»', () => {
  const s = st([att('itm.test-single', wrong['itm.test-single'])]); const i = itemStatus(s, item('itm.test-single'), lesson);
  assert.equal(i.attempted, true); assert.equal(i.correct, false); assert.equal(lessonStatus(s, index, lesson).items.attempted, 1);
});

test('răspuns corect = ultima încercare la revizia curentă; o încercare ulterioară greșită îl anulează', () => {
  const ok = att('itm.test-single', right['itm.test-single'], T0), bad = att('itm.test-single', wrong['itm.test-single'], T0 + 1000);
  assert.equal(itemStatus(st([ok]), item('itm.test-single'), lesson).correct, true);
  assert.equal(itemStatus(st([ok, bad]), item('itm.test-single'), lesson).correct, false);
  assert.equal(itemStatus(st([bad, { ...ok, id: 'z', at: new Date(T0 + 5000).toISOString() }]), item('itm.test-single'), lesson).correct, true);
});

test('itemii deschise nu sunt niciodată «corecți», nici măcar cu punctaj maxim la autoevaluare', () => {
  const o = selfAssess(item('itm.test-open'), index.rubrics.get('rub.test-rubric'), 'Text', [2]);
  const a = buildAttempt({ item: item('itm.test-open'), lesson, response: o.response, graded: o, now: T0, id: 'o1' }); const i = itemStatus(st([a]), item('itm.test-open'), lesson);
  assert.equal(i.correct, false); assert.equal(i.selfAssessed, true); assert.equal(i.lastScore, 1); assert.equal(i.retention, false);
  const ls = lessonStatus(st([a]), index, lesson); assert.equal(ls.items.selfAssessed, 1); assert.equal(ls.assessmentPassed, false);
});

test('evaluare promovată: toți itemii automați încercați la reviziile curente, prag atins; altfel nu', () => {
  const all = ids.map(id => att(id, right[id])); assert.equal(lessonStatus(st(all), index, lesson).assessmentPassed, true);
  assert.equal(lessonStatus(st(all.slice(0, 5)), index, lesson).assessmentPassed, false, 'un item neîncercat');
  const oneWrong = ids.map((id, k) => att(id, k === 0 ? wrong[id] : right[id])); assert.equal(lessonStatus(st(oneWrong), index, lesson).assessmentPassed, true, '5/6 ≥ 0,8');
  const twoWrong = ids.map((id, k) => att(id, k < 2 ? wrong[id] : right[id])); assert.equal(lessonStatus(st(twoWrong), index, lesson).assessmentPassed, false, '4/6 < 0,8');
  assert.equal(lessonStatus(st(all), index, lesson).threshold, 0.8);
});

test('lecție modificată: încercările la revizii vechi NU transferă promovarea, dar rămân în istoric', () => {
  const old = ids.map(id => att(id, right[id], T0, { lessonRev: 1 })); const s = st(old);
  assert.equal(lessonStatus(s, index, lesson).assessmentPassed, true);
  const bumped = { ...lesson, rev: 2 }, ls = lessonStatus(s, index, bumped);
  assert.equal(ls.assessmentPassed, false); assert.equal(ls.items.correct, 0); assert.equal(ls.staleAttempts, 6); assert.equal(ls.items.attempted, 6, 'istoricul rămâne vizibil');
  const idxItem = { ...index, items: new Map([...index.items].map(([k, v]) => [k, k === 'itm.test-single' ? { ...v, rev: 2 } : v])) };
  const l2 = lessonStatus(s, idxItem, lesson); assert.equal(l2.assessmentPassed, false); assert.equal(l2.staleAttempts, 1);
  const redo = [...old, ...ids.map(id => att(id, right[id], T0 + 10_000, { lessonRev: 2 }))]; assert.equal(lessonStatus(st(redo), index, bumped).assessmentPassed, true);
});

test('lecție parcursă la o revizie veche: marcată «revizuită după parcurgere», fără a pierde bifa', () => {
  const s = st([], { completed: [{ id: 'les.test-lesson', at: '2026-12-02T10:00:00.000Z', rev: 1 }, ] }); assert.equal(lessonStatus(s, index, { ...lesson, rev: 2 }).revisedSinceCompleted, true);
  assert.equal(lessonStatus(s, index, { ...lesson, rev: 2 }).completed, true); assert.equal(lessonStatus(s, index, lesson).revisedSinceCompleted, false);
  assert.equal(lessonStatus(st([], { completed: [{ id: 'les.test-lesson', at: '2026-12-02T10:00:00.000Z' }] }), index, { ...lesson, rev: 2 }).revisedSinceCompleted, false, 'rev necunoscut (date vechi): fără afirmații');
});

test('retenție: corect la ≥ 24 h după prima încercare; un singur moment sau reluare imediată nu contează', () => {
  const id = 'itm.test-single', first = att(id, wrong[id], T0), same = att(id, right[id], T0 + 3600_000), next = att(id, right[id], T0 + RETENTION_GAP_MS);
  assert.equal(itemStatus(st([first, same]), item(id), lesson).retention, false); assert.equal(itemStatus(st([first, next]), item(id), lesson).retention, true);
  assert.equal(itemStatus(st([att(id, right[id], T0)]), item(id), lesson).retention, false);
  assert.equal(itemStatus(st([first, { ...next, id: 'n2', itemRev: 2 }]), item(id), lesson).retention, false, 'altă revizie a itemului');
  const all = ids.flatMap(i => [att(i, right[i], T0), att(i, right[i], T0 + RETENTION_GAP_MS)]); assert.equal(lessonStatus(st(all), index, lesson).retention, true);
  assert.equal(lessonStatus(st(ids.map(i => att(i, right[i], T0))), index, lesson).retention, false);
});

test('competență exersată: numără activități (încercări, simulări încheiate, misiuni făcute); lecția parcursă nu contribuie; nu există câmp de «dobândit»', () => {
  const run = { id: 'r1', simulationId: 'sim.test-sim', simulationRev: 1, packId: 'pack.test-fixture', startedAt: '2026-12-02T10:00:00.000Z', updatedAt: '2026-12-02T10:05:00.000Z', status: 'finished', nodeId: 'end-a', vars: { trust: 1 }, path: [{ nodeId: 'start', choice: 0, at: '2026-12-02T10:05:00.000Z' }], endingNodeId: 'end-a' };
  const inprog = { ...run, id: 'r2', status: 'in-progress', nodeId: 'start', path: [], endingNodeId: null, vars: { trust: 0 } };
  const s = st([att('itm.test-single', right['itm.test-single']), att('itm.test-order', wrong['itm.test-order'])], { simulationRuns: [run, inprog], missions: [{ id: 'mis.test-mission', day: '2026-12-02', status: 'done', note: '' }, { id: 'mis.test-mission', day: '2026-12-03', status: 'skipped', note: '' }], completed: [{ id: 'les.test-lesson', at: '2026-12-02T10:00:00.000Z' }] });
  const c = competencyPractice(s, index).get('cmp.test-competency');
  assert.deepEqual({ a: c.attempts, ok: c.correctAttempts, sim: c.simulations, mis: c.missions }, { a: 2, ok: 1, sim: 1, mis: 1 });
  assert.deepEqual(Object.keys(c).sort(), ['attempts', 'correctAttempts', 'lastAt', 'missions', 'selfAssessed', 'simulations']);
  assert.equal(competencyPractice(st([], { completed: s.completed }), index).size, 0);
});

test('promovarea cere cel puțin 2 itemi automați, iar itemii de transfer automați trebuie să fie corecți', () => {
  const one = { ...lesson, itemIds: ['itm.test-single'] };
  assert.equal(lessonStatus(st([att('itm.test-single', right['itm.test-single'])]), index, one).assessmentPassed, false, 'un singur item nu poate promova');
  const idx = { ...index, items: new Map([...index.items].map(([k, v]) => [k, k === 'itm.test-order' ? { ...v, purpose: 'transfer' } : v])) };
  const failTransfer = ids.map(id => att(id, id === 'itm.test-order' ? wrong[id] : right[id]));       // 5/6 ≥ 0,8, dar transferul e greșit
  assert.equal(lessonStatus(st(failTransfer), idx, lesson).assessmentPassed, false); assert.equal(lessonStatus(st(failTransfer), index, lesson).assessmentPassed, true);
});
test('o încercare înregistrată (greșit) ca «corect» pe un item deschis nu produce «răspuns corect»; retenția cere un răspuns corect, nu doar o nouă încercare', () => {
  const o = selfAssess(item('itm.test-open'), index.rubrics.get('rub.test-rubric'), 'Text', [2]);
  const forged = { ...buildAttempt({ item: item('itm.test-open'), lesson, response: o.response, graded: o, now: T0, id: 'f1' }), result: 'correct', score: 1 };
  assert.equal(itemStatus({ ...blankState(), attempts: [forged] }, item('itm.test-open'), lesson).correct, false);
  const id = 'itm.test-single'; assert.equal(itemStatus(st([att(id, right[id], T0), att(id, wrong[id], T0 + RETENTION_GAP_MS)]), item(id), lesson).retention, false);
});
