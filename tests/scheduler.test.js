import test from 'node:test';
import assert from 'node:assert/strict';
import { buildContext, itemSchedule, dueReviews, interleave, nextDue, replay, SCHED } from '../scheduler.js';
import { T0, DAY, day, item, openItem, lesson, module, makeIndex, att, selfAtt, stateWith } from './helpers/engine-fixtures.js';

const ctxOf = (attempts, items, extra = {}) => { const index = makeIndex({ items, ...extra }); return buildContext(stateWith({ attempts }), index); };
const sched = (attempts, it = item('itm.x'), extra) => itemSchedule(ctxOf(attempts, [it], extra), it);
// Answers correctly exactly on each due day; returns the sequence of intervals.
function onTimeIntervals(k, it = item('itm.x')) {
  const atts = [], out = []; let at = T0;
  for (let i = 0; i < k; i++) { atts.push(att(it.id, at)); const s = sched(atts, it); out.push(s.interval); at = s.due; }
  return out;
}

test('primul item: neîncercat = nu are program și nu apare la recapitulare; după prima încercare corectă revine peste 1 zi', () => {
  const it = item('itm.x');
  assert.equal(sched([], it), null);
  assert.equal(dueReviews(ctxOf([], [it]), T0).total, 0);
  const s = sched([att(it.id, T0)], it);
  assert.equal(s.interval, 1); assert.equal(s.due, T0 + DAY); assert.equal(s.ease, SCHED.defaultEase);
  assert.equal(dueReviews(ctxOf([att(it.id, T0)], [it]), T0 + 3600000).total, 0, 'nu e scadent în aceeași zi');
  assert.equal(dueReviews(ctxOf([att(it.id, T0)], [it]), T0 + DAY).total, 1, 'scadent a doua zi');
});

test('răspunsuri corecte la timp: intervalul crește treptat după ease (1, 2, 5, 12, 28, 64, 147) și este plafonat la 180 de zile', () => {
  assert.deepEqual(onTimeIntervals(7), [1, 2, 5, 12, 28, 64, 147]);
  assert.equal(onTimeIntervals(9).at(-1), SCHED.maxIntervalDays);
});

test('răspuns incorect: itemul revine peste 1 zi, ease scade (minim 1,3), eșecul se numără', () => {
  const it = item('itm.x'), atts = [att(it.id, T0), att(it.id, day(1)), att(it.id, day(3))];
  assert.equal(sched(atts, it).interval, 5);
  const after = sched([...atts, att(it.id, day(8), 'incorrect')], it);
  assert.equal(after.interval, 1); assert.equal(after.due, day(9)); assert.equal(after.lapses, 1); assert.equal(after.ease, 2.1);
  let many = [att(it.id, T0, 'incorrect')]; for (let i = 1; i < 10; i++) many.push(att(it.id, day(i), 'incorrect'));
  assert.equal(sched(many, it).ease, SCHED.minEase);
});

test('itemii cu multe eșecuri sunt semnalați pentru reînvățare (de la 4 greșeli)', () => {
  const it = item('itm.x'), atts = [0, 1, 2].map(i => att(it.id, day(i), 'incorrect'));
  assert.equal(sched(atts, it).relearn, false);
  const s = sched([...atts, att(it.id, day(3), 'incorrect')], it); assert.equal(s.relearn, true);
  const q = dueReviews(ctxOf([...atts, att(it.id, day(3), 'incorrect')], [it]), day(4));
  assert.equal(q.entries[0].relearn, true); assert.match(q.entries[0].reason, /recitește lecția/);
});

test('repetări multiple: 20 de răspunsuri corecte în aceeași zi sau înainte de scadență nu cresc intervalul', () => {
  const it = item('itm.x'), sameDay = Array.from({ length: 20 }, (_, i) => att(it.id, T0 + i * 60000));
  const s = sched(sameDay, it); assert.equal(s.interval, 1); assert.equal(s.ignored, 19); assert.equal(s.reps, 1);
  const early = [att(it.id, T0), att(it.id, day(1)), att(it.id, day(2)), att(it.id, day(2, 2)), att(it.id, day(2, 4))];  // due day(3) after the 2nd
  assert.equal(sched(early, it).interval, 2, 'răspunsurile corecte dinaintea scadenței sunt ignorate');
  const earlyWrong = sched([...early.slice(0, 2), att(it.id, day(2), 'incorrect')], it);
  assert.equal(earlyWrong.interval, 1); assert.equal(earlyWrong.lapses, 1, 'un răspuns greșit înainte de scadență rămâne dovadă de uitare');
});

test('limita zilnică: maximum 20 de recapitulări; restanțele se amână, cele mai vechi primele', () => {
  const items = Array.from({ length: 30 }, (_, i) => item('itm.' + String(i).padStart(2, '0'), { competencyIds: ['cmp.' + (i % 3)] }));
  const atts = items.map((it, i) => att(it.id, T0 - i * 3600000));      // first answered at different hours: different due moments
  const q = dueReviews(ctxOf(atts, items), day(5));
  assert.equal(q.entries.length, 20); assert.equal(q.overflow, 10); assert.equal(q.total, 30);
  const taken = new Set(q.entries.map(e => e.refId)); for (let i = 10; i < 30; i++) assert.ok(taken.has(items[i].id), 'cele mai vechi restanțe trebuie să aibă prioritate');
  assert.equal(dueReviews(ctxOf(atts, items), day(5), { cap: 5 }).entries.length, 5);
});

test('item retras/absent, item diagnostic și item revizuit nu sunt programate; încercările vechi rămân în istoric', () => {
  const live = item('itm.live'), diag = item('itm.diag', { purpose: 'diagnostic' }), revised = item('itm.rev', { rev: 2 });
  const atts = [att('itm.gone', T0), att(diag.id, T0), att(revised.id, T0, 'correct', { itemRev: 1 }), att(live.id, T0)];
  const ctx = ctxOf(atts, [live, diag, revised]);
  assert.deepEqual(dueReviews(ctx, day(2)).entries.map(e => e.refId), ['itm.live']);
  assert.equal(itemSchedule(ctx, revised), null, 'revizia nouă pornește ca item nou');
  assert.equal(ctx.state.attempts.length, 4);
});

test('revizia lecției schimbată: încercările făcute în revizia veche a lecției nu se amestecă', () => {
  const it = item('itm.x'), les = lesson('les.a', 'mod.a', ['itm.x'], { rev: 2 });
  const ctx = ctxOf([att(it.id, T0, 'correct', { lessonId: 'les.a', lessonRev: 1 })], [it], { lessons: [les] });
  assert.equal(itemSchedule(ctx, it), null);
  const ok = ctxOf([att(it.id, T0, 'correct', { lessonId: 'les.a', lessonRev: 2 })], [it], { lessons: [les] });
  assert.equal(itemSchedule(ok, it).interval, 1); assert.equal(dueReviews(ok, day(1)).entries[0].lessonId, 'les.a');
});

test('alternarea competențelor: nu apar două recapitulări consecutive din aceeași competență dacă există alternativă', () => {
  const g = e => e.g;
  assert.deepEqual(interleave([{ g: 'A', i: 1 }, { g: 'A', i: 2 }, { g: 'B', i: 3 }, { g: 'B', i: 4 }], g).map(e => e.g), ['A', 'B', 'A', 'B']);
  assert.deepEqual(interleave([{ g: 'A' }, { g: 'B' }, { g: 'B' }], g).map(e => e.g), ['B', 'A', 'B']);
  assert.deepEqual(interleave([{ g: 'A' }, { g: 'A' }, { g: 'A' }, { g: 'B' }], g).map(e => e.g), ['A', 'B', 'A', 'A'], 'fără alternativă, repetiția este inevitabilă');
  const items = ['1', '2', '3', '4', '5', '6'].map((s, i) => item('itm.' + s, { competencyIds: [i < 4 ? 'cmp.x' : 'cmp.y'] }));
  const q = dueReviews(ctxOf(items.map(it => att(it.id, T0)), items), day(1));
  const seq = q.entries.map(e => e.group);
  for (let i = 1; i < seq.length - 1; i++) if (seq[i] === seq[i - 1]) assert.ok(seq.slice(i).every(x => x === seq[i]), 'repetiție evitabilă: ' + seq);
});

test('autoevaluarea nu este răspuns corect: crește intervalul lent (+1 zi sau ×1,2) când scorul ≥ 0,5; sub 0,5 este eșec', () => {
  const op = openItem('itm.open');
  const good = sched([selfAtt(op.id, T0, 0.75), selfAtt(op.id, day(1), 1), selfAtt(op.id, day(2), 1), selfAtt(op.id, day(4), 1), selfAtt(op.id, day(7), 1)], op);
  assert.equal(good.interval, 4, '1 → 2 → (răspuns înainte de scadență ignorat) → 3 → 4'); assert.equal(good.ease, SCHED.defaultEase); assert.equal(good.ignored, 1);
  assert.ok(good.interval < onTimeIntervals(4).at(-1), 'crește mai lent decât un răspuns corect evaluat automat');
  const weak = sched([selfAtt(op.id, T0, 0.75), selfAtt(op.id, day(1), 0.25)], op);
  assert.equal(weak.lapses, 1); assert.equal(weak.interval, 1);
});

test('determinist: aceeași istorie dă același program; nextDue indică următoarea scadență', () => {
  const it = item('itm.x'), atts = [att(it.id, T0), att(it.id, day(1))];
  assert.deepEqual(replay(it, atts), replay(it, structuredClone(atts)));
  assert.equal(nextDue(ctxOf(atts, [it]), day(1, 1)), day(3));
  assert.equal(nextDue(ctxOf([], [it]), T0), null);
});

test('performanță: 3000 de itemi și 30 000 de încercări se programează rapid (liniar)', () => {
  const items = Array.from({ length: 3000 }, (_, i) => item('itm.p' + i, { competencyIds: ['cmp.' + (i % 40)] }));
  const atts = []; for (let k = 0; k < 10; k++) for (const it of items) atts.push(att(it.id, day(k * 3)));
  const t = performance.now(); const q = dueReviews(ctxOf(atts, items), day(60)); const ms = performance.now() - t;
  assert.equal(q.entries.length, 20); assert.ok(ms < 3000, 'prea lent: ' + ms + ' ms');
});
