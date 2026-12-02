// Pure learning helpers for the library, practice, articulation and search screens (no DOM, no storage).
// They read the engine index (catalog-view projection) and the progress state; they never write anything.
// Selection rules are simple and explicit, so the learner can be told why an exercise was chosen.
import { isAutoGraded, isOpen } from './exercises.js';
import { reviewable, interleave } from './scheduler.js';

const arr = x => (Array.isArray(x) ? x : []);
const vals = m => (m && typeof m.values === 'function' ? [...m.values()] : []);   // tolerate an index that is not loaded yet
export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('ro').replace(/\s+/g, ' ').trim();

// item id -> the (first) lesson that contains it, so attempts are recorded against the right lesson revision.
export function lessonOfItems(index) {
  const m = new Map();
  for (const l of vals(index.lessons)) for (const id of arr(l.itemIds)) if (!m.has(id)) m.set(id, l);
  return m;
}

// Latest attempt per item at the item's CURRENT revision (older revisions do not count).
export function latestAttempts(state, index) {
  const out = new Map();
  for (const a of arr(state.attempts)) {
    const it = index.items.get(a.itemId);
    if (!it || a.itemRev !== it.rev) continue;
    const prev = out.get(a.itemId);
    if (!prev || Date.parse(a.at) >= Date.parse(prev.at)) out.set(a.itemId, a);
  }
  return out;
}

const practiceable = it => it && reviewable(it);
const byCompetencyGroup = it => arr(it.competencyIds)[0] ?? 'x';

// Mistakes: auto-graded items whose latest attempt (current revision) is incorrect, most recent first.
export function mistakeItems(state, index, { limit = 10 } = {}) {
  const last = latestAttempts(state, index);
  return [...last.values()].filter(a => a.result === 'incorrect').sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map(a => index.items.get(a.itemId)).filter(it => practiceable(it) && isAutoGraded(it)).slice(0, limit);
}

// Not-yet-correct first (never tried, then wrong), then the rest; interleaved by competency; stable for a given day.
function prioritise(items, state, index, limit, seed) {
  const last = latestAttempts(state, index);
  const rank = it => { const a = last.get(it.id); return !a ? 0 : a.result === 'incorrect' ? 1 : a.result === 'self-assessed' ? 2 : 3; };
  const h = id => { let x = seed >>> 0; for (const ch of id) x = Math.imul(x ^ ch.charCodeAt(0), 2654435761) >>> 0; return x; };
  const sorted = [...items].sort((a, b) => rank(a) - rank(b) || h(a.id) - h(b.id));
  return interleave(sorted.slice(0, limit).map(it => ({ it })), e => byCompetencyGroup(e.it)).map(e => e.it);
}
export const daySeed = (now = Date.now()) => Math.floor(now / 86400000);

export function competencyItems(state, index, cid, { limit = 10, now = Date.now() } = {}) {
  return prioritise(vals(index.items).filter(it => practiceable(it) && arr(it.competencyIds).includes(cid)), state, index, limit, daySeed(now));
}
export function transferItems(state, index, { limit = 10, now = Date.now() } = {}) {
  return prioritise(vals(index.items).filter(it => practiceable(it) && it.purpose === 'transfer'), state, index, limit, daySeed(now));
}
// Chapter recap: the module's own lesson items (no diagnostics), interleaved across lessons.
export function chapterItems(state, index, moduleId, { limit = 12, now = Date.now() } = {}) {
  const mod = index.modules.get(moduleId); if (!mod) return [];
  const ids = new Set(arr(mod.lessonIds).flatMap(lid => arr(index.lessons.get(lid)?.itemIds)));
  return prioritise([...ids].map(id => index.items.get(id)).filter(practiceable), state, index, limit, daySeed(now));
}
// Mixed review: items already attempted (any result), drawn from different modules, oldest attempt first.
export function mixedItems(state, index, { limit = 10 } = {}) {
  const last = latestAttempts(state, index), lessonOf = lessonOfItems(index);
  const tried = [...last.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map(a => index.items.get(a.itemId)).filter(practiceable);
  return interleave(tried.slice(0, limit * 2).map(it => ({ it })), e => lessonOf.get(e.it.id)?.moduleId ?? 'x').map(e => e.it).slice(0, limit);
}

// ---- Articulation Training
export const isEloquenceItem = (it, index) => arr(it?.competencyIds).some(c => index.competencies.get(c)?.domain === 'eloquence');
export function articulationItems(index) { return vals(index.items).filter(it => practiceable(it) && isEloquenceItem(it, index)); }
// The exercise of the day: a written drill (rewrite / open-response) that rotates by date; drills not yet attempted come first.
export function dailyDrill(state, index, now = Date.now()) {
  const drills = articulationItems(index).filter(isOpen).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (!drills.length) return null;
  const done = new Set(arr(state.attempts).map(a => a.itemId));
  const fresh = drills.filter(d => !done.has(d.id)), pool = fresh.length ? fresh : drills;
  return pool[daySeed(now) % pool.length];
}
// For every written drill: the first and the latest self-assessed versions (kept side by side to show progress).
export function writingHistory(state, index) {
  const by = new Map();
  for (const a of arr(state.attempts)) {
    if (a.result !== 'self-assessed' || typeof a.response?.text !== 'string') continue;
    const it = index.items.get(a.itemId); if (!it) continue;
    const r = by.get(a.itemId) ?? { item: it, attempts: [] }; r.attempts.push(a); by.set(a.itemId, r);
  }
  return [...by.values()].map(r => { const s = r.attempts.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)); return { item: r.item, count: s.length, first: s[0], latest: s[s.length - 1] }; })
    .sort((a, b) => Date.parse(b.latest.at) - Date.parse(a.latest.at));
}

// ---- Global search over the installed library (titles, lesson text, concepts, vocabulary, sources, exercises)
export function searchLibrary(index, query, { limit = 60 } = {}) {
  const q = norm(query); if (q.length < 2) return [];
  const words = q.split(' ').filter(Boolean);
  const hit = text => { const t = norm(text); return words.every(w => t.includes(w)); };
  const out = [], push = (kind, id, title, snippet, extra = {}) => { if (out.length < limit) out.push({ kind, id, title, snippet, ...extra }); };
  for (const t of vals(index.tracks)) if (hit(t.title)) push('volume', t.id, t.title, '');
  for (const m of vals(index.modules)) if (hit(m.title + ' ' + m.description)) push('chapter', m.id, m.title, m.description);
  for (const l of vals(index.lessons)) {
    const seg = arr(l.segments).find(s => hit((s.heading ?? '') + ' ' + s.body));
    if (hit(l.title) || seg) push(l.guideFor ? 'guide' : 'lesson', l.id, l.title, seg ? seg.body.slice(0, 220) : '');
  }
  for (const c of vals(index.concepts)) if (hit(c.name + ' ' + c.definition)) push('concept', c.id, c.name, c.definition);
  for (const t of vals(index.terms)) if (hit(t.term + ' ' + t.definition)) push('term', t.id, t.term, t.definition);
  for (const s of vals(index.sources)) if (hit(s.title + ' ' + arr(s.authors).join(' ') + ' ' + (s.edition ?? ''))) push('source', s.id, s.title, arr(s.authors).join(', ') + (s.year ? ' (' + s.year + ')' : ''), { url: s.url });
  const lessonOf = lessonOfItems(index);
  for (const it of vals(index.items)) if (it.purpose !== 'diagnostic' && hit(it.prompt)) push('exercise', it.id, it.prompt.slice(0, 120), '', { lessonId: lessonOf.get(it.id)?.id ?? null });
  return out;
}

// ---- Library structure: volumes (tracks) → chapters (modules, ordered) → lessons; books and their reading status.
export function volumes(index) {
  return vals(index.tracks).map(t => ({ track: t, modules: arr(t.moduleIds).map(id => index.modules.get(id)).filter(Boolean).map(m => ({ module: m, lessons: arr(m.lessonIds).map(id => index.lessons.get(id)).filter(Boolean) })) }));
}
export function books(index) {
  const guides = new Map(vals(index.lessons).filter(l => l.guideFor).map(l => [l.guideFor, l]));
  return vals(index.sources).filter(s => s.kind === 'book').map(s => ({ source: s, guide: guides.get(s.id) ?? null, readInFull: s.access === 'open' && arr(s.consulted).some(c => /integral/i.test(c)) }))
    .sort((a, b) => (a.source.title < b.source.title ? -1 : 1));
}
// Saving a lesson section as a personal card (an idea to review later). Deterministic id: saving twice does not duplicate.
export function ideaCardId(lessonId, sectionIndex) { let h = 2166136261; for (const ch of `${lessonId}#${sectionIndex}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return 'idea-' + h.toString(36); }
export function ideaCard(lesson, section, sectionIndex) {
  const id = ideaCardId(lesson.id, sectionIndex);
  return { id, front: (lesson.title + ' — ' + (section.heading || 'idee')).slice(0, 500), back: String(section.text ?? section.body ?? '').slice(0, 5000), review: null };
}

// ---- Training by sections (the learner picks volumes/chapters; one exercise at a time; a summary at the end)
// Where an item lives: lesson → module (chapter) → track (volume). The first lesson/track that contains it wins.
export function itemPlaces(index) {
  const lessonOf = lessonOfItems(index), trackOf = new Map();
  for (const t of vals(index.tracks)) for (const mid of arr(t.moduleIds)) if (!trackOf.has(mid)) trackOf.set(mid, t);
  const out = new Map();
  for (const it of vals(index.items)) {
    const l = lessonOf.get(it.id), m = l ? index.modules.get(l.moduleId) : null, t = m ? trackOf.get(m.id) : null;
    out.set(it.id, { lesson: l ?? null, module: m ?? null, track: t ?? null });
  }
  return out;
}
export const SECTION_KINDS = Object.freeze({ toate: 'Toate exercițiile', noi: 'Doar cele neîncercate', greseli: 'Doar cele greșite ultima dată', transfer: 'Doar aplicare în situații noi (transfer)', scrise: 'Doar exerciții scrise (autoevaluare)' });
// Items of the chosen chapters, filtered by kind, prioritised (untried → wrong → rest) and interleaved across chapters.
export function sectionItems(state, index, { moduleIds = [], kind = 'toate', limit = 20, now = Date.now() } = {}) {
  const want = new Set(moduleIds), places = itemPlaces(index), last = latestAttempts(state, index);
  let pool = vals(index.items).filter(it => practiceable(it) && want.has(places.get(it.id)?.module?.id));
  if (kind === 'noi') pool = pool.filter(it => !last.has(it.id));
  else if (kind === 'greseli') pool = pool.filter(it => last.get(it.id)?.result === 'incorrect');
  else if (kind === 'transfer') pool = pool.filter(it => it.purpose === 'transfer');
  else if (kind === 'scrise') pool = pool.filter(isOpen);
  const rank = it => { const a = last.get(it.id); return !a ? 0 : a.result === 'incorrect' ? 1 : a.result === 'self-assessed' ? 2 : 3; };
  const seed = daySeed(now) >>> 0, hsh = id => { let x = seed; for (const ch of id) x = Math.imul(x ^ ch.charCodeAt(0), 2654435761) >>> 0; return x; };
  const sorted = pool.sort((a, b) => rank(a) - rank(b) || hsh(a.id) - hsh(b.id)).slice(0, Math.max(1, limit));
  return interleave(sorted.map(it => ({ it })), e => places.get(e.it.id)?.module?.id ?? 'x').map(e => e.it);
}
// Result of a series: the FIRST attempt at each item made after the series started (answering twice never counts twice).
export function seriesSummary(state, index, { itemIds = [], startedAt, skipped = [] }) {
  const since = Date.parse(startedAt), ids = new Set(itemIds), first = new Map(), places = itemPlaces(index);
  for (const a of [...arr(state.attempts)].sort((x, y) => Date.parse(x.at) - Date.parse(y.at))) {
    if (!ids.has(a.itemId) || Date.parse(a.at) < since || first.has(a.itemId)) continue;
    const it = index.items.get(a.itemId); if (!it || a.itemRev !== it.rev) continue;
    first.set(a.itemId, a);
  }
  const rows = [...first.values()], count = r => rows.filter(a => a.result === r).length;
  const correct = count('correct'), incorrect = count('incorrect'), partial = count('partial'), selfAssessed = count('self-assessed');
  const graded = correct + incorrect + partial;
  const bySection = new Map();
  for (const a of rows) {
    const p = places.get(a.itemId), key = p?.module?.id ?? 'altele';
    const s = bySection.get(key) ?? { moduleId: key, title: p?.module?.title ?? 'Alte exerciții', volume: p?.track?.title ?? '', answered: 0, correct: 0, graded: 0 };
    s.answered++; if (a.result === 'correct') s.correct++; if (['correct', 'incorrect', 'partial'].includes(a.result)) s.graded++;
    bySection.set(key, s);
  }
  return { total: itemIds.length, answered: rows.length, skipped: arr(skipped).filter(id => !first.has(id)).length, correct, incorrect, partial, selfAssessed,
    accuracy: graded ? correct / graded : null, wrongIds: rows.filter(a => a.result !== 'correct' && a.result !== 'self-assessed').map(a => a.itemId), bySection: [...bySection.values()] };
}
// Overall progress per volume and chapter, derived from recorded activity only (nothing stored separately).
export function sectionProgress(state, index) {
  const last = latestAttempts(state, index), done = new Set(arr(state.completed).map(c => c.id));
  return volumes(index).map(({ track, modules }) => {
    const chapters = modules.map(({ module: m, lessons }) => {
      const items = lessons.flatMap(l => arr(l.itemIds)).map(id => index.items.get(id)).filter(practiceable);
      const tried = items.filter(it => last.has(it.id)), right = tried.filter(it => last.get(it.id).result === 'correct' || last.get(it.id).result === 'self-assessed');
      return { id: m.id, title: m.title, lessons: lessons.length, lessonsDone: lessons.filter(l => done.has(l.id)).length, items: items.length, tried: tried.length, right: right.length };
    });
    const sum = k => chapters.reduce((n, c) => n + c[k], 0);
    return { id: track.id, title: track.title, chapters, lessons: sum('lessons'), lessonsDone: sum('lessonsDone'), items: sum('items'), tried: sum('tried'), right: sum('right') };
  });
}
