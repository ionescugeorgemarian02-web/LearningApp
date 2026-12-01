// Exercise engine: grading for the item types defined by contract v2, self-assessment against rubrics, and the branched-simulation state machine.
// Pure functions only (no DOM, no storage). Nothing here judges free text: rewrite / open-response are NEVER auto-graded;
// they are completed through explicit rubric self-assessment (contract: «niciodată autoEvaluate»), and the result is recorded as `self-assessed`.
export const AUTO_TYPES = ['single-choice', 'multi-choice', 'error-spotting', 'ordering', 'matching', 'cloze'];
export const OPEN_TYPES = ['rewrite', 'open-response'];
export const isAutoGraded = item => AUTO_TYPES.includes(item?.type);
export const isOpen = item => OPEN_TYPES.includes(item?.type);

const arr = x => (Array.isArray(x) ? x : []);
const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
// Cloze comparison: NFC, trimmed, case-insensitive (ro), whitespace collapsed, diacritics ignored (phone keyboards).
export const normAnswer = v => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC').toLocaleLowerCase('ro').replace(/\s+/g, ' ').trim();

export function clozeParts(prompt) {            // "Text {{1}} mai text {{2}}" -> [{text}, {blank:0}, {text}, {blank:1}]
  const out = []; let last = 0;
  for (const m of String(prompt).matchAll(/\{\{(\d+)\}\}/g)) { if (m.index > last) out.push({ text: prompt.slice(last, m.index) }); out.push({ blank: Number(m[1]) - 1 }); last = m.index + m[0].length; }
  if (last < prompt.length) out.push({ text: prompt.slice(last) });
  return out;
}

// Returns null when the response is complete enough to grade, otherwise a Romanian message.
export function responseProblem(item, r) {
  if (!isObj(r)) return 'Răspuns lipsă.';
  switch (item.type) {
    case 'single-choice': return arr(r.selected).length === 1 ? null : 'Alege o variantă.';
    case 'multi-choice': case 'error-spotting': return arr(r.selected).length >= 1 ? null : 'Alege cel puțin o variantă.';
    case 'ordering': return arr(r.order).length === arr(item.sequence).length ? null : 'Ordonează toți pașii.';
    case 'matching': return arr(r.pairs).length === arr(item.pairs).length ? null : 'Potrivește toate elementele.';
    case 'cloze': return arr(r.answers).length === arr(item.blanks).length && r.answers.every(a => String(a ?? '').trim()) ? null : 'Completează toate golurile.';
    default: return 'Acest tip de exercițiu se evaluează prin autoevaluare.';
  }
}

// Automatic grading. Returns { result: 'correct'|'incorrect', score: 0..1, detail }. Throws for open types or malformed responses.
export function gradeItem(item, r) {
  if (!isAutoGraded(item)) throw new Error('Tipul «' + item?.type + '» nu se evaluează automat.');
  const p = responseProblem(item, r); if (p) throw new Error(p);
  let score, detail = {};
  if (item.type === 'single-choice' || item.type === 'multi-choice' || item.type === 'error-spotting') {
    const opts = arr(item.options), ids = new Set(opts.map(o => o.id)), sel = new Set(r.selected);
    if ([...sel].some(id => !ids.has(id)) || sel.size !== r.selected.length) throw new Error('Variantă necunoscută sau repetată.');
    const right = opts.filter(o => o.correct).map(o => o.id), hits = right.filter(id => sel.has(id)).length, wrong = [...sel].filter(id => !right.includes(id)).length;
    score = Math.max(0, (hits - wrong) / right.length); detail = { missed: right.filter(id => !sel.has(id)), extra: [...sel].filter(id => !right.includes(id)) };
    if (item.type === 'single-choice' && sel.size !== 1) throw new Error('Alege o singură variantă.');
  } else if (item.type === 'ordering') {
    const n = arr(item.sequence).length, o = r.order;
    if (!o.every(i => Number.isInteger(i) && i >= 0 && i < n) || new Set(o).size !== n) throw new Error('Ordine invalidă.');
    const ok = o.filter((v, pos) => v === pos).length; score = ok / n; detail = { positionsRight: ok };
  } else if (item.type === 'matching') {
    const n = arr(item.pairs).length, seenL = new Set(), seenR = new Set();
    for (const pr of r.pairs) { if (!Array.isArray(pr) || pr.length !== 2 || !pr.every(i => Number.isInteger(i) && i >= 0 && i < n) || seenL.has(pr[0]) || seenR.has(pr[1])) throw new Error('Potrivire invalidă.'); seenL.add(pr[0]); seenR.add(pr[1]); }
    const ok = r.pairs.filter(([l, rr]) => l === rr).length; score = ok / n; detail = { pairsRight: ok };
  } else { // cloze
    const per = item.blanks.map((variants, j) => arr(variants).some(v => normAnswer(v) === normAnswer(r.answers[j])));
    score = per.filter(Boolean).length / per.length; detail = { blanks: per };
  }
  return { result: score === 1 ? 'correct' : 'incorrect', score, detail };
}

// Guided self-assessment. `scores[i]` must be one of the declared level scores of criterion i. No judgement of the text is made.
export function selfAssess(item, rubric, text, scores) {
  if (!isOpen(item)) throw new Error('Autoevaluarea este doar pentru răspunsuri deschise și reformulări.');
  if (typeof text !== 'string' || !text.trim() || text.length > 10000) throw new Error('Scrie mai întâi răspunsul (max. 10000 de caractere).');
  const crit = arr(rubric?.criteria);
  if (!crit.length || !Array.isArray(scores) || scores.length !== crit.length) throw new Error('Evaluează fiecare criteriu al rubricii.');
  let total = 0, max = 0;
  crit.forEach((c, i) => { const levels = arr(c.levels).map(l => l.score); if (!levels.includes(scores[i])) throw new Error('Alege un nivel pentru fiecare criteriu.'); total += scores[i]; max += Math.max(...levels); });
  return { result: 'self-assessed', score: max ? total / max : 0, response: { text: text.trim(), rubric: { rubricId: rubric.id, rubricRev: rubric.rev, scores: [...scores] } } };
}

let seq = 0;
export const newId = (prefix, now = Date.now(), random = Math.random) => `${prefix}-${now.toString(36)}-${(seq++).toString(36)}${Math.floor(random() * 36 ** 4).toString(36)}`;

// Builds the stored attempt: ties the answer to the exact item and lesson revisions it was given against.
export function buildAttempt({ item, lesson = null, packId = null, response, graded, now = Date.now(), durationSec, id }) {
  const a = { id: id ?? newId('att', now), itemId: item.id, itemRev: item.rev, lessonId: lesson ? lesson.id : null, lessonRev: lesson ? lesson.rev : null, packId: packId ?? lesson?.packId ?? null,
    type: item.type, at: new Date(now).toISOString(), result: graded.result, score: graded.score, response };
  if (Number.isInteger(durationSec) && durationSec >= 0 && durationSec <= 86400) a.durationSec = durationSec;
  return a;
}

// Presentation order; never identical to the correct order when n > 1 (so the exercise is not already solved).
export function shuffledIndices(n, random = Math.random, avoidIdentity = false) {
  const base = Array.from({ length: n }, (_, i) => i);
  for (let tries = 0; tries < 20; tries++) {
    const a = [...base]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (!avoidIdentity || n < 2 || a.some((v, i) => v !== i)) return a;
  }
  return [...base.slice(1), base[0]];
}

// ---------------------------------------------------------------- simulations (branched scenarios)
export function startRun(sim, { packId = null, now = Date.now(), id } = {}) {
  const start = arr(sim.nodes).find(n => n.id === sim.startNodeId); if (!start) throw new Error('Simularea nu are nod de start.');
  const at = new Date(now).toISOString();
  return { id: id ?? newId('run', now), simulationId: sim.id, simulationRev: sim.rev, packId, startedAt: at, updatedAt: at,
    status: start.terminal ? 'finished' : 'in-progress', nodeId: start.id, vars: Object.fromEntries(arr(sim.variables).map(v => [v.id, v.initial])), path: [], endingNodeId: start.terminal ? start.id : null };
}
export const nodeOf = (sim, run) => arr(sim.nodes).find(n => n.id === run.nodeId) ?? null;

// A stored run can be resumed only against the same simulation revision; otherwise it is kept as history but cannot continue.
export function resumable(sim, run) { return !!sim && run.status === 'in-progress' && run.simulationId === sim.id && run.simulationRev === sim.rev && !!nodeOf(sim, run); }

export function choose(sim, run, choiceIdx, now = Date.now()) {
  if (run.status !== 'in-progress') throw new Error('Simularea este încheiată.');
  if (!resumable(sim, run)) throw new Error('Simularea s-a modificat de la începerea parcurgerii; reia-o de la început.');
  const node = nodeOf(sim, run), choice = arr(node.choices)[choiceIdx];
  if (!Number.isInteger(choiceIdx) || !choice) throw new Error('Alegere invalidă.');
  const next = arr(sim.nodes).find(n => n.id === choice.next); if (!next) throw new Error('Nod următor inexistent.');
  const vars = { ...run.vars };
  for (const [k, d] of Object.entries(choice.effects ?? {})) { if (!(k in vars)) throw new Error('Variabilă necunoscută.'); vars[k] = vars[k] + d; }
  const at = new Date(now).toISOString();
  return { ...run, updatedAt: at, vars, nodeId: next.id, path: [...run.path, { nodeId: node.id, choice: choiceIdx, at }], status: next.terminal ? 'finished' : 'in-progress', endingNodeId: next.terminal ? next.id : null };
}

// Recomputes a run from its path: detects a stored run that does not follow the simulation graph.
export function replay(sim, run) {
  let r = startRun(sim, { id: run.id, now: Date.parse(run.startedAt) });
  for (const step of run.path) { if (r.nodeId !== step.nodeId) return { ok: false, why: 'drumul nu urmează graful' }; try { r = choose(sim, r, step.choice, Date.parse(step.at)); } catch (e) { return { ok: false, why: e.message }; } }
  return r.nodeId === run.nodeId && r.status === run.status && JSON.stringify(r.vars) === JSON.stringify(run.vars) ? { ok: true } : { ok: false, why: 'stare diferită de cea recalculată' };
}
