import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAll } from '../tools/content/build-library.mjs';
import { approveForPersonalUse, CONFIRM_PHRASE } from '../owner-review.js';
import { projectPacks } from '../catalog-view.js';
import { lessonSteps, clampStep, lessonAnswers, nextLessonInVolume, lessonPlace, STEP_LABEL } from '../lesson-flow.js';

const { index } = projectPacks(buildAll({ write: false }).results.map(r => approveForPersonalUse(r.pack, { ownerName: 'Test', phrase: CONFIRM_PHRASE, today: '2026-12-02' })));
const lessons = [...index.lessons.values()];

test('fiecare lecție: toate segmentele și toate exercițiile apar o singură dată; ultima etapă este încheierea', () => {
  for (const l of lessons) {
    const s = lessonSteps(l, index);
    assert.equal(s.at(-1).kind, 'finish');
    assert.deepEqual(s.filter(x => x.kind === 'segment').map(x => x.segIndex).sort((a, b) => a - b), l.segments.map((_, i) => i));
    assert.deepEqual(s.filter(x => x.kind === 'item').map(x => x.item.id).sort(), [...l.itemIds].sort());
  }
});

test('ordinea vine din date: segmentele autorului, apoi înțelegere, apoi transfer, apoi ideile esențiale', () => {
  for (const l of lessons) {
    const s = lessonSteps(l, index), k = s.map(x => x.kind === 'item' ? (x.item.purpose === 'transfer' ? 'T' : 'U') : x.kind === 'segment' ? (x.seg.type === 'summary' ? 'S' : 'B') : x.kind[0]);
    const str = k.join('');
    assert.match(str, /^B*U*T*[sm]*S*f$/, l.id + ': ' + str);
    const body = s.filter(x => x.kind === 'segment' && x.seg.type !== 'summary').map(x => x.segIndex);
    assert.deepEqual(body, [...body].sort((a, b) => a - b), 'ordinea autorului');
  }
  assert.equal(STEP_LABEL.apply, 'Aplică într-o situație nouă');
});

test('etapa cerută sau reținută este limitată la lecția curentă (o revizie poate avea mai puține etape)', () => {
  const s = lessonSteps(lessons[0], index);
  assert.equal(clampStep(-3, s), 0); assert.equal(clampStep('2', s), 2); assert.equal(clampStep(999, s), s.length - 1); assert.equal(clampStep('x', s), 0);
});

test('răspunsurile anterioare: ultima încercare la revizia curentă, doar pentru exercițiile lecției', () => {
  const l = lessons.find(x => x.itemIds.length >= 2), [a, b] = l.itemIds, it = index.items.get(a);
  const mk = (itemId, at, result, rev = it.rev) => ({ itemId, itemRev: rev, at: new Date(at).toISOString(), result });
  const m = lessonAnswers({ attempts: [mk(a, 1, 'incorrect'), mk(a, 2, 'correct'), mk(b, 3, 'incorrect', 99), mk('itm.alt', 4, 'correct')] }, l, index);
  assert.equal(m.size, 1); assert.equal(m.get(a).result, 'correct');
});

test('lecția următoare: în același capitol, apoi primul din capitolul următor; poziția în volum', () => {
  const t = [...index.tracks.values()][0], m1 = index.modules.get(t.moduleIds[0]), m2 = index.modules.get(t.moduleIds[1]);
  const last = index.lessons.get(m1.lessonIds.at(-1));
  assert.equal(nextLessonInVolume(index.lessons.get(m1.lessonIds[0]), index).id, m1.lessonIds[1] ?? m2.lessonIds[0]);
  assert.equal(nextLessonInVolume(last, index).id, m2.lessonIds[0]);
  const lastOfVolume = index.lessons.get(index.modules.get(t.moduleIds.at(-1)).lessonIds.at(-1));
  assert.equal(nextLessonInVolume(lastOfVolume, index), null);
  assert.equal(lessonPlace(last, index).track.id, t.id);
});
