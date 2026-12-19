import test from 'node:test';
import assert from 'node:assert/strict';
import { composeSession, sessionProgress, planIsCurrent, storedPlan, SESSION, itemMinutes } from '../session.js';
import { allMastery, moduleAvailability } from '../mastery.js';
import { validateState } from '../core.js';
import { T0, DAY, day, iso, item, openItem, lesson, module, competency, makeIndex, att, stateWith } from './helpers/engine-fixtures.js';

const its = [item('itm.i1'), item('itm.i2'), item('itm.i3'), item('itm.t1', { purpose: 'transfer' }), openItem('itm.e1', { competencyIds: ['cmp.e'] }), item('itm.i4'), item('itm.i5'), item('itm.i6'), item('itm.i7', { competencyIds: ['cmp.b'] })];
const L1 = lesson('les.1', 'mod.a', ['itm.i1', 'itm.i2', 'itm.i3', 'itm.t1', 'itm.e1'], { missionId: 'mis.1', simulationIds: ['sim.1'] }), L2 = lesson('les.2', 'mod.a', ['itm.i4', 'itm.i5', 'itm.i6']), L3 = lesson('les.3', 'mod.b', ['itm.i7']);
const idx = (o = {}) => makeIndex({ items: its, lessons: [L1, L2, L3], modules: [module('mod.a', { competencyIds: ['cmp.a', 'cmp.e'], lessonIds: ['les.1', 'les.2'] }), module('mod.b', { title: 'Modulul avansat', competencyIds: ['cmp.b'], prerequisiteIds: ['mod.a'], lessonIds: ['les.3'] })],
  competencies: [competency('cmp.a'), competency('cmp.b'), competency('cmp.e', { domain: 'eloquence' })], missions: [{ id: 'mis.1', rev: 1, title: 'Misiune', competencyIds: ['cmp.a'] }], simulations: [{ id: 'sim.1', rev: 1, title: 'Sim', competencyIds: ['cmp.a'] }], ...o });
const compose = (state, now = day(10), goal = 30, index = idx(), cards = []) => composeSession({ state, index, now, goal, cards, availability: moduleAvailability(index, allMastery(state, index, now)) });
const kinds = s => s.entries.map(e => e.kind + ':' + e.refId);
const done = id => ({ id, at: iso(T0), rev: 1 });

test('catalog gol: sesiune goală, explicată; nimic demonstrativ', () => {
  const s = compose(stateWith(), day(1), 30, makeIndex());
  assert.equal(s.empty, true); assert.deepEqual(s.entries, []); assert.match(s.notes[0], /nu conține lecții/);
});

test('sesiune cu elemente noi: lecția nouă, apoi itemii ei, aplicare (transfer), misiune opțională; ordinea pedagogică', () => {
  const s = compose(stateWith());
  assert.deepEqual(kinds(s).slice(0, 5), ['lesson:les.1', 'new:itm.i1', 'new:itm.i2', 'new:itm.i3', 'lesson:les.2']);
  assert.ok(kinds(s).includes('transfer:itm.t1')); assert.equal(kinds(s).at(-1), 'mission:mis.1');
  assert.ok(!kinds(s).some(k => k.includes('itm.i7')), 'modulul blocat nu aduce conținut nou');
  assert.ok(!kinds(s).includes('eloquence:itm.e1'), 'elocvența cere o lecție deja parcursă');
  const order = { review: 1, card: 1, lesson: 2, new: 2, transfer: 3, simulation: 3, eloquence: 4, mission: 5 };
  for (let i = 1; i < s.entries.length; i++) assert.ok(order[s.entries[i].kind] >= order[s.entries[i - 1].kind], kinds(s).join());
  assert.ok(s.estimated <= 30);
});

test('sesiune cu recapitulări: itemii scadenți vin primii; itemii rezolvați corect și programați în viitor nu se repetă', () => {
  const state = stateWith({ completed: [done('les.1')], attempts: ['itm.i1', 'itm.i2', 'itm.i3', 'itm.t1'].map(i => att(i, day(8))).concat(att('itm.i1', day(10)), att('itm.e1', day(8), 'self-assessed', { type: 'rewrite', score: 0.75 })) });
  const s = compose(state, day(10, 1));
  const reviews = s.entries.filter(e => e.kind === 'review').map(e => e.refId).sort();
  assert.deepEqual(reviews, ['itm.e1', 'itm.i2', 'itm.i3', 'itm.t1']);
  assert.ok(!kinds(s).some(k => k.endsWith('itm.i1')), 'i1 a fost rezolvat corect azi și e programat în viitor');
  assert.equal(s.entries[0].kind, 'review'); assert.match(s.entries[0].reason, /Restanță|scadentă/);
});

test('sesiune mixtă: recapitulări, conținut nou, elocvență (lecție parcursă, competență de elocvență), fișe scadente', () => {
  const state = stateWith({ completed: [done('les.1')], attempts: ['itm.i1', 'itm.i2'].map(i => att(i, day(8))) });
  const s = compose(state, day(10), 45, idx(), [{ id: 'crd.x', kind: 'catalog', group: 'con.x' }]);
  const k = kinds(s);
  assert.ok(k.includes('review:itm.i1') && k.includes('card:crd.x') && k.includes('new:itm.i3') && k.includes('eloquence:itm.e1') && k.includes('lesson:les.2'), k.join());
  assert.ok(k.indexOf('review:itm.i1') < k.indexOf('lesson:les.2') && k.indexOf('lesson:les.2') < k.indexOf('eloquence:itm.e1'));
});

test('plafon zilnic: maximum 20 de recapitulări și 8 elemente noi pe zi; elementele noi începute azi se scad', () => {
  const many = Array.from({ length: 40 }, (_, i) => item('itm.m' + String(i).padStart(2, '0')));
  const bigL = lesson('les.big', 'mod.a', many.slice(20).map(i => i.id), { minutes: 2 }), dueL = lesson('les.due', 'mod.a', many.slice(0, 20).map(i => i.id).concat('itm.i1', 'itm.i2', 'itm.i3', 'itm.i4', 'itm.i5'), { minutes: 2 });
  const index = makeIndex({ items: [...many, ...its], lessons: [dueL, bigL], modules: [module('mod.a', { lessonIds: ['les.due', 'les.big'] })], competencies: [competency('cmp.a')] });
  const state = stateWith({ completed: [done('les.due')], attempts: [...many.slice(0, 20), ...its.slice(0, 5)].map(i => att(i.id, day(5))) });
  const s = compose(state, day(10), 60, index);
  assert.equal(s.entries.filter(e => e.kind === 'review').length, 20); assert.equal(s.overflow, 5); assert.match(s.notes.join(' '), /5 recapitulări scadente sunt amânate/);
  assert.equal(s.entries.filter(e => e.kind === 'new').length, SESSION.newCap, 'restul timpului: lecția nouă și cel mult 8 itemi noi');
  const short = compose(state, day(10), 15, index);
  const shortReviews = short.entries.filter(e => e.kind === 'review').length;
  assert.ok(shortReviews >= 7 && shortReviews < 20, String(shortReviews)); assert.equal(short.overflow, 25 - shortReviews, 'ce nu încape în durata aleasă se amână'); assert.ok(short.estimated <= 15);
  const fresh = compose(stateWith(), day(10), 60, index);
  assert.equal(fresh.entries.filter(e => e.kind === 'new').length, SESSION.newCap);
  const startedToday = stateWith({ attempts: many.slice(20, 25).map(i => att(i.id, day(10))) });
  assert.equal(compose(startedToday, day(10, 2), 60, index).entries.filter(e => e.kind === 'new').length, SESSION.newCap - 5);
});

test('lipsa prerechizitelor: modulul blocat nu intră în sesiune și motivul este explicat', () => {
  const state = stateWith({ completed: ['les.1', 'les.2'].map(done), attempts: its.slice(0, 8).map(i => att(i.id, day(9, 12))) });
  const s = compose(state, day(10), 60);
  assert.ok(!kinds(s).some(k => k.includes('itm.i7') || k.includes('les.3')));
  assert.match(s.notes.join(' '), /modulele blocate până la stăpânirea prerechizitelor: Modulul avansat/);
});

test('reluare după întrerupere: planul salvat rămâne același, progresul vine din încercări, fără dubluri', () => {
  const s = compose(stateWith(), day(10)), plan = storedPlan(s);
  const saved = validateState(stateWith({ dailyPlan: plan })).dailyPlan;
  assert.deepEqual(saved, plan, 'planul trece prin validare fără pierderi');
  assert.ok(planIsCurrent(saved, day(10, 5), 30)); assert.ok(!planIsCurrent(saved, day(11), 30)); assert.ok(!planIsCurrent(saved, day(10), 45));
  const first = saved.entries.find(e => e.kind === 'new');
  const state = stateWith({ dailyPlan: saved, completed: [{ id: 'les.1', at: iso(day(10, 1)), rev: 1 }], attempts: [att(first.refId, day(10, 1), 'incorrect'), att(first.refId, day(10, 1) + 60000)] });
  const p = sessionProgress(saved, state, idx(), day(10, 2));
  assert.equal(p.done, 2); assert.equal(p.next.refId, 'itm.i2'); assert.equal(p.summary.incorrect, 1); assert.equal(p.summary.correct, 0, 'contează doar prima încercare de după începutul sesiunii');
  const again = sessionProgress(saved, state, idx(), day(10, 3)); assert.deepEqual(again.entries.map(e => e.done), p.entries.map(e => e.done));
});

test('sesiune finalizată: rezumat și următoarea scadență; intrările cu conținut retras sunt sărite', () => {
  const plan = storedPlan(compose(stateWith(), day(10), 15));
  const items = plan.entries.filter(e => e.kind === 'new');
  const state = stateWith({ completed: [{ id: 'les.1', at: iso(day(10, 1)), rev: 1 }], attempts: items.map(e => att(e.refId, day(10, 1))), missions: [{ id: 'mis.1', day: plan.day, status: 'done', note: '' }] });
  const leftover = plan.entries.filter(e => !['new', 'lesson', 'mission'].includes(e.kind));
  const index = idx({ items: its.filter(i => !leftover.some(e => e.refId === i.id)) });
  const p = sessionProgress(plan, state, index, day(10, 2));
  assert.equal(p.finished, true, JSON.stringify(p.entries.map(e => [e.kind, e.refId, e.done, e.available]))); assert.equal(p.unavailable, leftover.length);
  assert.equal(p.summary.correct, items.length); assert.equal(p.nextDue, day(11, 1));
});

test('lipsa conținutului pentru durata aleasă: sesiune mai scurtă, cu motivul, fără umplutură', () => {
  const index = makeIndex({ items: [item('itm.solo'), item('itm.solo2')], lessons: [lesson('les.s', 'mod.s', ['itm.solo', 'itm.solo2'], { minutes: 5 })], modules: [module('mod.s', { lessonIds: ['les.s'] })], competencies: [competency('cmp.a')] });
  const s = compose(stateWith(), day(1), 60, index);
  assert.equal(s.estimated, 8); assert.match(s.notes.at(-1), /aproximativ 8 din 60 minute/); assert.match(s.notes.at(-1), /Nu adăugăm activități fără valoare/);
  const nothing = compose(stateWith({ completed: [done('les.s')], attempts: [att('itm.solo', day(1)), att('itm.solo2', day(1))] }), day(1, 2), 30, index);
  assert.equal(nothing.entries.length, 0); assert.match(nothing.notes.join(' '), /nu ai recapitulări scadente azi/);
});

test('lecție mai lungă decât timpul rămas: nu se forțează, se explică', () => {
  const index = idx({ lessons: [{ ...L1, minutes: 25 }, L2, L3] });
  const s = compose(stateWith(), day(1), 15, index);
  assert.ok(!kinds(s).includes('lesson:les.1')); assert.match(s.notes.join(' '), /Lecția «Lecția les.1» \(25 min\) nu încape/);
});

test('estimări de timp: limită de timp a itemului, răspuns automat, răspuns scris', () => {
  assert.equal(itemMinutes(item('a')), 1.5); assert.equal(itemMinutes(openItem('b')), 5); assert.equal(itemMinutes(item('c', { timeLimitSec: 120 })), 2);
});

test('performanță: compunerea pe o bibliotecă mare (2000 de itemi, 20 000 de încercări) rămâne rapidă', () => {
  const items = Array.from({ length: 2000 }, (_, i) => item('itm.p' + i, { competencyIds: ['cmp.' + (i % 30)] }));
  const lessons = Array.from({ length: 200 }, (_, j) => lesson('les.p' + j, 'mod.p' + (j % 10), items.slice(j * 10, j * 10 + 10).map(i => i.id)));
  const modules = Array.from({ length: 10 }, (_, k) => module('mod.p' + k, { competencyIds: ['cmp.' + k], lessonIds: lessons.filter(l => l.moduleId === 'mod.p' + k).map(l => l.id), prerequisiteIds: k ? ['mod.p' + (k - 1)] : [] }));
  const index = makeIndex({ items, lessons, modules, competencies: Array.from({ length: 30 }, (_, i) => competency('cmp.' + i)) });
  const attempts = []; for (let k = 0; k < 10; k++) for (const it of items.slice(0, 1000)) attempts.push(att(it.id, day(k * 2)));
  const t = performance.now(); const s = compose(stateWith({ attempts }), day(30), 60, index); const ms = performance.now() - t;
  assert.ok(s.entries.length > 0); assert.ok(ms < 5000, 'prea lent: ' + ms);
});

test('modulul meu de lucru: lecțiile noi vin întâi din volumul ales; restul păstrează ordinea; un volum necunoscut nu schimbă nimic', () => {
  const L4 = lesson('les.4', 'mod.c', ['itm.c1']);
  const index = idx({ items: [...its, item('itm.c1')], lessons: [L1, L2, L3, L4], modules: [module('mod.a', { competencyIds: ['cmp.a', 'cmp.e'], lessonIds: ['les.1', 'les.2'] }), module('mod.b', { title: 'Modulul avansat', competencyIds: ['cmp.b'], prerequisiteIds: ['mod.a'], lessonIds: ['les.3'] }), module('mod.c', { title: 'Locul meu de muncă', competencyIds: ['cmp.a'], lessonIds: ['les.4'] })] });
  index.tracks = new Map([['trk.work', { id: 'trk.work', title: 'Lucru', moduleIds: ['mod.c'] }]]);
  const state = stateWith(), availability = moduleAvailability(index, allMastery(state, index, day(10)));
  const lessons = focusTrackId => kinds(composeSession({ state, index, now: day(10), goal: 30, cards: [], availability, focusTrackId })).filter(k => k.startsWith('lesson:'));
  assert.equal(lessons(null)[0], 'lesson:les.1');
  assert.deepEqual(lessons('trk.work').slice(0, 2), ['lesson:les.4', 'lesson:les.1'], 'volumul ales întâi, apoi ordinea catalogului');
  assert.deepEqual(lessons('trk.inexistent'), lessons(null));
});
