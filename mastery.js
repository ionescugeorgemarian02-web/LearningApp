// Competency mastery and module unlocking (F4). Pure functions; derived from recorded attempts only, never from time spent,
// lessons read or lessons "passed". Thresholds are OPERATIONAL HEURISTICS (docs/CURRICULUM_ARCHITECTURE.md §4.3), to be
// calibrated later — they are not scientific constants and the UI says so.
//
// Evidence = one attempt at an item tagged with the competency, at the item's current revision (and current lesson revision).
// Anti-inflation rules (documented choice): per item and per calendar day only the FIRST attempt counts (later same-day
// repeats come after the feedback, so they show recall of the feedback, not learning); per item only the 3 most recent
// counted days are kept. A single item answered on 50 days therefore contributes at most 3 pieces of evidence.
//
// Weights: diagnostic 1 · transfer item 2 · delayed retrieval (≥ 24 h after the first attempt at that revision) 1.5 ·
// same-day retrieval 0.5; each weight halves every 30 days (recency). Score = attempt score (0–1).
// Self-assessments (rewrite, open-response) are NOT correct answers: their weight is capped so that they make up at most 25%
// of the weighted mean, they never count as valid attempts, retention or transfer, and they are reported separately.
//
// Status: insufficient-evidence (< 6 valid auto-graded attempts — no percentage is shown) · in-progress (enough evidence,
// a criterion is not met) · mastered (≥ 6 valid, ≥ 2 retention, ≥ 1 transfer, weighted mean ≥ module masteryThreshold) ·
// consolidated (mastered, and NEW correct retention/transfer evidence ≥ 14 days after mastery was first reached).
import { isAutoGraded } from './exercises.js';
import { dayKey } from './core.js';
import { buildContext, currentAttempts, DAY_MS } from './scheduler.js';

export const MASTERY = Object.freeze({ minValid: 6, minRetention: 2, minTransfer: 1, defaultThreshold: 0.8, halfLifeDays: 30, consolidationDays: 14, selfCap: 0.25, maxDaysPerItem: 3, retentionGapMs: DAY_MS,
  weights: Object.freeze({ diagnostic: 1, transfer: 2, delayed: 1.5, sameDay: 0.5 }) });
export const STATUS_LABEL = { 'insufficient-evidence': 'Dovezi insuficiente', 'in-progress': 'În curs', mastered: 'Stăpânit', consolidated: 'Consolidat' };
export const MASTERED = new Set(['mastered', 'consolidated']);

// Strictest threshold among the modules that teach the competency (default 0.8).
export function thresholdFor(index, cid) {
  let th = null;
  for (const m of index.modules.values()) if ((m.competencyIds ?? []).includes(cid) && typeof m.masteryThreshold === 'number') th = Math.max(th ?? 0, m.masteryThreshold);
  return th ?? MASTERY.defaultThreshold;
}

// All counted evidence of one competency (per item: first attempt of each day; the 3-day cap is applied at evaluation time).
export function competencyEvidence(ctx, cid) {
  const ev = [];
  for (const item of ctx.index.items.values()) {
    if (!(item.competencyIds ?? []).includes(cid)) continue;
    const atts = currentAttempts(ctx, item); if (!atts.length) continue;
    const first = Date.parse(atts[0].at), auto = isAutoGraded(item), days = new Set();
    for (const a of atts) {
      const at = Date.parse(a.at), day = dayKey(at); if (days.has(day)) continue; days.add(day);
      const diagnostic = ctx.diagnosticAttempts.has(a.id) || item.purpose === 'diagnostic', transfer = !diagnostic && item.purpose === 'transfer', delayed = at - first >= MASTERY.retentionGapMs;
      const kind = diagnostic ? 'diagnostic' : transfer ? 'transfer' : delayed ? 'delayed' : 'sameDay';
      const correct = auto && a.result === 'correct';
      ev.push({ itemId: item.id, attemptId: a.id, t: at, day, kind, weight: MASTERY.weights[kind], auto, score: typeof a.score === 'number' ? a.score : a.result === 'correct' ? 1 : 0,
        correct, retention: correct && delayed && !diagnostic, transfer: correct && transfer });
    }
  }
  return ev.sort((x, y) => x.t - y.t);
}

// Evaluates the evidence as it stood at time T (recency relative to T). Pure; used for "now" and for finding when mastery began.
export function evaluate(evidence, threshold, T) {
  const perItem = new Map();
  for (const e of evidence) if (e.t <= T) { if (!perItem.has(e.itemId)) perItem.set(e.itemId, []); perItem.get(e.itemId).push(e); }
  const use = [...perItem.values()].flatMap(list => list.slice(-MASTERY.maxDaysPerItem));
  const decay = e => e.weight * 0.5 ** ((T - e.t) / (MASTERY.halfLifeDays * DAY_MS));
  let Wa = 0, Sa = 0, Ws = 0, Ss = 0;
  for (const e of use) { const w = decay(e); if (e.auto) { Wa += w; Sa += w * e.score; } else { Ws += w; Ss += w * e.score; } }
  const k = Ws > 0 ? Math.min(1, (MASTERY.selfCap / (1 - MASTERY.selfCap)) * Wa / Ws) : 0;
  const W = Wa + k * Ws, mean = W > 0 ? (Sa + k * Ss) / W : null;
  const auto = use.filter(e => e.auto);
  const counts = { valid: auto.length, retention: auto.filter(e => e.retention).length, transfer: auto.filter(e => e.transfer).length, diagnostic: auto.filter(e => e.kind === 'diagnostic').length,
    sameDay: auto.filter(e => e.kind === 'sameDay').length, delayed: auto.filter(e => e.kind === 'delayed').length, selfAssessed: use.length - auto.length, items: perItem.size };
  const met = counts.valid >= MASTERY.minValid && counts.retention >= MASTERY.minRetention && counts.transfer >= MASTERY.minTransfer && mean !== null && mean + 1e-9 >= threshold;
  return { counts, mean, selfShare: W > 0 ? (k * Ws) / W : 0, met, used: use };
}

export function competencyMastery(ctxOrState, index, cid, now = Date.now()) {
  const ctx = ctxOrState.byItem ? ctxOrState : buildContext(ctxOrState, index);
  const threshold = thresholdFor(index, cid), ev = competencyEvidence(ctx, cid), cur = evaluate(ev, threshold, now);
  let masteredAt = null;
  if (cur.met) { for (const e of ev) if (e.t <= now && evaluate(ev, threshold, e.t).met) { masteredAt = e.t; break; } if (masteredAt === null) masteredAt = now; }
  const reconfirmed = cur.met && cur.used.some(e => (e.retention || e.transfer) && e.t >= masteredAt + MASTERY.consolidationDays * DAY_MS);
  const status = cur.counts.valid < MASTERY.minValid ? 'insufficient-evidence' : !cur.met ? 'in-progress' : reconfirmed ? 'consolidated' : 'mastered';
  const hasTransferItem = [...index.items.values()].some(i => (i.competencyIds ?? []).includes(cid) && i.purpose === 'transfer' && isAutoGraded(i));
  const reasons = [];
  const c = cur.counts;
  if (c.valid < MASTERY.minValid) reasons.push(`${c.valid} din minimum ${MASTERY.minValid} încercări valide evaluate automat`);
  if (c.retention < MASTERY.minRetention) reasons.push(`${c.retention} din ${MASTERY.minRetention} dovezi de retenție (răspuns corect la cel puțin o zi după prima încercare)`);
  if (c.transfer < MASTERY.minTransfer) reasons.push(hasTransferItem ? `${c.transfer} din ${MASTERY.minTransfer} dovezi de transfer` : 'biblioteca nu are încă un exercițiu de transfer evaluat automat pentru această competență, deci stăpânirea nu poate fi confirmată');
  if (c.valid >= MASTERY.minValid && cur.mean !== null && cur.mean + 1e-9 < threshold) reasons.push(`media ponderată ${Math.round(cur.mean * 100)}% sub pragul de ${Math.round(threshold * 100)}%`);
  if (status === 'mastered') reasons.push(`consolidarea cere dovezi noi după ${new Date(masteredAt + MASTERY.consolidationDays * DAY_MS).toLocaleDateString('ro-RO')}`);
  return { competencyId: cid, status, label: STATUS_LABEL[status], threshold, counts: c,
    mean: status === 'insufficient-evidence' ? null : cur.mean, selfShare: cur.selfShare, masteredAt: cur.met ? masteredAt : null, reasons, hasTransferItem };
}

export function allMastery(state, index, now = Date.now(), ctx = buildContext(state, index)) {
  const out = new Map();
  for (const cid of index.competencies.keys()) out.set(cid, competencyMastery(ctx, index, cid, now));
  return out;
}

// ---------------------------------------------------------------- module unlocking
// Dependencies of a module: its prerequisite modules (their competencies must be mastered) plus the prerequisite
// competencies of its own competencies when another installed module teaches them. A prerequisite competency that no
// installed module teaches cannot be practised: it is reported as `unverifiable`, never as an impossible lock.
export function moduleDependencies(index) {
  const teaches = new Map();
  for (const m of index.modules.values()) for (const c of m.competencyIds ?? []) { if (!teaches.has(c)) teaches.set(c, []); teaches.get(c).push(m.id); }
  const deps = new Map();
  for (const m of index.modules.values()) {
    const own = new Set(m.competencyIds ?? []), required = new Set(), viaModules = new Set(), missingModules = [], unverifiable = new Set();
    for (const p of m.prerequisiteIds ?? []) {
      const pm = index.modules.get(p);
      if (!pm) { missingModules.push(p); continue; }
      viaModules.add(p); for (const c of pm.competencyIds ?? []) if (!own.has(c)) required.add(c);
    }
    for (const c of own) for (const pc of index.competencies.get(c)?.prerequisiteIds ?? []) {
      if (own.has(pc)) continue;
      const by = (teaches.get(pc) ?? []).filter(x => x !== m.id);
      if (by.length) { required.add(pc); by.forEach(x => viaModules.add(x)); } else unverifiable.add(pc);
    }
    deps.set(m.id, { required: [...required], viaModules: [...viaModules], missingModules, unverifiable: [...unverifiable] });
  }
  return deps;
}

// Modules that sit on a dependency cycle (a module that, directly or indirectly, requires itself). Iterative DFS.
export function cyclicModules(deps) {
  const onCycle = new Set();
  for (const start of deps.keys()) {
    const seen = new Set(), stack = [...(deps.get(start)?.viaModules ?? [])];
    while (stack.length) { const x = stack.pop(); if (x === start) { onCycle.add(start); break; } if (seen.has(x)) continue; seen.add(x); stack.push(...(deps.get(x)?.viaModules ?? [])); }
  }
  return onCycle;
}

export function moduleAvailability(index, mastery) {
  const deps = moduleDependencies(index), cyc = cyclicModules(deps), out = new Map();
  for (const m of index.modules.values()) {
    const d = deps.get(m.id), missing = [];
    for (const cid of d.required) { const ms = mastery.get(cid); if (!ms || !MASTERED.has(ms.status)) missing.push({ competencyId: cid, name: index.competencies.get(cid)?.name ?? cid, status: ms?.status ?? 'insufficient-evidence', label: ms?.label ?? STATUS_LABEL['insufficient-evidence'] }); }
    const problems = [];
    if (cyc.has(m.id)) problems.push('Dependență circulară între module: conținutul trebuie corectat; modulul rămâne blocat.');
    for (const p of d.missingModules) problems.push(`Modulul prealabil «${p}» nu este instalat în bibliotecă.`);
    const available = !problems.length && !missing.length;
    out.set(m.id, { available, missing, problems, unverifiable: d.unverifiable, prerequisites: d.viaModules,
      explanation: available ? (d.required.length ? 'Deblocat: competențele prealabile sunt stăpânite.' : 'Disponibil: modulul nu are prerechizite.')
        : [...problems, ...(missing.length ? ['Exersează până la stăpânire: ' + missing.map(x => `${x.name} (${x.label})`).join(', ') + '.'] : [])].join(' ') });
  }
  return out;
}
