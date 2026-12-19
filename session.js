// Daily session composition (F4). Pure functions over the real recorded activity and the installed catalog only:
// no demo content, no invented items, no filler.
//
// Pedagogical order of the session: 1 due reviews · 2 new content (lesson, then its items) · 3 application/transfer ·
// 4 eloquence · 5 optional practical mission. When time is short, selection priority is 1 → 4 → 2 → 3 → 5
// (docs/CURRICULUM_ARCHITECTURE.md §4.1); the display order stays 1 → 5.
// Caps: 20 reviews and 8 new items per day. Items already answered correctly and scheduled for later are never repeated.
// The composed plan is stored once per day (state.dailyPlan) so that an interrupted session resumes exactly; results are
// never stored in the plan — progress is read from the attempts themselves (nothing can be counted twice).
// Time estimates are rough heuristics (auto-graded item 1.5 min, written answer 5 min, card 0.5 min, lesson = its stated
// minutes, simulation 8 min, mission 3 min to read/record); they are unrelated to the focus timer, which measures real time.
import { isAutoGraded, isOpen } from './exercises.js';
import { dayKey } from './core.js';
import { buildContext, currentAttempts, dueReviews, reviewable, nextDue, SCHED } from './scheduler.js';

export const SESSION = Object.freeze({ reviewCap: SCHED.dailyReviewCap, newCap: 8, minutes: Object.freeze({ auto: 1.5, open: 5, card: 0.5, simulation: 8, mission: 3 }), shortRatio: 0.8 });
const ORDER = { review: 1, card: 1, lesson: 2, new: 2, transfer: 3, simulation: 3, eloquence: 4, mission: 5 };
export const KIND_LABEL = { review: 'Recapitulare', card: 'Fișă', lesson: 'Lecție nouă', new: 'Exercițiu nou', transfer: 'Aplicare (transfer)', simulation: 'Aplicare (simulare)', eloquence: 'Elocvență', mission: 'Misiune practică (opțional)' };

export const itemMinutes = item => item.timeLimitSec ? Math.max(0.5, Math.round(item.timeLimitSec / 6) / 10) : isAutoGraded(item) ? SESSION.minutes.auto : SESSION.minutes.open;
const round1 = x => Math.round(x * 10) / 10;
const startOfDay = now => { const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime(); };

// Eloquence content = a written item (rewrite / open-response) whose competency belongs to the «eloquence» domain.
export const isEloquence = (item, index) => isOpen(item) && (item.competencyIds ?? []).some(c => index.competencies.get(c)?.domain === 'eloquence');

// New items already started today (their first attempt at the current revision happened today) count against the daily cap.
function newStartedToday(ctx, now) {
  const today = dayKey(now); let n = 0;
  for (const item of ctx.index.items.values()) { const a = currentAttempts(ctx, item); if (a.length && dayKey(Date.parse(a[0].at)) === today) n++; }
  return n;
}

/**
 * @param {object} p
 * @param {object} p.state  progress state (alias view)
 * @param {object} p.index  approved v2 entities (projectPacks().index)
 * @param {number} p.now
 * @param {number} p.goal   minutes chosen by the learner (15/20/30/45/60)
 * @param {Map}    p.availability  moduleAvailability() result
 * @param {Array}  p.cards  due flash cards [{id, kind, group}]
 * @param {string} [p.focusTrackId]  volume whose lessons come first (the learner's choice)
 */
export function composeSession({ state, index, now, goal, availability, cards = [], ctx = buildContext(state, index), focusTrackId = null }) {
  const notes = [], picked = []; let used = 0;
  const fits = m => used + m <= goal + 1e-9;
  const add = (e, m) => { picked.push({ ...e, minutes: round1(m) }); used += m; };
  const libraryEmpty = index.items.size === 0 && index.lessons.size === 0 && cards.length === 0;
  if (libraryEmpty) return { day: dayKey(now), goal, createdAt: new Date(now).toISOString(), entries: [], estimated: 0, notes: ['Biblioteca nu conține lecții sau exerciții. Importă un pachet validat din Setări; aplicația nu creează conținut demonstrativ.'], empty: true, overflow: 0 };

  // 1. due reviews (capped, interleaved by competency)
  const q = dueReviews(ctx, now, { cap: SESSION.reviewCap, cards });
  let reviewsLeft = 0;
  for (const e of q.entries) {
    const m = e.kind === 'card' ? SESSION.minutes.card : itemMinutes(index.items.get(e.refId));
    if (fits(m)) add({ kind: e.kind, refId: e.refId, lessonId: e.lessonId, reason: e.reason }, m); else reviewsLeft++;
  }
  const carried = q.overflow + reviewsLeft;
  if (carried) notes.push(`${carried} recapitulări scadente sunt amânate pentru zilele următoare (limita este ${SESSION.reviewCap} pe zi și durata aleasă), ca restanțele să nu devină un volum imposibil.`);

  // candidates from unlocked modules only, in catalog order
  const locked = [], lessons = [];
  for (const m of index.modules.values()) {
    if (!availability?.get(m.id)?.available) { locked.push(m.title); continue; }
    for (const lid of m.lessonIds ?? []) { const l = index.lessons.get(lid); if (l && l.moduleId === m.id) lessons.push({ lesson: l, module: m }); }
  }
  // the learner's chosen volume (for example the module about their own workplace) comes first; the rest keeps catalog order
  const focus = focusTrackId ? index.tracks?.get(focusTrackId) : null;
  if (focus) { const mods = new Set(focus.moduleIds ?? []); lessons.sort((a, b) => (mods.has(b.module.id) ? 1 : 0) - (mods.has(a.module.id) ? 1 : 0)); }
  const done = new Set(state.completed.map(c => c.id));
  const untouched = item => reviewable(item) && currentAttempts(ctx, item).length === 0;
  let newLeft = Math.max(0, SESSION.newCap - newStartedToday(ctx, now));
  const newCapAtStart = newLeft;

  // 4. eloquence (selected before new content when time is short); only from lessons already read
  const elo = lessons.flatMap(({ lesson }) => (lesson.itemIds ?? []).map(id => ({ item: index.items.get(id), lesson }))).find(x => x.item && done.has(x.lesson.id) && isEloquence(x.item, index) && untouched(x.item) && !picked.some(p => p.refId === x.item.id));
  if (elo && newLeft > 0 && fits(itemMinutes(elo.item))) { add({ kind: 'eloquence', refId: elo.item.id, lessonId: elo.lesson.id, reason: `Exercițiu scris de elocvență din lecția «${elo.lesson.title}».` }, itemMinutes(elo.item)); newLeft--; }

  // 2. new content: the next lesson(s) with untouched items; an unread lesson comes before its items
  const transferPool = [];
  for (const { lesson, module } of lessons) {
    if (newLeft <= 0) break;
    const items = (lesson.itemIds ?? []).map(id => index.items.get(id)).filter(i => i && untouched(i) && !picked.some(p => p.refId === i.id));
    // written eloquence items are proposed in their own step (after the lesson is read), transfer items in the application step
    const regular = items.filter(i => i.purpose !== 'transfer' && !isEloquence(i, index)), transfer = items.filter(i => i.purpose === 'transfer');
    transferPool.push(...transfer.map(item => ({ item, lesson })));
    if (done.has(lesson.id) && !regular.length) continue;
    if (!done.has(lesson.id)) {
      if (!fits(lesson.minutes)) { notes.push(`Lecția «${lesson.title}» (${lesson.minutes} min) nu încape în timpul rămas din sesiune; va fi propusă când alegi o durată mai mare sau mâine.`); break; }
      add({ kind: 'lesson', refId: lesson.id, lessonId: lesson.id, reason: `Lecție nouă din modulul «${module.title}».` }, lesson.minutes);
    }
    for (const item of regular) {
      if (newLeft <= 0) break;
      const m = itemMinutes(item); if (!fits(m)) break;
      add({ kind: 'new', refId: item.id, lessonId: lesson.id, reason: `Exercițiu nou din lecția «${lesson.title}»: încă neîncercat la revizia curentă.` }, m); newLeft--;
    }
    if (!fits(SESSION.minutes.auto)) break;
  }

  // 3. application: one transfer item of a lesson already read or in today's plan, otherwise an unfinished simulation
  const inPlan = new Set(picked.filter(p => p.kind === 'lesson').map(p => p.refId));
  const tr = transferPool.find(x => (done.has(x.lesson.id) || inPlan.has(x.lesson.id)) && !picked.some(p => p.refId === x.item.id));
  if (tr && newLeft > 0 && fits(itemMinutes(tr.item))) { add({ kind: 'transfer', refId: tr.item.id, lessonId: tr.lesson.id, reason: `Aplicare: exercițiu de transfer din lecția «${tr.lesson.title}».` }, itemMinutes(tr.item)); newLeft--; }
  else if (!tr) {
    const finished = new Set(state.simulationRuns.filter(r => r.status === 'finished').map(r => r.simulationId + '@' + r.simulationRev));
    for (const { lesson } of lessons) {
      if (!(done.has(lesson.id) || inPlan.has(lesson.id))) continue;
      const sim = (lesson.simulationIds ?? []).map(id => index.simulations.get(id)).find(s => s && !finished.has(s.id + '@' + s.rev));
      if (sim && fits(SESSION.minutes.simulation)) { add({ kind: 'simulation', refId: sim.id, lessonId: lesson.id, reason: `Aplicare într-un scenariu fictiv legat de lecția «${lesson.title}».` }, SESSION.minutes.simulation); break; }
    }
  }

  // 5. optional mission of a lesson read or in the plan, not yet recorded today
  const recorded = new Set(state.missions.filter(r => r.day === dayKey(now)).map(r => r.id));
  for (const { lesson } of lessons) {
    if (!(done.has(lesson.id) || inPlan.has(lesson.id)) || !lesson.missionId) continue;
    const mis = index.missions.get(lesson.missionId);
    if (mis && !recorded.has(mis.id) && fits(SESSION.minutes.mission)) { add({ kind: 'mission', refId: mis.id, lessonId: lesson.id, reason: `Opțional: aplică în practică ideea lecției «${lesson.title}».` }, SESSION.minutes.mission); }
    break;
  }

  // explanations when the session is shorter than the chosen duration
  if (used < goal * SESSION.shortRatio) {
    const why = [];
    if (!q.total) why.push('nu ai recapitulări scadente azi');
    if (newCapAtStart === 0) why.push(`ai atins deja limita de ${SESSION.newCap} elemente noi pe zi`);
    else if (!picked.some(p => ['lesson', 'new', 'transfer', 'eloquence'].includes(p.kind))) why.push('nu mai există conținut nou disponibil în modulele deblocate');
    if (locked.length) why.push('modulele blocate până la stăpânirea prerechizitelor: ' + locked.join(', '));
    notes.push(`Sesiunea durează aproximativ ${Math.round(used)} din ${goal} minute alese${why.length ? ': ' + why.join('; ') : ''}. Nu adăugăm activități fără valoare doar pentru a umple timpul.`);
  }
  const entries = picked.map((e, i) => ({ e, i })).sort((a, b) => ORDER[a.e.kind] - ORDER[b.e.kind] || a.i - b.i).map(({ e }) => e);
  return { day: dayKey(now), goal, createdAt: new Date(now).toISOString(), entries, estimated: round1(used), notes, empty: false, overflow: carried };
}

// The plan to store: exactly the fields validated by core.validateState (results are never part of it).
export const storedPlan = s => ({ day: s.day, goal: s.goal, createdAt: s.createdAt, entries: s.entries.map(({ kind, refId, lessonId, minutes, reason }) => ({ kind, refId, lessonId: lessonId ?? null, minutes, reason })) });

// A stored plan is reused for the whole day while the chosen duration stays the same.
export const planIsCurrent = (plan, now, goal) => !!plan && plan.day === dayKey(now) && plan.goal === goal;

// Progress of a stored plan, read from the real records made after the plan was created. Never counts anything twice.
export function sessionProgress(plan, state, index, now = Date.now(), ctx = buildContext(state, index)) {
  const since = Date.parse(plan.createdAt), sinceDay = startOfDay(since);
  const firstAfter = id => { const item = index.items.get(id); if (!item) return null; return currentAttempts(ctx, item).find(a => Date.parse(a.at) >= since) ?? null; };
  const rows = plan.entries.map(e => {
    let available = true, done = false, attempt = null;
    if (['review', 'new', 'transfer', 'eloquence'].includes(e.kind)) { available = index.items.has(e.refId); attempt = available ? firstAfter(e.refId) : null; done = !!attempt; }
    else if (e.kind === 'lesson') { available = index.lessons.has(e.refId); done = state.completed.some(c => c.id === e.refId); }
    else if (e.kind === 'card') { const own = state.personalCards[e.refId]; const r = own ? own.review : state.reviews.find(x => x.id === e.refId); available = !!own || index.cards.has(e.refId) || state.reviews.some(x => x.id === e.refId); done = !!r && Date.parse(r.due) > since; }
    else if (e.kind === 'simulation') { available = index.simulations.has(e.refId); done = state.simulationRuns.some(r => r.simulationId === e.refId && r.status === 'finished' && Date.parse(r.updatedAt) >= since); }
    else if (e.kind === 'mission') { available = index.missions.has(e.refId); done = state.missions.some(r => r.id === e.refId && r.day === plan.day); }
    return { ...e, available, done, attempt };
  });
  const active = rows.filter(r => r.available), finished = active.filter(r => r.done);
  const attempts = rows.map(r => r.attempt).filter(Boolean);
  const summary = { correct: attempts.filter(a => a.result === 'correct').length, incorrect: attempts.filter(a => a.result === 'incorrect').length, selfAssessed: attempts.filter(a => a.result === 'self-assessed').length,
    minutesDone: round1(finished.reduce((n, r) => n + r.minutes, 0)), minutesTotal: round1(active.reduce((n, r) => n + r.minutes, 0)) };
  const next = active.find(r => !r.done) ?? null;
  return { entries: rows, total: active.length, done: finished.length, unavailable: rows.length - active.length, next, finished: !next, summary, nextDue: next ? null : nextDue(ctx, now), sinceDay };
}
