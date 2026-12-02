// Compact authoring helpers for the library volumes. They only shape data; defaults (rev, status, rights, provenance,
// AI evidence-audit records) are added by tools/content/build-library.mjs, which then runs the contract validator.
// Nothing here decides truth: every claim lists the exact sources and sections that were consulted.

export const ABS = 'Rezumat (abstract)';                       // locator: the abstract read through OpenAlex/PubMed
export const PUB = 'Descrierea editorială și datele de catalog'; // locator: publisher/catalog page of a book (not the book itself)

// claim(id, text, { ev, inf, conf, sup: [[sourceId, locator = ABS, relation = 'supports']], lim, verdict, why })
export const claim = (id, text, o) => ({ id, text, ...o });

export const concept = (id, name, definition, o = {}) => ({ id, name, definition, claimIds: o.claims ?? [], relatedIds: o.related ?? [], prerequisiteIds: o.prereq ?? [], ...(o.mis ? { misconceptions: o.mis } : {}) });

export const comp = (id, name, description, domain, level, indicators, conceptIds, prerequisiteIds = []) => ({ id, name, description, domain, level, indicators, conceptIds, prerequisiteIds });

export const mod = (id, title, description, o) => ({ id, title, description, competencyIds: o.comps, prerequisiteIds: o.prereq ?? [], lessonIds: o.lessons, diagnosticItemIds: o.diag ?? [], masteryThreshold: o.threshold ?? 0.8, ...(o.chapter ? { chapter: o.chapter } : {}) });

// Segments. T = explanation bound to claims (or an explicit reason why it carries no factual claim).
export const T = (heading, body, claims) => (Array.isArray(claims) ? { type: 'text', heading, body, claimIds: claims } : { type: 'text', heading, body, claimIds: [], claimFreeReason: claims });
// Non-'text' segments may carry claims; a string argument (a reason) means the segment carries none.
const ids = c => (Array.isArray(c) ? c : []);
export const EX = (heading, body, claims) => ({ type: 'example', heading, body, claimIds: ids(claims) });
export const WE = (heading, body, claims) => ({ type: 'worked-example', heading, body, claimIds: ids(claims) });
export const FIC = (heading, body) => ({ type: 'fiction', heading, body, claimIds: [] });
export const WARN = (heading, body, claims) => ({ type: 'warning', heading, body, claimIds: ids(claims) });
export const SUM = (heading, body, claims) => ({ type: 'summary', heading, body, claimIds: ids(claims) });

export const lesson = (id, moduleId, title, minutes, objectives, segments, o = {}) => ({ id, moduleId, title, minutes, objectives, conceptIds: o.concepts ?? [], segments, itemIds: o.items ?? [], cardIds: o.cards ?? [], simulationIds: o.sims ?? [], ...(o.mission ? { missionId: o.mission } : {}), ...(o.guideFor ? { guideFor: o.guideFor } : {}), ...(o.kind ? { kind: o.kind } : {}) });

// Items. options: [[text, correct, feedback], ...]; ids a, b, c... are assigned in order.
const opts = list => list.map(([text, correct, feedback], i) => ({ id: 'abcdefgh'[i], text, correct, feedback }));
const base = (id, type, prompt, o) => ({ id, type, purpose: o.purpose ?? 'practice', difficulty: o.diff ?? 2, prompt, competencyIds: o.comps, conceptIds: o.concepts ?? [], ...(o.time ? { timeLimitSec: o.time } : {}) });
export const sc = (id, prompt, options, o) => ({ ...base(id, 'single-choice', prompt, o), options: opts(options) });
export const mc = (id, prompt, options, o) => ({ ...base(id, 'multi-choice', prompt, o), options: opts(options) });
export const es = (id, prompt, options, o) => ({ ...base(id, 'error-spotting', prompt, o), options: opts(options) });
export const ord = (id, prompt, sequence, explanation, o) => ({ ...base(id, 'ordering', prompt, o), sequence, explanation });
export const match = (id, prompt, pairs, explanation, o) => ({ ...base(id, 'matching', prompt, o), pairs: pairs.map(([left, right]) => ({ left, right })), explanation });
export const cloze = (id, prompt, blanks, explanation, o) => ({ ...base(id, 'cloze', prompt, o), blanks, explanation });
// Written answers: never auto-graded; strong and weak exemplars with commentary + a rubric for honest self-assessment.
export const rw = (id, prompt, rubricId, strong, weak, o) => ({ ...base(id, o.open ? 'open-response' : 'rewrite', o.source ? `${prompt} Textul de rescris: „${o.source}”` : prompt, o), rubricId, exemplars: [{ quality: 'strong', text: strong[0], commentary: strong[1] }, { quality: 'weak', text: weak[0], commentary: weak[1] }], ...(o.source ? { sourceText: o.source } : {}) });

export const card = (id, front, back, conceptId, claims = []) => ({ id, front, back, conceptId, claimIds: claims });
export const rubric = (id, title, criteria) => ({ id, title, criteria: criteria.map(([label, levels]) => ({ label, levels: levels.map(([score, descriptor]) => ({ score, descriptor })) })) });
export const term = (id, term, definition, examples = [], o = {}) => ({ id, term, definition, examples, ...(o.register ? { register: o.register } : {}), ...(o.avoid ? { avoid: o.avoid } : {}) });
export const mission = (id, title, instructions, competencyIds, successCriteria, safeguards) => ({ id, title, instructions, competencyIds, successCriteria, safeguards });
// sim(id, title, context, comps, variables: [[id, label, initial]], nodes: [[id, text, choices | {debrief}]]) — choices: [[text, next, feedback, effects]]
export const sim = (id, title, context, competencyIds, variables, nodes) => ({
  id, title, fictional: true, context, competencyIds, variables: variables.map(([vid, label, initial]) => ({ id: vid, label, initial })), startNodeId: nodes[0][0],
  nodes: nodes.map(([nid, text, x]) => (Array.isArray(x) ? { id: nid, text, terminal: false, choices: x.map(([t, next, feedback, effects]) => ({ text: t, next, feedback, ...(effects ? { effects } : {}) })) } : { id: nid, text, terminal: true, debrief: x.debrief })),
});
