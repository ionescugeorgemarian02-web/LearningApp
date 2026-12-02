// Spaced repetition for exercise items (F4). Deterministic, offline, explainable; pure functions only.
//
// Nothing is stored: an item's schedule is REPLAYED from its recorded attempts every time, so a catalog update, a backup
// restore or a bug fix can never leave a stale schedule behind, and the raw events stay available for later recalibration.
//
// Rules (heuristic parameters from docs/CURRICULUM_ARCHITECTURE.md §4.2; operational rules, not scientific constants):
//   - only attempts at the item's CURRENT revision count (and, for attempts made inside a lesson, at the lesson's current
//     revision); a revised item starts again as new, old attempts stay in history;
//   - correct answer          -> interval = max(1, round(interval × ease)); the first success gives 1 day;
//   - self-assessed answer    -> it is NOT a correct answer: score ≥ 0.5 grows the interval slowly, max(interval + 1,
//                                round(interval × 1.2)), ease unchanged; below 0.5 = lapse;
//   - wrong answer            -> interval = 1 day, ease − 0.2 (minimum 1.3), lapses + 1; from 4 lapses the item is flagged
//                                for relearning through its lesson;
//   - an attempt made BEFORE the due day never grows the interval (repeating an item ten times in one day earns nothing);
//     a wrong early answer still counts as a lapse (it is evidence of forgetting);
//   - interval cap 180 days; at most 20 due reviews per day, the rest is carried to the following days (oldest first);
//   - the daily queue alternates competencies: no two consecutive reviews of the same competency when another exists.
// Declared confidence is NOT used: the interface does not collect it, and no confidence value is ever invented.
import { isAutoGraded } from './exercises.js';
import { dayKey } from './core.js';

export const SCHED = Object.freeze({ defaultEase: 2.3, minEase: 1.3, easeDrop: 0.2, maxIntervalDays: 180, relearnLapses: 4, dailyReviewCap: 20, selfAssessedFactor: 1.2, selfAssessedPass: 0.5 });
export const DAY_MS = 86400000;
const t = a => Date.parse(a.at);
const byTime = (x, y) => t(x) - t(y) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);

// Shared lookup context (built once per render; keeps large libraries linear instead of items × attempts).
export function buildContext(state, index) {
  const byItem = new Map();
  for (const a of state.attempts) { if (!byItem.has(a.itemId)) byItem.set(a.itemId, []); byItem.get(a.itemId).push(a); }
  for (const list of byItem.values()) list.sort(byTime);
  const lessonOf = new Map();
  for (const l of index.lessons.values()) for (const id of l.itemIds ?? []) if (!lessonOf.has(id)) lessonOf.set(id, l);
  const diagnosticAttempts = new Set((state.diagnostics ?? []).flatMap(d => d.attemptIds));
  return { state, index, byItem, lessonOf, diagnosticAttempts };
}

// Attempts that count today for `item`: current item revision, and current lesson revision when made inside a lesson.
export function currentAttempts(ctx, item) {
  return (ctx.byItem.get(item.id) ?? []).filter(a => a.itemRev === item.rev && (a.lessonId === null || ctx.index.lessons.get(a.lessonId)?.rev === a.lessonRev));
}

// Replays the attempts (already filtered and sorted) into the item's current schedule. Returns null for a never-attempted item.
export function replay(item, attempts) {
  if (!attempts.length) return null;
  const auto = isAutoGraded(item);
  let interval = 0, ease = SCHED.defaultEase, due = null, lapses = 0, reps = 0, ignored = 0, lastAt = null, lastResult = null;
  for (const a of attempts) {
    const at = t(a), early = due !== null && dayKey(at) < dayKey(due);
    const success = auto ? a.result === 'correct' : a.result === 'self-assessed' && (a.score ?? 0) >= SCHED.selfAssessedPass;
    if (early && success) { ignored++; continue; }
    if (success) { interval = due === null ? 1 : auto ? Math.max(1, Math.round(Math.max(interval, 1) * ease)) : Math.max(interval + 1, Math.round(interval * SCHED.selfAssessedFactor)); reps++; }
    else { interval = 1; ease = Math.max(SCHED.minEase, Math.round((ease - SCHED.easeDrop) * 100) / 100); lapses++; }
    interval = Math.min(SCHED.maxIntervalDays, interval);
    due = at + interval * DAY_MS; lastAt = at; lastResult = a.result;
  }
  return { interval, ease, due, lapses, reps, ignored, lastAt, lastResult, relearn: lapses >= SCHED.relearnLapses, counted: attempts.length - ignored };
}

export function itemSchedule(ctx, item) { return replay(item, currentAttempts(ctx, item)); }

// Items eligible for spaced review: approved items of the active catalog, never diagnostic-only items (repeated exposure
// would spoil their diagnostic value).
export const reviewable = item => item && item.purpose !== 'diagnostic';

// Orders entries so that two consecutive entries never share a group when another group is still available.
// Greedy on the group with the most remaining entries (ties: earliest original position) — optimal for this constraint.
export function interleave(entries, groupOf) {
  const groups = new Map();
  entries.forEach((e, i) => { const g = groupOf(e); if (!groups.has(g)) groups.set(g, []); groups.get(g).push({ e, i }); });
  const out = []; let prev;
  while (out.length < entries.length) {
    let best = null;
    for (const [g, q] of groups) {
      if (!q.length || (g === prev && [...groups].some(([h, r]) => h !== g && r.length))) continue;
      if (!best || q.length > best[1].length || (q.length === best[1].length && q[0].i < best[1][0].i)) best = [g, q];
    }
    out.push(best[1].shift().e); prev = best[0];
  }
  return out;
}

const fmtDay = ms => new Date(ms).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long' });

// Today's review queue. `cards` = due flash cards [{id, kind:'catalog'|'personal', group}] (their own spaced schedule).
// Returns at most `cap` entries; `overflow` are due entries carried to the next days (oldest first get priority).
export function dueReviews(ctx, now, { cap = SCHED.dailyReviewCap, cards = [] } = {}) {
  const today = dayKey(now), due = [];
  for (const item of ctx.index.items.values()) {
    if (!reviewable(item)) continue;
    const s = itemSchedule(ctx, item);
    if (!s || dayKey(s.due) > today) continue;
    const late = Math.max(0, Math.floor((now - s.due) / DAY_MS));
    const reason = s.relearn ? `Greșit de ${s.lapses} ori: recapitulează și recitește lecția.` : late > 0 ? `Restanță de ${late} ${late === 1 ? 'zi' : 'zile'} (scadentă pe ${fmtDay(s.due)}).` : `Recapitulare scadentă azi (ultimul interval: ${s.interval} ${s.interval === 1 ? 'zi' : 'zile'}).`;
    due.push({ kind: 'review', refId: item.id, lessonId: ctx.lessonOf.get(item.id)?.id ?? null, group: item.competencyIds?.[0] ?? 'item', dueAt: s.due, relearn: s.relearn, reason });
  }
  for (const c of cards) due.push({ kind: 'card', refId: c.id, lessonId: null, group: c.group ?? 'card', dueAt: c.dueAt ?? 0, relearn: false, reason: c.kind === 'personal' ? 'Fișa ta personală, scadentă pentru recapitulare.' : 'Fișă scadentă pentru recapitulare.' });
  due.sort((x, y) => x.dueAt - y.dueAt || (x.refId < y.refId ? -1 : 1));
  const taken = due.slice(0, cap);
  return { entries: interleave(taken, e => e.group), overflow: due.length - taken.length, total: due.length };
}

// Next future due moment over all scheduled items (for the end-of-session summary). null when nothing is scheduled.
export function nextDue(ctx, now) {
  let best = null;
  for (const item of ctx.index.items.values()) { if (!reviewable(item)) continue; const s = itemSchedule(ctx, item); if (s && s.due > now && (best === null || s.due < best)) best = s.due; }
  return best;
}
