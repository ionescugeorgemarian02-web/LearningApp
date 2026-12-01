import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeItem, selfAssess, responseProblem, buildAttempt, shuffledIndices, normAnswer, clozeParts, startRun, choose, resumable, replay, nodeOf, isAutoGraded, isOpen, AUTO_TYPES } from '../exercises.js';
import { validatePack } from '../tools/content/contract.mjs';
import { validateState, blankState } from '../core.js';
import { packAllTypes } from './helpers/library-fixtures.js';
import { OPTS } from './helpers/approve.js';

const pack = packAllTypes(), item = id => pack.items.find(i => i.id === id), rubric = pack.rubrics[0], sim = pack.simulations[0], lesson = { ...pack.lessons[0], packId: pack.pack.id };

test('pachetul cu toate tipurile de itemi este valid în modul catalog (nu inventăm tipuri sau câmpuri)', () => {
  const r = validatePack(pack, OPTS); assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.deepEqual([...new Set(pack.items.map(i => i.type))].sort(), ['cloze', 'error-spotting', 'matching', 'multi-choice', 'open-response', 'ordering', 'rewrite', 'single-choice']);
  assert.ok(AUTO_TYPES.every(t => pack.items.some(i => i.type === t)));
});

test('răspuns unic: corect / greșit / incomplet / variantă necunoscută', () => {
  const it = item('itm.test-single');
  assert.deepEqual(gradeItem(it, { selected: ['a'] }).result, 'correct'); assert.equal(gradeItem(it, { selected: ['a'] }).score, 1);
  const w = gradeItem(it, { selected: ['b'] }); assert.equal(w.result, 'incorrect'); assert.equal(w.score, 0);
  assert.match(responseProblem(it, { selected: [] }), /Alege/); assert.match(responseProblem(it, { selected: ['a', 'b'] }), /Alege/);
  assert.throws(() => gradeItem(it, { selected: ['zz'] }), /necunoscută/); assert.throws(() => gradeItem(it, { selected: [] }));
  assert.throws(() => gradeItem(it, null)); assert.throws(() => gradeItem(it, 'a'));
});

test('răspuns multiplu și identificarea erorilor: set exact; punctaj parțial nu înseamnă corect', () => {
  for (const id of ['itm.test-multi', 'itm.test-error']) {
    const it = item(id);
    assert.equal(gradeItem(it, { selected: ['c', 'a'] }).result, 'correct');
    const part = gradeItem(it, { selected: ['a'] }); assert.equal(part.result, 'incorrect'); assert.equal(part.score, 0.5); assert.deepEqual(part.detail.missed, ['c']);
    const extra = gradeItem(it, { selected: ['a', 'c', 'b'] }); assert.equal(extra.result, 'incorrect'); assert.deepEqual(extra.detail.extra, ['b']); assert.equal(extra.score, 0.5);
    assert.equal(gradeItem(it, { selected: ['b'] }).score, 0);
    assert.throws(() => gradeItem(it, { selected: ['a', 'a'] }), /repetată/);
  }
});

test('ordonare: ordinea exactă; fracție de poziții corecte; permutări invalide respinse', () => {
  const it = item('itm.test-order');
  assert.equal(gradeItem(it, { order: [0, 1, 2] }).result, 'correct');
  const g = gradeItem(it, { order: [0, 2, 1] }); assert.equal(g.result, 'incorrect'); assert.ok(Math.abs(g.score - 1 / 3) < 1e-9);
  for (const bad of [[0, 1], [0, 1, 1], [0, 1, 5], [0, 1, -1], [0, 1, 1.5]]) assert.throws(() => gradeItem(it, { order: bad }), /Ordonează|Ordine/);
});

test('potrivire: perechi corecte; duplicate sau în afara intervalului respinse', () => {
  const it = item('itm.test-match');
  assert.equal(gradeItem(it, { pairs: [[0, 0], [1, 1], [2, 2]] }).result, 'correct');
  const g = gradeItem(it, { pairs: [[0, 1], [1, 0], [2, 2]] }); assert.equal(g.result, 'incorrect'); assert.ok(Math.abs(g.score - 1 / 3) < 1e-9);
  for (const bad of [[[0, 0], [0, 1], [2, 2]], [[0, 0], [1, 0], [2, 2]], [[0, 0], [1, 1], [2, 9]], [[0, 0], [1, 1], 'x']]) assert.throws(() => gradeItem(it, { pairs: bad }), /Potrivire|Potrivește/);
  assert.match(responseProblem(it, { pairs: [[0, 0]] }), /Potrivește/);
});

test('completare: variante acceptate, diacritice ignorate, majuscule și spații; gol lipsă = incomplet', () => {
  const it = item('itm.test-cloze');
  assert.equal(gradeItem(it, { answers: ['Târgoviște', 'Iași'] }).result, 'correct');
  assert.equal(gradeItem(it, { answers: ['  targoviste ', 'IASI'] }).result, 'correct');
  const g = gradeItem(it, { answers: ['Târgoviște', 'Cluj'] }); assert.equal(g.result, 'incorrect'); assert.equal(g.score, 0.5); assert.deepEqual(g.detail.blanks, [true, false]);
  assert.match(responseProblem(it, { answers: ['x'] }), /Completează/); assert.match(responseProblem(it, { answers: ['x', ' '] }), /Completează/);
  assert.equal(normAnswer('Ș ț  Î'), 's t i'); assert.deepEqual(clozeParts('a {{1}} b {{2}}'), [{ text: 'a ' }, { blank: 0 }, { text: ' b ' }, { blank: 1 }]);
});

test('răspunsuri deschise și reformulări: niciodată evaluate automat; doar autoevaluare ghidată cu rubrică', () => {
  for (const id of ['itm.test-rewrite', 'itm.test-open']) {
    const it = item(id); assert.equal(isAutoGraded(it), false); assert.equal(isOpen(it), true);
    assert.throws(() => gradeItem(it, { text: 'ceva foarte bun' }), /nu se evaluează automat/);
    assert.throws(() => selfAssess(it, rubric, '', [2]), /Scrie/); assert.throws(() => selfAssess(it, rubric, 'x'.repeat(10001), [2]), /Scrie/);
    assert.throws(() => selfAssess(it, rubric, 'text', []), /fiecare criteriu/); assert.throws(() => selfAssess(it, rubric, 'text', [1]), /nivel/); assert.throws(() => selfAssess(it, rubric, 'text', [2, 2]), /fiecare criteriu/);
    const ok = selfAssess(it, rubric, ' Răspunsul meu ', [2]); assert.equal(ok.result, 'self-assessed'); assert.equal(ok.score, 1); assert.equal(ok.response.text, 'Răspunsul meu');
    assert.deepEqual(ok.response.rubric, { rubricId: 'rub.test-rubric', rubricRev: 1, scores: [2] });
    assert.equal(selfAssess(it, rubric, 'text', [0]).score, 0);
  }
  assert.throws(() => selfAssess(item('itm.test-single'), rubric, 'text', [2]), /doar pentru/);
  assert.equal(selfAssess(item('itm.test-open'), { id: 'r', rev: 1, criteria: [{ levels: [{ score: 1 }, { score: 4 }] }, { levels: [{ score: 0 }, { score: 2 }] }] }, 't', [1, 2]).score, 3 / 6);
});

test('încercarea păstrează itemul, lecția, reviziile, momentul și este validă în starea v2 (toate tipurile)', () => {
  const now = Date.parse('2026-12-02T10:00:00Z'); const attempts = [];
  const responses = { 'itm.test-single': { selected: ['a'] }, 'itm.test-multi': { selected: ['a', 'c'] }, 'itm.test-error': { selected: ['a'] }, 'itm.test-order': { order: [2, 1, 0] }, 'itm.test-match': { pairs: [[0, 0], [1, 1], [2, 2]] }, 'itm.test-cloze': { answers: ['x', 'y'] } };
  for (const [id, r] of Object.entries(responses)) attempts.push(buildAttempt({ item: item(id), lesson, response: r, graded: gradeItem(item(id), r), now, durationSec: 9 }));
  const o = selfAssess(item('itm.test-open'), rubric, 'Text', [2]); attempts.push(buildAttempt({ item: item('itm.test-open'), lesson, response: o.response, graded: o, now }));
  for (const a of attempts) { assert.equal(a.lessonId, 'les.test-lesson'); assert.equal(a.lessonRev, lesson.rev); assert.equal(a.itemRev, 1); assert.equal(a.packId, 'pack.test-fixture'); assert.equal(a.at, '2026-12-02T10:00:00.000Z'); }
  assert.equal(new Set(attempts.map(a => a.id)).size, attempts.length);
  const s = validateState({ ...blankState(), attempts }); assert.equal(s.attempts.length, 7); assert.equal(s.attempts[6].result, 'self-assessed');
  const standalone = buildAttempt({ item: item('itm.test-single'), response: { selected: ['a'] }, graded: { result: 'correct', score: 1 }, now }); assert.equal(standalone.lessonId, null);
  assert.doesNotThrow(() => validateState({ ...blankState(), attempts: [standalone] }));
});

test('amestecarea: permutare validă, fără identitate când se cere', () => {
  for (let n = 2; n < 7; n++) for (let k = 0; k < 20; k++) { const a = shuffledIndices(n, Math.random, true); assert.deepEqual([...a].sort(), Array.from({ length: n }, (_, i) => i)); assert.notDeepEqual(a, Array.from({ length: n }, (_, i) => i)); }
  assert.deepEqual(shuffledIndices(1), [0]); assert.notDeepEqual(shuffledIndices(3, () => 0.999999, true), [0, 1, 2]);
});

// ---------------------------------------------------------------- simulări
test('simulare: pornire, alegere, efecte, final; fiecare pas este înregistrat', () => {
  let r = startRun(sim, { packId: 'pack.x', now: 1000, id: 'run-a' });
  assert.equal(r.status, 'in-progress'); assert.equal(r.nodeId, 'start'); assert.deepEqual(r.vars, { trust: 0 }); assert.equal(r.simulationRev, 1);
  assert.equal(nodeOf(sim, r).choices.length, 2);
  r = choose(sim, r, 0, 2000); assert.equal(r.status, 'finished'); assert.equal(r.endingNodeId, 'end-a'); assert.deepEqual(r.vars, { trust: 1 }); assert.deepEqual(r.path.map(p => [p.nodeId, p.choice]), [['start', 0]]);
  assert.throws(() => choose(sim, r, 0), /încheiată/);
  const other = choose(sim, startRun(sim), 1); assert.equal(other.endingNodeId, 'end-b'); assert.deepEqual(other.vars, { trust: -1 });
  assert.doesNotThrow(() => validateState({ ...blankState(), simulationRuns: [r, other] }));
});

test('simulare: alegere invalidă, nod lipsă, efect cu variabilă necunoscută, graf neinițializat', () => {
  const r = startRun(sim);
  for (const bad of [-1, 2, 1.5, '0', null, undefined]) assert.throws(() => choose(sim, r, bad), /invalid/);
  const broken = structuredClone(sim); broken.nodes[0].choices[0].next = 'nu-exista'; assert.throws(() => choose(broken, startRun(broken), 0), /inexistent/);
  const fx = structuredClone(sim); fx.nodes[0].choices[0].effects = { altceva: 1 }; assert.throws(() => choose(fx, startRun(fx), 0), /necunoscută/);
  assert.throws(() => startRun({ ...sim, startNodeId: 'nu' }), /nod de start/);
  const term = structuredClone(sim); term.startNodeId = 'end-a'; assert.equal(startRun(term).status, 'finished');
});

test('reluarea simulării: o parcurgere întreruptă continuă exact de unde a rămas; după modificarea reviziei nu mai poate continua, dar rămâne ca istoric', () => {
  const deep = structuredClone(sim); deep.nodes.splice(1, 0, { id: 'mid', text: 'Mijloc.', choices: [{ text: 'x', next: 'end-a', effects: { trust: 2 }, feedback: 'f' }, { text: 'y', next: 'end-b', feedback: 'f' }] });
  deep.nodes[0].choices[0].next = 'mid';
  let r = startRun(deep); r = choose(deep, r, 0); assert.equal(r.status, 'in-progress'); assert.equal(r.nodeId, 'mid'); assert.equal(resumable(deep, r), true);
  const saved = JSON.parse(JSON.stringify(r)); assert.equal(replay(deep, saved).ok, true);          // „închide aplicația”, apoi citește din stocare
  const done = choose(deep, saved, 0); assert.equal(done.status, 'finished'); assert.deepEqual(done.vars, { trust: 3 }); assert.equal(done.path.length, 2);
  const newer = { ...deep, rev: 2 }; assert.equal(resumable(newer, saved), false); assert.throws(() => choose(newer, saved, 0), /s-a modificat/);
  assert.equal(resumable(deep, done), false); assert.equal(resumable(null, saved), false);
  const tampered = { ...saved, vars: { trust: 99 } }; assert.equal(replay(deep, tampered).ok, false);
  const wrongPath = { ...saved, path: [{ nodeId: 'end-a', choice: 0, at: saved.path[0].at }] }; assert.equal(replay(deep, wrongPath).ok, false);
});
