import test from 'node:test';
import assert from 'node:assert/strict';
import { competencyMastery, allMastery, evaluate, competencyEvidence, moduleAvailability, MASTERY, STATUS_LABEL } from '../mastery.js';
import { buildContext } from '../scheduler.js';
import { T0, DAY, day, item, openItem, lesson, module, competency, makeIndex, att, selfAtt, stateWith } from './helpers/engine-fixtures.js';

const P = ['itm.p1', 'itm.p2', 'itm.p3'].map(id => item(id)), TR = item('itm.tr', { purpose: 'transfer' }), OPEN = openItem('itm.open');
const baseIndex = (o = {}) => makeIndex({ items: [...P, TR, OPEN], modules: [module('mod.a', { lessonIds: ['les.a'] })], competencies: [competency('cmp.a')], lessons: [lesson('les.a', 'mod.a', ['itm.p1', 'itm.p2', 'itm.p3', 'itm.tr', 'itm.open'])], ...o });
// Reaches every criterion at day 2: 6 valid, 2 retention (p1, p2 on day 2), 1 transfer, mean 1.
const masteredAttempts = () => [att('itm.p1', T0), att('itm.p2', T0), att('itm.p3', T0), att('itm.tr', T0), att('itm.p1', day(2)), att('itm.p2', day(2))];
const M = (attempts, now, index = baseIndex(), extra = {}) => competencyMastery(stateWith({ attempts, ...extra }), index, 'cmp.a', now);

test('dovezi insuficiente: sub 6 încercări valide nu se afișează niciun procent și nu se folosește „nestăpânit”', () => {
  const r = M([att('itm.p1', T0), att('itm.p2', T0), att('itm.tr', T0)], day(1));
  assert.equal(r.status, 'insufficient-evidence'); assert.equal(r.label, 'Dovezi insuficiente'); assert.equal(r.mean, null);
  assert.match(r.reasons[0], /3 din minimum 6/);
  assert.ok(!Object.values(STATUS_LABEL).some(l => /nestăpânit|expert|dobândit/i.test(l)));
});

test('prag îndeplinit: 6 valide, 2 retenție, 1 transfer, medie ≥ prag → stăpânit, cu explicația calculului', () => {
  const r = M(masteredAttempts(), day(2, 1));
  assert.equal(r.status, 'mastered'); assert.equal(r.label, 'Stăpânit');
  assert.deepEqual([r.counts.valid, r.counts.retention, r.counts.transfer], [6, 2, 1]); assert.equal(r.threshold, 0.8); assert.equal(r.mean, 1);
  assert.equal(r.masteredAt, day(2));
});

test('prag neîndeplinit: criteriile de volum sunt atinse, dar media ponderată este sub pragul modulului → în curs', () => {
  const atts = [...masteredAttempts(), att('itm.p3', day(2), 'incorrect'), att('itm.p1', day(3), 'incorrect'), att('itm.p2', day(3), 'incorrect')];
  const r = M(atts, day(3, 1));
  assert.equal(r.status, 'in-progress'); assert.ok(r.mean < 0.8); assert.ok(r.reasons.some(x => /sub pragul de 80%/.test(x)));
  const lenient = M(atts, day(3, 1), baseIndex({ modules: [module('mod.a', { masteryThreshold: 0.5 })] }));
  assert.equal(lenient.threshold, 0.5); assert.equal(lenient.status, 'mastered', 'pragul vine din modul');
});

test('retenție lipsă: totul în aceeași zi (fără nicio recuperare întârziată) nu poate da stăpânire', () => {
  const many = [...[...P, TR].map(i => att(i.id, T0)), att('itm.p4', T0), att('itm.p5', T0), att('itm.p1', T0 + 1000)];
  const idx = baseIndex({ items: [...P, TR, item('itm.p4'), item('itm.p5')] });
  const r = M(many, T0 + 3600000, idx);
  assert.equal(r.counts.valid, 6); assert.equal(r.counts.retention, 0); assert.equal(r.status, 'in-progress');
  assert.ok(r.reasons.some(x => /0 din 2 dovezi de retenție/.test(x)));
});

test('transfer lipsă: fără răspuns corect la un item de transfer → în curs; fără item de transfer automat în bibliotecă → explicat', () => {
  const atts = masteredAttempts().filter(a => a.itemId !== 'itm.tr').concat(att('itm.p3', day(2)));
  const r = M(atts, day(2, 1)); assert.equal(r.status, 'in-progress'); assert.ok(r.reasons.some(x => /0 din 1 dovezi de transfer/.test(x)));
  const noTr = M(atts, day(2, 1), baseIndex({ items: [...P, OPEN] }));
  assert.equal(noTr.hasTransferItem, false); assert.ok(noTr.reasons.some(x => /nu are încă un exercițiu de transfer/.test(x)));
});

test('încercări la revizii vechi: rămân în istoric, dar nu promovează competența la revizia curentă', () => {
  const idx = baseIndex({ items: [...P.map(i => ({ ...i, rev: 2 })), { ...TR, rev: 2 }, OPEN] });
  const r = M(masteredAttempts(), day(2, 1), idx);
  assert.equal(r.status, 'insufficient-evidence'); assert.equal(r.counts.valid, 0);
});

test('autoevaluarea contribuie cel mult 25% la scorul ponderat, se raportează separat și nu poate da singură stăpânire', () => {
  const ev = [];
  for (let i = 0; i < 6; i++) ev.push({ itemId: 'a' + i, t: T0, weight: 1, auto: true, score: 0.5, kind: 'sameDay', correct: false, retention: false, transfer: false });
  for (let i = 0; i < 10; i++) ev.push({ itemId: 's' + i, t: T0, weight: 1, auto: false, score: 1, kind: 'sameDay', correct: false, retention: false, transfer: false });
  const e = evaluate(ev, 0.8, T0);
  assert.ok(Math.abs(e.mean - 0.625) < 1e-9, String(e.mean)); assert.ok(Math.abs(e.selfShare - 0.25) < 1e-9); assert.equal(e.counts.selfAssessed, 10); assert.equal(e.counts.valid, 6);
  const few = evaluate(ev.slice(0, 7), 0.8, T0); assert.ok(few.selfShare < 0.25, 'sub plafon, autoevaluarea are ponderea ei normală');
  const onlySelf = M(Array.from({ length: 12 }, (_, i) => selfAtt('itm.open', day(i * 2), 1)), day(30));
  assert.equal(onlySelf.status, 'insufficient-evidence'); assert.equal(onlySelf.counts.retention, 0); assert.equal(onlySelf.counts.transfer, 0); assert.ok(onlySelf.counts.selfAssessed > 0);
});

test('dovezi întârziate (≥ 1 zi) cântăresc 1,5, cele din aceeași zi 0,5, transferul 2, diagnosticul 1', () => {
  const diagAtt = att('itm.p3', day(3));
  const ctx = buildContext(stateWith({ attempts: [att('itm.p1', T0), att('itm.p1', day(2)), att('itm.tr', T0), att('itm.p3', T0), diagAtt], diagnostics: [{ id: 'dg', moduleId: 'mod.a', moduleRev: 1, packId: null, startedAt: new Date(day(3)).toISOString(), finishedAt: null, itemIds: ['itm.p3'], attemptIds: [diagAtt.id] }] }), baseIndex());
  const ev = competencyEvidence(ctx, 'cmp.a'), w = id => ev.filter(e => e.attemptId === id)[0];
  const kinds = ev.map(e => [e.itemId, e.kind, e.weight]);
  assert.deepEqual(kinds.filter(k => k[0] === 'itm.p1'), [['itm.p1', 'sameDay', 0.5], ['itm.p1', 'delayed', 1.5]]);
  assert.deepEqual(kinds.find(k => k[0] === 'itm.tr'), ['itm.tr', 'transfer', 2]);
  assert.equal(w(diagAtt.id).kind, 'diagnostic'); assert.equal(w(diagAtt.id).weight, 1); assert.equal(w(diagAtt.id).retention, false, 'un răspuns de diagnostic nu e dovadă de retenție');
  assert.equal(MASTERY.weights.delayed, 1.5);
});

test('recență: ponderea se înjumătățește la 30 de zile (eșecuri vechi contează mai puțin decât succesele recente)', () => {
  const ev = [{ itemId: 'a', t: T0, weight: 1, auto: true, score: 0 }, { itemId: 'b', t: day(30), weight: 1, auto: true, score: 1 }];
  const e = evaluate(ev, 0.8, day(30)); assert.ok(Math.abs(e.mean - 2 / 3) < 1e-9, String(e.mean));
  assert.ok(Math.abs(evaluate(ev, 0.8, day(90)).mean - 2 / 3) < 1e-9, 'raportul rămâne, ponderile scad împreună');
});

test('consolidare: stăpânirea reconfirmată prin dovezi noi la ≥ 14 zile după atingerea ei; mai devreme rămâne „stăpânit”', () => {
  const early = M([...masteredAttempts(), att('itm.p3', day(10))], day(10, 1));
  assert.equal(early.status, 'mastered'); assert.ok(early.reasons.some(x => /consolidarea cere dovezi noi/.test(x)));
  const late = M([...masteredAttempts(), att('itm.p3', day(17))], day(17, 1));
  assert.equal(late.status, 'consolidated'); assert.equal(late.label, 'Consolidat'); assert.equal(late.masteredAt, day(2));
  const noNew = M(masteredAttempts(), day(40)); assert.equal(noNew.status, 'mastered', 'trecerea timpului singură nu consolidează');
});

test('încercări repetate pe același item: maximum o dovadă pe zi și cel mult 3 zile per item — repetarea nu umflă stăpânirea', () => {
  const sameDay = Array.from({ length: 20 }, (_, i) => att('itm.p1', T0 + i * 60000));
  assert.equal(M(sameDay, T0 + DAY / 2).counts.valid, 1);
  const fiftyDays = Array.from({ length: 50 }, (_, i) => att('itm.p1', day(i)));
  const r = M([...fiftyDays, att('itm.tr', day(49))], day(50));
  assert.equal(r.counts.valid, 4); assert.equal(r.status, 'insufficient-evidence', '50 de repetări ale aceluiași item nu dau stăpânire');
});

test('allMastery acoperă toate competențele instalate; cele fără activitate au „Dovezi insuficiente”', () => {
  const idx = baseIndex({ competencies: [competency('cmp.a'), competency('cmp.b')] });
  const all = allMastery(stateWith({ attempts: masteredAttempts() }), idx, day(2, 1));
  assert.equal(all.get('cmp.a').status, 'mastered'); assert.equal(all.get('cmp.b').status, 'insufficient-evidence');
});

// ---------------------------------------------------------------- deblocare
const mods = (...ms) => makeIndex({ modules: ms, competencies: [competency('cmp.a'), competency('cmp.b'), competency('cmp.c'), competency('cmp.d', { prerequisiteIds: ['cmp.a', 'cmp.zzz'] })] });
const st = statuses => new Map(Object.entries(statuses).map(([k, s]) => [k, { status: s, label: STATUS_LABEL[s] }]));

test('modul fără prerechizite: disponibil', () => {
  const av = moduleAvailability(mods(module('mod.a')), new Map());
  assert.equal(av.get('mod.a').available, true); assert.match(av.get('mod.a').explanation, /nu are prerechizite/);
});

test('modul cu prerechizite neîndeplinite: blocat, cu explicația competențelor lipsă și starea lor', () => {
  const idx = mods(module('mod.a'), module('mod.b', { competencyIds: ['cmp.b'], prerequisiteIds: ['mod.a'] }));
  for (const s of ['insufficient-evidence', 'in-progress']) {
    const b = moduleAvailability(idx, st({ 'cmp.a': s })).get('mod.b');
    assert.equal(b.available, false); assert.equal(b.missing[0].competencyId, 'cmp.a'); assert.match(b.explanation, new RegExp('Competența cmp.a \\(' + STATUS_LABEL[s]));
  }
});

test('modul deblocat: competențele modulului prealabil stăpânite sau consolidate', () => {
  const idx = mods(module('mod.a'), module('mod.b', { competencyIds: ['cmp.b'], prerequisiteIds: ['mod.a'] }));
  for (const s of ['mastered', 'consolidated']) assert.equal(moduleAvailability(idx, st({ 'cmp.a': s })).get('mod.b').available, true);
});

test('prerechizite revizuite: când itemii competenței prealabile sunt revizuiți, dovezile vechi nu mai deblochează', () => {
  const B = module('mod.b', { competencyIds: ['cmp.b'], prerequisiteIds: ['mod.a'] }), A = module('mod.a', { lessonIds: ['les.a'] });
  const idx1 = baseIndex({ modules: [A, B], competencies: [competency('cmp.a'), competency('cmp.b')] });
  const s = stateWith({ attempts: masteredAttempts() });
  assert.equal(moduleAvailability(idx1, allMastery(s, idx1, day(3))).get('mod.b').available, true);
  const idx2 = baseIndex({ modules: [A, B], competencies: [competency('cmp.a'), competency('cmp.b')], items: [...P.map(i => ({ ...i, rev: 2 })), TR, OPEN] });
  const b2 = moduleAvailability(idx2, allMastery(s, idx2, day(3))).get('mod.b');
  assert.equal(b2.available, false); assert.equal(b2.missing[0].status, 'insufficient-evidence');
});

test('graf invalid: ciclu, modul prealabil lipsă, prerechizit de competență nepredat (neverificabil, nu blochează)', () => {
  const cyc = moduleAvailability(mods(module('mod.x', { competencyIds: ['cmp.b'], prerequisiteIds: ['mod.y'] }), module('mod.y', { competencyIds: ['cmp.c'], prerequisiteIds: ['mod.x'] })), st({ 'cmp.b': 'mastered', 'cmp.c': 'mastered' }));
  for (const id of ['mod.x', 'mod.y']) { assert.equal(cyc.get(id).available, false, id); assert.match(cyc.get(id).explanation, /circulară/); }
  const lost = moduleAvailability(mods(module('mod.b', { prerequisiteIds: ['mod.absent'] })), new Map()).get('mod.b');
  assert.equal(lost.available, false); assert.match(lost.explanation, /nu este instalat/);
  const idx = mods(module('mod.a'), module('mod.d', { competencyIds: ['cmp.d'] }));
  const d = moduleAvailability(idx, new Map()).get('mod.d');
  assert.equal(d.available, false, 'cmp.a este predată de mod.a, deci este prerechizit real'); assert.deepEqual(d.unverifiable, ['cmp.zzz']);
  assert.equal(moduleAvailability(idx, st({ 'cmp.a': 'mastered' })).get('mod.d').available, true, 'prerechizitul nepredat nu blochează');
  const viaComp = mods(module('mod.p', { competencyIds: ['cmp.d'] }), module('mod.q', { competencyIds: ['cmp.a'], prerequisiteIds: ['mod.p'] }));
  assert.match(moduleAvailability(viaComp, new Map()).get('mod.p').explanation, /circulară/, 'ciclu prin prerechizite de competență');
});

test('citirea sau bifarea lecțiilor nu deblochează nimic', () => {
  const B = module('mod.b', { competencyIds: ['cmp.b'], prerequisiteIds: ['mod.a'] }), A = module('mod.a', { lessonIds: ['les.a'] });
  const idx = baseIndex({ modules: [A, B], competencies: [competency('cmp.a'), competency('cmp.b')] });
  const s = stateWith({ completed: [{ id: 'les.a', at: new Date(T0).toISOString(), rev: 1 }] });
  assert.equal(moduleAvailability(idx, allMastery(s, idx, day(5))).get('mod.b').available, false);
});
