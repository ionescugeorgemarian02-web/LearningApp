// Per-module diagnostic assessments (F4). Uses only the module's own `diagnosticItemIds` that are approved in the active
// catalog; no question is invented. Written items (rewrite / open-response) are left out: their self-assessment needs the
// model answers, which would be feedback during a test meant to give none until the end.
// A diagnostic NEVER unlocks a module and never skips content: its answers enter mastery as evidence of weight 1 only,
// which cannot satisfy the retention and transfer criteria on its own. It only recommends lessons to revisit.
import { isAutoGraded, newId } from './exercises.js';

export const DIAG = Object.freeze({ minPerCompetency: 2, recommendedLength: 8 });

export const diagnosticItems = (index, module) => (module?.diagnosticItemIds ?? []).map(id => index.items.get(id)).filter(i => i && isAutoGraded(i));

export const diagnosticsOf = (state, moduleId) => state.diagnostics.filter(d => d.moduleId === moduleId).sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));

// Current situation of a module's diagnostic: the latest run at the module's current revision, if any.
export function diagnosticStatus(state, index, module) {
  const items = diagnosticItems(index, module), runs = diagnosticsOf(state, module.id);
  const record = [...runs].reverse().find(d => d.moduleRev === module.rev) ?? null;
  const byId = new Map(state.attempts.map(a => [a.id, a]));
  const answered = new Map(); for (const id of record?.attemptIds ?? []) { const a = byId.get(id); if (a) answered.set(a.itemId, a); }
  const pending = record ? record.itemIds.filter(id => !answered.has(id) && index.items.has(id)) : items.map(i => i.id);
  return { items, record, answered, pending, finished: !!record?.finishedAt, outdated: runs.filter(d => d.moduleRev !== module.rev).length, available: items.length > 0 };
}

export function startDiagnostic(module, items, now = Date.now(), id = newId('dg', now)) {
  if (!items.length) throw new Error('Modulul nu are itemi de diagnostic validați.');
  return { id, moduleId: module.id, moduleRev: module.rev, packId: module.packId ?? null, startedAt: new Date(now).toISOString(), finishedAt: null, itemIds: items.map(i => i.id), attemptIds: [] };
}

// State updaters (pure): the attempt and its link to the diagnostic are written in ONE commit, so neither can exist alone.
export function withDiagnosticAttempt(state, recordId, attempt) {
  const rec = state.diagnostics.find(d => d.id === recordId);
  if (!rec || rec.finishedAt) throw new Error('Diagnosticul nu mai este în desfășurare.');
  if (!rec.itemIds.includes(attempt.itemId)) throw new Error('Itemul nu face parte din acest diagnostic.');
  if (attempt.lessonId !== null) throw new Error('Răspunsurile de diagnostic nu aparțin unei lecții.');
  return { ...state, attempts: [...state.attempts, attempt], diagnostics: state.diagnostics.map(d => d.id === recordId ? { ...d, attemptIds: [...d.attemptIds, attempt.id] } : d) };
}
export function withDiagnosticFinished(state, recordId, now = Date.now()) {
  return { ...state, diagnostics: state.diagnostics.map(d => d.id === recordId && !d.finishedAt ? { ...d, finishedAt: new Date(now).toISOString() } : d) };
}

// Report shown after the diagnostic. Competencies with fewer than 2 answered items are reported as WITHOUT sufficient evidence.
export function diagnosticReport(state, index, module, record) {
  const byId = new Map(state.attempts.map(a => [a.id, a])), answers = record.attemptIds.map(id => byId.get(id)).filter(Boolean);
  const per = new Map();
  for (const a of answers) {
    const item = index.items.get(a.itemId); if (!item) continue;
    for (const cid of item.competencyIds ?? []) { if (!per.has(cid)) per.set(cid, { answered: 0, correct: 0 }); const p = per.get(cid); p.answered++; if (a.result === 'correct') p.correct++; }
  }
  const threshold = module.masteryThreshold ?? 0.8, lessons = (module.lessonIds ?? []).map(id => index.lessons.get(id)).filter(Boolean);
  const competencies = [...per].map(([cid, p]) => {
    const sufficient = p.answered >= DIAG.minPerCompetency, ratio = p.correct / p.answered;
    const weak = !sufficient || ratio < threshold;
    const recommended = weak ? lessons.filter(l => (l.itemIds ?? []).some(id => (index.items.get(id)?.competencyIds ?? []).includes(cid))).map(l => ({ id: l.id, title: l.title })) : [];
    return { competencyId: cid, name: index.competencies.get(cid)?.name ?? cid, answered: p.answered, correct: p.correct, sufficient, ratio: sufficient ? ratio : null, recommended };
  });
  const notes = ['Diagnosticul nu deblochează module și nu sare peste lecții: răspunsurile contează doar ca dovezi cu pondere 1.'];
  if (record.itemIds.length < DIAG.recommendedLength) notes.push(`Diagnosticul are ${record.itemIds.length} itemi (recomandat: cel puțin ${DIAG.recommendedLength}); rezultatul este doar orientativ.`);
  if (record.moduleRev !== module.rev) notes.push('Modulul a fost revizuit după acest diagnostic; rezultatul descrie revizia anterioară.');
  return { answered: answers.length, total: record.itemIds.length, correct: answers.filter(a => a.result === 'correct').length, competencies, notes };
}
