// Guided lesson (G): the ordered list of steps a lesson is walked through, one step per screen. Pure; no DOM, no storage.
// Order (docs/UX_SPECIFICATION.md §0.3), derived only from what the data says:
//   1. the lesson's segments in the author's order, except «summary» segments;
//   2. understanding exercises (purpose retention / practice), in the lesson's order;
//   3. application exercises (purpose transfer), in the lesson's order;
//   4. simulations, then the practical mission;
//   5. the «summary» segments (key ideas), as the conclusion;
//   6. the finish step (status, completion, next actions).
// The data model does not link a segment to a particular exercise, so the flow never claims such a link.
const arr = x => (Array.isArray(x) ? x : []);

export const STEP_LABEL = Object.freeze({ text: 'Explicație', example: 'Exemplu', 'worked-example': 'Exemplu rezolvat', fiction: 'Scenariu fictiv', warning: 'Limite și greșeli frecvente',
  summary: 'Idei esențiale', understand: 'Verifică-ți înțelegerea', apply: 'Aplică într-o situație nouă', simulation: 'Simulare', mission: 'Misiune practică', finish: 'Încheierea lecției' });

export function lessonSteps(lesson, index) {
  if (!lesson) return [];
  const segs = arr(lesson.segments), steps = [];
  segs.forEach((seg, i) => { if (seg.type !== 'summary') steps.push({ kind: 'segment', label: STEP_LABEL[seg.type] ?? 'Explicație', seg, segIndex: i }); });
  const items = arr(lesson.itemIds).map(id => index?.items?.get?.(id)).filter(Boolean);
  for (const it of items) if (it.purpose !== 'transfer') steps.push({ kind: 'item', label: STEP_LABEL.understand, item: it });
  for (const it of items) if (it.purpose === 'transfer') steps.push({ kind: 'item', label: STEP_LABEL.apply, item: it });
  for (const id of arr(lesson.simulationIds)) { const s = index?.simulations?.get?.(id); if (s) steps.push({ kind: 'simulation', label: STEP_LABEL.simulation, sim: s }); }
  if (lesson.missionId) { const m = index?.missions?.get?.(lesson.missionId); if (m) steps.push({ kind: 'mission', label: STEP_LABEL.mission, mission: m }); }
  segs.forEach((seg, i) => { if (seg.type === 'summary') steps.push({ kind: 'segment', label: STEP_LABEL.summary, seg, segIndex: i }); });
  steps.push({ kind: 'finish', label: STEP_LABEL.finish });
  return steps;
}

// Clamp a stored/requested step to the current lesson (a revised lesson may have fewer steps).
export function clampStep(n, steps) {
  const k = Number.isInteger(n) ? n : parseInt(n, 10);
  if (!Number.isFinite(k) || k < 0) return 0;
  return Math.min(k, Math.max(0, steps.length - 1));
}

// Latest attempt (current revision) for each exercise of the lesson: lets a step show what was answered before.
export function lessonAnswers(state, lesson, index) {
  const out = new Map();
  for (const a of arr(state?.attempts)) {
    if (!arr(lesson?.itemIds).includes(a.itemId)) continue;
    const it = index?.items?.get?.(a.itemId); if (!it || a.itemRev !== it.rev) continue;
    const p = out.get(a.itemId); if (!p || Date.parse(a.at) >= Date.parse(p.at)) out.set(a.itemId, a);
  }
  return out;
}

// The lesson that follows in the volume: next in the same chapter, otherwise the first lesson of the next chapter.
export function nextLessonInVolume(lesson, index) {
  if (!lesson) return null;
  const tracks = [...(index?.tracks?.values?.() ?? [])], t = tracks.find(x => arr(x.moduleIds).includes(lesson.moduleId));
  const order = (t ? arr(t.moduleIds) : [lesson.moduleId]).flatMap(mid => arr(index.modules.get(mid)?.lessonIds));
  const i = order.indexOf(lesson.id);
  return i >= 0 && i + 1 < order.length ? index.lessons.get(order[i + 1]) ?? null : null;
}

// Where the lesson sits: volume (track) and chapter (module).
export function lessonPlace(lesson, index) {
  const m = index?.modules?.get?.(lesson?.moduleId) ?? null;
  const t = [...(index?.tracks?.values?.() ?? [])].find(x => arr(x.moduleIds).includes(lesson?.moduleId)) ?? null;
  return { module: m, track: t };
}
