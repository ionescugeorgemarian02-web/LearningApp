import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnosticItems, diagnosticStatus, startDiagnostic, withDiagnosticAttempt, withDiagnosticFinished, diagnosticReport } from '../diagnostic.js';
import { competencyMastery, allMastery, moduleAvailability } from '../mastery.js';
import { validateState } from '../core.js';
import { T0, day, item, openItem, lesson, module, competency, makeIndex, att, stateWith } from './helpers/engine-fixtures.js';

const D = ['itm.d1', 'itm.d2', 'itm.d3'].map(id => item(id, { purpose: 'diagnostic' })).concat(item('itm.d4', { purpose: 'diagnostic', competencyIds: ['cmp.b'] }));
const MOD = module('mod.a', { competencyIds: ['cmp.a', 'cmp.b'], lessonIds: ['les.a', 'les.b'], diagnosticItemIds: ['itm.d1', 'itm.d2', 'itm.d3', 'itm.d4', 'itm.open', 'itm.absent'] });
const index = (o = {}) => makeIndex({ items: [...D, item('itm.p1'), item('itm.p2', { competencyIds: ['cmp.b'] }), openItem('itm.open', { purpose: 'diagnostic' })], modules: [MOD, module('mod.b', { competencyIds: ['cmp.c'], prerequisiteIds: ['mod.a'] })],
  lessons: [lesson('les.a', 'mod.a', ['itm.p1']), lesson('les.b', 'mod.a', ['itm.p2'])], competencies: [competency('cmp.a'), competency('cmp.b'), competency('cmp.c')], ...o });
const answer = (s, rec, itemId, result, at) => withDiagnosticAttempt(s, rec.id, att(itemId, at, result));

test('folosește numai itemii de diagnostic validați ai modulului; fără itemi scriși, fără itemi inventați sau absenți', () => {
  assert.deepEqual(diagnosticItems(index(), MOD).map(i => i.id), ['itm.d1', 'itm.d2', 'itm.d3', 'itm.d4']);
  assert.equal(diagnosticStatus(stateWith(), index(), module('mod.x')).available, false);
  assert.throws(() => startDiagnostic(module('mod.x'), []), /nu are itemi/);
});

test('desfășurare: încercarea și legătura cu diagnosticul se scriu împreună; reluarea continuă de unde a rămas; starea trece validarea', () => {
  const idx = index(), rec = startDiagnostic(MOD, diagnosticItems(idx, MOD), T0, 'dg.1');
  let s = stateWith({ diagnostics: [rec] });
  s = answer(s, rec, 'itm.d1', 'correct', T0 + 1000);
  s = validateState(s);
  const st = diagnosticStatus(s, idx, MOD);
  assert.equal(st.record.id, 'dg.1'); assert.deepEqual(st.pending, ['itm.d2', 'itm.d3', 'itm.d4']); assert.equal(st.finished, false);
  assert.equal(s.attempts[0].lessonId, null); assert.equal(s.attempts[0].itemRev, 1, 'revizia exactă se păstrează');
  assert.throws(() => withDiagnosticAttempt(s, 'dg.1', att('itm.p1', T0)), /nu face parte/);
  assert.throws(() => withDiagnosticAttempt(s, 'dg.1', att('itm.d2', T0, 'correct', { lessonId: 'les.a', lessonRev: 1 })), /nu aparțin unei lecții/);
  const fin = withDiagnosticFinished(s, 'dg.1', T0 + 5000);
  assert.throws(() => withDiagnosticAttempt(fin, 'dg.1', att('itm.d2', T0)), /nu mai este în desfășurare/);
  assert.equal(diagnosticStatus(validateState(fin), idx, MOD).finished, true);
});

test('raport: competențe cu dovezi suficiente separate de cele fără; lecții de recuperare recomandate; avertisment pentru diagnostic scurt', () => {
  const idx = index(), rec = startDiagnostic(MOD, diagnosticItems(idx, MOD), T0, 'dg.1');
  let s = stateWith({ diagnostics: [rec] });
  s = answer(s, rec, 'itm.d1', 'correct', T0); s = answer(s, rec, 'itm.d2', 'incorrect', T0); s = answer(s, rec, 'itm.d3', 'incorrect', T0); s = answer(s, rec, 'itm.d4', 'correct', T0);
  s = withDiagnosticFinished(s, 'dg.1', T0 + 1);
  const r = diagnosticReport(s, idx, MOD, s.diagnostics[0]);
  const a = r.competencies.find(c => c.competencyId === 'cmp.a'), b = r.competencies.find(c => c.competencyId === 'cmp.b');
  assert.equal(a.sufficient, true); assert.equal(a.correct, 1); assert.equal(a.answered, 3); assert.deepEqual(a.recommended.map(l => l.id), ['les.a']);
  assert.equal(b.sufficient, false); assert.equal(b.ratio, null, 'fără dovezi suficiente nu se afișează procent'); assert.deepEqual(b.recommended.map(l => l.id), ['les.b']);
  assert.match(r.notes.join(' '), /nu deblochează module/); assert.match(r.notes.join(' '), /4 itemi \(recomandat: cel puțin 8\)/);
});

test('diagnosticul nu permite saltul peste conținut: chiar perfect, nu dă stăpânire și nu deblochează modulul următor', () => {
  const idx = index(), rec = startDiagnostic(MOD, diagnosticItems(idx, MOD), T0, 'dg.1');
  let s = stateWith({ diagnostics: [rec] });
  for (const d of D) s = answer(s, rec, d.id, 'correct', T0);
  const m = competencyMastery(s, idx, 'cmp.a', day(1));
  assert.notEqual(m.status, 'mastered'); assert.equal(m.counts.diagnostic, 3); assert.equal(m.counts.retention, 0);
  assert.equal(moduleAvailability(idx, allMastery(s, idx, day(1))).get('mod.b').available, false);
});

test('diagnostice separate pe module și pe revizii: un diagnostic al reviziei vechi nu ține locul celui curent', () => {
  const idx = index(), rec = startDiagnostic(MOD, diagnosticItems(idx, MOD), T0, 'dg.old');
  const s = withDiagnosticFinished(stateWith({ diagnostics: [rec] }), 'dg.old', T0);
  const revised = { ...MOD, rev: 2 };
  const st = diagnosticStatus(s, idx, revised);
  assert.equal(st.record, null); assert.equal(st.outdated, 1); assert.equal(st.pending.length, 4);
  assert.equal(diagnosticStatus(s, idx, module('mod.b')).record, null, 'alt modul nu vede diagnosticul');
  assert.match(diagnosticReport(s, idx, revised, s.diagnostics[0]).notes.join(' '), /revizuit după acest diagnostic/);
});
