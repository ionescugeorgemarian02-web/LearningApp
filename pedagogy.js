// Pedagogical status derived from recorded activity. Six DISTINCT notions; none implies another:
//   1. lecție parcursă        — the learner marked the lesson as read (completed[]). Grants nothing else.
//   2. exercițiu încercat     — at least one attempt exists for the item (any revision, any result).
//   3. răspuns corect         — the LATEST attempt at the item's CURRENT revision is automatically graded `correct`
//                               (open/rewrite items can never be «correct»: they are self-assessed).
//   4. evaluare promovată     — per lesson: ≥2 auto-graded items, all attempted at the current lesson AND item revisions,
//                               the share of correct ones ≥ the module's masteryThreshold, and any transfer item is correct.
//                               Attempts made against an older revision never count (a substantially changed lesson is not auto-promoted).
//   5. retenție demonstrată   — per item: a correct attempt at the current revision made ≥ 24 h after the first attempt at that revision.
//                               Per lesson: ≥ threshold of its auto-graded items show retention. A conservative minimum, not proof of mastery.
//   6. competență exersată    — count of activities (attempts, finished simulations, missions marked done) linked to the competency.
//                               It is «practised», never «acquired»; reading a lesson contributes nothing.
// Pure functions. `index` is the object returned by projectPacks().index (Maps of approved v2 entities).
import { isAutoGraded } from './exercises.js';

export const RETENTION_GAP_MS = 24 * 60 * 60 * 1000;
const t = a => Date.parse(a.at);

export const attemptsFor = (state, itemId) => state.attempts.filter(a => a.itemId === itemId);

// Attempts valid for promotion/retention: made against the CURRENT item revision (and, inside a lesson, the current lesson revision).
function current(state, item, lesson) {
  return attemptsFor(state, item.id).filter(a => a.itemRev === item.rev && (!lesson || (a.lessonId === lesson.id && a.lessonRev === lesson.rev))).sort((x, y) => t(x) - t(y));
}

export function itemStatus(state, item, lesson = null) {
  const all = attemptsFor(state, item.id), cur = current(state, item, lesson), auto = isAutoGraded(item);
  const latest = cur.at(-1) ?? null;
  const firstAt = cur.length ? t(cur[0]) : null;
  return {
    attempted: all.length > 0, attempts: all.length, staleAttempts: all.length - cur.length,
    correct: auto && latest?.result === 'correct',
    selfAssessed: !auto && !!latest, lastScore: latest?.score ?? null,
    retention: auto && firstAt !== null && cur.some(a => a.result === 'correct' && t(a) - firstAt >= RETENTION_GAP_MS),
  };
}

export function lessonStatus(state, index, lesson) {
  const mod = index.modules.get(lesson.moduleId), threshold = mod?.masteryThreshold ?? 0.8;
  const items = (lesson.itemIds ?? []).map(id => index.items.get(id)).filter(Boolean);
  const auto = items.filter(isAutoGraded), open = items.filter(i => !isAutoGraded(i));
  const st = new Map(items.map(i => [i.id, itemStatus(state, i, lesson)]));
  const done = state.completed.find(c => c.id === lesson.id) ?? null;
  const attemptedAuto = auto.filter(i => st.get(i.id).attempts > 0).length;
  const currentAttempted = auto.filter(i => current(state, i, lesson).length > 0).length;
  const correct = auto.filter(i => st.get(i.id).correct), retained = auto.filter(i => st.get(i.id).retention);
  const transfer = auto.filter(i => i.purpose === 'transfer');
  const passed = auto.length >= 2 && currentAttempted === auto.length && correct.length / auto.length >= threshold && transfer.every(i => st.get(i.id).correct);
  return {
    completed: !!done, completedRev: done?.rev ?? null, revisedSinceCompleted: !!done && done.rev != null && done.rev !== lesson.rev,
    items: { total: items.length, auto: auto.length, open: open.length, attempted: items.filter(i => st.get(i.id).attempts > 0).length, attemptedAuto, correct: correct.length, selfAssessed: open.filter(i => st.get(i.id).selfAssessed).length },
    staleAttempts: [...st.values()].reduce((n, s) => n + s.staleAttempts, 0),
    assessmentPassed: passed, threshold,
    retention: auto.length >= 2 && retained.length / auto.length >= threshold,
    itemStatus: st,
  };
}

// Competency practice: counts of recorded activities only. Deliberately no «level», «mastered» or «acquired» field.
export function competencyPractice(state, index) {
  const m = new Map(), get = id => { if (!m.has(id)) m.set(id, { attempts: 0, correctAttempts: 0, selfAssessed: 0, simulations: 0, missions: 0, lastAt: null }); return m.get(id); };
  const touch = (c, at) => { if (!c.lastAt || at > c.lastAt) c.lastAt = at; };
  for (const a of state.attempts) {
    const item = index.items.get(a.itemId); if (!item) continue;
    for (const id of item.competencyIds ?? []) { const c = get(id); c.attempts++; if (a.result === 'correct') c.correctAttempts++; if (a.result === 'self-assessed') c.selfAssessed++; touch(c, a.at); }
  }
  for (const r of state.simulationRuns) if (r.status === 'finished') { const s = index.simulations.get(r.simulationId); for (const id of s?.competencyIds ?? []) { const c = get(id); c.simulations++; touch(c, r.updatedAt); } }
  for (const r of state.missions) if (r.status === 'done') { const s = index.missions.get(r.id); for (const id of s?.competencyIds ?? []) { const c = get(id); c.missions++; touch(c, r.day); } }
  return m;
}
