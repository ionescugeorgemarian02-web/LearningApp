// LearningApp content contract v2 — deterministic validator.
// Browser- and Node-compatible (no imports). Pure function: validatePack(pack, options) -> report.
// It checks structure, identifiers, references, graphs, rights and language hygiene.
// It does NOT decide whether a claim is true; that is the job of the research protocol.

export const SCHEMA_VERSION = 2;

export const PREFIX = {
  sources: 'src', claims: 'clm', concepts: 'con', competencies: 'cmp', tracks: 'trk', modules: 'mod',
  lessons: 'les', items: 'itm', cards: 'crd', simulations: 'sim', missions: 'mis', rubrics: 'rub', terms: 'trm'
};
export const COLLECTIONS = Object.keys(PREFIX);
export const STATUS = ['draft', 'validated', 'reviewed', 'approved', 'retired'];
export const DISTRIBUTION = ['private', 'public', 'commercial']; // ordered by permissiveness
export const ORIGIN = ['original', 'adapted', 'quoted', 'public-domain'];
export const DOMAINS = ['transversal', 'leadership', 'psychology', 'influence', 'eloquence', 'strategy', 'personal'];
export const SOURCE_KINDS = ['meta-analysis', 'systematic-review', 'primary-study', 'textbook', 'book', 'book-chapter',
  'course', 'historical-philosophical', 'practitioner', 'talk', 'standard', 'other'];
export const EVIDENCE_TYPES = ['empirical-synthesis', 'empirical-primary', 'theoretical-model', 'textbook-consensus',
  'expert-practice', 'philosophical', 'historical', 'contested'];
export const ACCESS = ['open', 'abstract-only', 'paywalled', 'physical', 'unavailable'];
export const REUSE = ['link-only', 'quote-short', 'adapt-noncommercial', 'adapt-commercial'];
export const ITEM_TYPES = ['single-choice', 'multi-choice', 'ordering', 'matching', 'cloze', 'error-spotting', 'rewrite', 'open-response'];
export const ITEM_PURPOSES = ['diagnostic', 'practice', 'retention', 'transfer'];
export const SEGMENT_TYPES = ['text', 'example', 'worked-example', 'fiction', 'warning', 'summary'];

const ID_RE = /^[a-z]{3}\.[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const CEDILLA_RE = /[ŞşŢţ]/; // Ş ş Ţ ţ (cedilla) instead of Ș ș Ț ț (comma below)
const HTML_RE = /<\/?[a-z][^>]*>/i;
// Unicode-aware word boundaries: JS \b treats "î", "ș", "ț" as non-word characters.
const ABSOLUTE_RE = /(?<!\p{L})(întotdeauna|niciodată|garantat\p{L}*|garanteaz\p{L}*|infailibil\p{L}*|dovedit științific|fără excepție|control total|elimin\p{L}* complet|100\s?%)(?!\p{L})/iu;

function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
function isStr(x, max = 20000) { return typeof x === 'string' && x.trim().length > 0 && x.length <= max; }
function isInt(x, lo, hi) { return Number.isInteger(x) && x >= lo && x <= hi; }

export function validatePack(pack, options = {}) {
  const mode = options.mode || 'catalog'; // 'catalog' = only approved content may be active; 'authoring' = any non-retired status
  const errors = [], warnings = [];
  const err = (path, msg) => errors.push({ path, msg });
  const warn = (path, msg) => warnings.push({ path, msg });

  if (!isObj(pack)) { err('$', 'pachetul trebuie să fie un obiect JSON'); return { ok: false, errors, warnings, stats: {} }; }
  if (pack.format !== 'learningapp.pack') err('$.format', 'trebuie să fie "learningapp.pack"');
  if (pack.schemaVersion !== SCHEMA_VERSION) err('$.schemaVersion', `versiune de schemă nesuportată (așteptat ${SCHEMA_VERSION})`);
  const meta = pack.pack;
  if (!isObj(meta)) err('$.pack', 'lipsesc metadatele pachetului');
  else {
    if (!/^pack\.[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(meta.id || '')) err('$.pack.id', 'id de pachet invalid (ex. pack.core-ro)');
    if (!/^\d+\.\d+\.\d+$/.test(meta.version || '')) err('$.pack.version', 'versiunea trebuie să fie semver X.Y.Z');
    if (meta.language !== 'ro') err('$.pack.language', 'limba conținutului trebuie să fie "ro"');
    if (!DISTRIBUTION.includes(meta.distribution)) err('$.pack.distribution', `una din ${DISTRIBUTION.join(', ')}`);
    if (!isStr(meta.title, 200)) err('$.pack.title', 'titlu lipsă');
  }

  // ---- index all entities, check ids and common fields
  const index = new Map(); // id -> {col, e}
  const byCol = {};
  for (const col of COLLECTIONS) {
    const rows = pack[col] ?? [];
    if (!Array.isArray(rows)) { err(`$.${col}`, 'trebuie să fie o listă'); byCol[col] = []; continue; }
    byCol[col] = rows;
    rows.forEach((e, i) => {
      const p = `$.${col}[${i}]`;
      if (!isObj(e)) { err(p, 'înregistrarea trebuie să fie obiect'); return; }
      if (typeof e.id !== 'string' || e.id.length > 80 || !ID_RE.test(e.id)) { err(`${p}.id`, `id invalid: ${JSON.stringify(e.id)}`); return; }
      if (!e.id.startsWith(PREFIX[col] + '.')) err(`${p}.id`, `id-ul din ${col} trebuie să înceapă cu "${PREFIX[col]}."`);
      if (index.has(e.id)) err(`${p}.id`, `id duplicat: ${e.id}`);
      index.set(e.id, { col, e, p });
      if (!isInt(e.rev, 1, 100000)) err(`${p}.rev`, 'rev trebuie să fie întreg >= 1');
      if (!STATUS.includes(e.status)) err(`${p}.status`, `status invalid (${STATUS.join('|')})`);
      if (mode === 'catalog' && e.status !== 'approved' && e.status !== 'retired') err(`${p}.status`, `în catalogul activ intră doar conținut "approved" (este "${e.status}")`);
      const r = e.rights;
      if (!isObj(r)) err(`${p}.rights`, 'drepturile lipsesc');
      else {
        if (!ORIGIN.includes(r.origin)) err(`${p}.rights.origin`, `una din ${ORIGIN.join(', ')}`);
        if (!isStr(r.license, 120)) err(`${p}.rights.license`, 'licența lipsește');
        if (!DISTRIBUTION.includes(r.distribution)) err(`${p}.rights.distribution`, `una din ${DISTRIBUTION.join(', ')}`);
        else if (isObj(meta) && DISTRIBUTION.indexOf(r.distribution) < DISTRIBUTION.indexOf(meta.distribution))
          err(`${p}.rights.distribution`, `entitate "${r.distribution}" într-un pachet "${meta.distribution}"`);
      }
      const pv = e.provenance;
      if (!isObj(pv) || !['human', 'ai', 'ai+human'].includes(pv.createdBy)) err(`${p}.provenance.createdBy`, 'human | ai | ai+human');
      else if (e.status === 'approved' && pv.createdBy !== 'human') {
        const indep = Array.isArray(pv.reviews) && pv.reviews.some(rv => isObj(rv) && rv.independent === true && rv.outcome === 'approved');
        if (!indep) err(`${p}.provenance.reviews`, 'conținut generat cu AI nu poate fi "approved" fără o recenzie independentă aprobată');
      }
    });
  }

  const ref = (path, id, col, required = true) => {
    if (id == null) { if (required) err(path, 'referință lipsă'); return null; }
    const hit = index.get(id);
    if (!hit) { err(path, `referință inexistentă: ${id}`); return null; }
    if (col && hit.col !== col) { err(path, `${id} este în ${hit.col}, nu în ${col}`); return null; }
    if (hit.e.status === 'retired') warn(path, `referință către entitate retrasă: ${id}`);
    return hit.e;
  };
  const refs = (path, ids, col, { min = 0 } = {}) => {
    if (!Array.isArray(ids)) { err(path, 'trebuie să fie listă de id-uri'); return []; }
    if (ids.length < min) err(path, `minimum ${min} referințe`);
    if (new Set(ids).size !== ids.length) err(path, 'referințe duplicate');
    return ids.map((id, i) => ref(`${path}[${i}]`, id, col)).filter(Boolean);
  };
  const text = (path, v, max = 20000, { required = true } = {}) => {
    if (v == null && !required) return;
    if (!isStr(v, max)) { err(path, `text obligatoriu (max ${max} caractere)`); return; }
    if (CEDILLA_RE.test(v)) err(path, 'diacritice cu sedilă (ş/ţ); folosește ș/ț cu virgulă');
    if (v.normalize('NFC') !== v) err(path, 'textul nu este normalizat NFC');
    if (HTML_RE.test(v)) err(path, 'textul nu poate conține HTML');
    if (ABSOLUTE_RE.test(v)) warn(path, `formulare absolută de verificat: "${v.match(ABSOLUTE_RE)[0]}"`);
  };

  // ---- sources
  byCol.sources.forEach((s, i) => {
    if (!isObj(s)) return; const p = `$.sources[${i}]`;
    if (!SOURCE_KINDS.includes(s.kind)) err(`${p}.kind`, `una din ${SOURCE_KINDS.join(', ')}`);
    if (!Array.isArray(s.authors) || !s.authors.length || !s.authors.every(a => isStr(a, 200))) err(`${p}.authors`, 'cel puțin un autor');
    if (!isStr(s.title, 500)) err(`${p}.title`, 'titlul original lipsește');
    if (!(s.year === null || isInt(s.year, -800, 2100))) err(`${p}.year`, 'an invalid (sau null pentru necunoscut)');
    if (s.doi != null && !/^10\.\d{4,9}\/\S+$/.test(s.doi)) err(`${p}.doi`, 'DOI invalid (fără prefix https://doi.org/)');
    if (s.url != null) { try { const u = new URL(s.url); if (u.protocol !== 'https:') err(`${p}.url`, 'doar https'); } catch { err(`${p}.url`, 'URL invalid'); } }
    if (s.doi == null && s.url == null && s.kind !== 'book' && s.kind !== 'historical-philosophical') err(p, 'sursa necesită DOI sau URL verificabil');
    if (!ACCESS.includes(s.access)) err(`${p}.access`, `una din ${ACCESS.join(', ')}`);
    if (!REUSE.includes(s.reuse)) err(`${p}.reuse`, `una din ${REUSE.join(', ')}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.verifiedAt || '')) err(`${p}.verifiedAt`, 'data verificării YYYY-MM-DD');
    if (!Array.isArray(s.consulted)) err(`${p}.consulted`, 'lista secțiunilor consultate efectiv (poate fi goală doar pentru status draft)');
    else if (!s.consulted.length && s.status !== 'draft') err(`${p}.consulted`, 'o sursă folosită trebuie să aibă secțiuni consultate efectiv');
    if (['primary-study', 'meta-analysis', 'systematic-review'].includes(s.kind) && !isStr(s.method, 2000)) warn(`${p}.method`, 'metodologia lipsește pentru o sursă empirică');
    text(`${p}.limitations`, s.limitations, 3000, { required: false });
  });

  // ---- claims
  byCol.claims.forEach((c, i) => {
    if (!isObj(c)) return; const p = `$.claims[${i}]`;
    text(`${p}.text`, c.text, 1500);
    if (!EVIDENCE_TYPES.includes(c.evidenceType)) err(`${p}.evidenceType`, `una din ${EVIDENCE_TYPES.join(', ')}`);
    if (!['causal', 'correlational', 'descriptive', 'normative', 'n/a'].includes(c.inference)) err(`${p}.inference`, 'causal | correlational | descriptive | normative | n/a');
    if (!['high', 'moderate', 'low'].includes(c.confidence)) err(`${p}.confidence`, 'high | moderate | low');
    if (!Array.isArray(c.support) || !c.support.length) { err(`${p}.support`, 'orice afirmație necesită cel puțin o sursă'); return; }
    let supporting = 0;
    c.support.forEach((s, j) => {
      const sp = `${p}.support[${j}]`;
      if (!isObj(s)) { err(sp, 'obiect {sourceId, locator, relation}'); return; }
      const src = ref(`${sp}.sourceId`, s.sourceId, 'sources');
      if (!isStr(s.locator, 300)) err(`${sp}.locator`, 'locator obligatoriu (capitol, secțiune, pagină, tabel)');
      if (!['supports', 'qualifies', 'contradicts'].includes(s.relation)) err(`${sp}.relation`, 'supports | qualifies | contradicts');
      if (s.relation === 'supports') supporting++;
      if (src && c.evidenceType?.startsWith('empirical') && s.relation === 'supports' &&
        !['primary-study', 'meta-analysis', 'systematic-review', 'textbook'].includes(src.kind))
        err(`${sp}.sourceId`, `afirmație empirică susținută de o sursă de tip "${src.kind}"`);
    });
    if (!supporting && c.evidenceType !== 'contested') err(`${p}.support`, 'nicio sursă cu relation="supports"');
    if (c.inference === 'causal' && c.evidenceType === 'empirical-primary' && c.confidence === 'high') warn(p, 'cauzalitate cu încredere ridicată dintr-un singur studiu primar');
    if (c.evidenceType === 'contested' && !c.support.some(s => s?.relation === 'contradicts')) warn(`${p}.support`, 'afirmație contestată fără sursa care o contrazice');
    text(`${p}.limitations`, c.limitations, 2000, { required: c.evidenceType !== 'philosophical' && c.evidenceType !== 'historical' });
  });

  // ---- concepts & competencies (with DAG checks)
  const graph = {};
  byCol.concepts.forEach((c, i) => {
    if (!isObj(c)) return; const p = `$.concepts[${i}]`;
    text(`${p}.name`, c.name, 200); text(`${p}.definition`, c.definition, 2000);
    refs(`${p}.claimIds`, c.claimIds ?? [], 'claims');
    refs(`${p}.relatedIds`, c.relatedIds ?? [], 'concepts');
    refs(`${p}.prerequisiteIds`, c.prerequisiteIds ?? [], 'concepts');
    graph[c.id] = c.prerequisiteIds ?? [];
    (c.misconceptions ?? []).forEach((m, j) => text(`${p}.misconceptions[${j}]`, m, 600));
  });
  byCol.competencies.forEach((c, i) => {
    if (!isObj(c)) return; const p = `$.competencies[${i}]`;
    text(`${p}.name`, c.name, 200); text(`${p}.description`, c.description, 2000);
    if (!DOMAINS.includes(c.domain)) err(`${p}.domain`, `una din ${DOMAINS.join(', ')}`);
    if (!isInt(c.level, 1, 5)) err(`${p}.level`, 'nivel 1–5');
    if (!Array.isArray(c.indicators) || !c.indicators.length) err(`${p}.indicators`, 'cel puțin un indicator observabil');
    else c.indicators.forEach((x, j) => text(`${p}.indicators[${j}]`, x, 400));
    refs(`${p}.prerequisiteIds`, c.prerequisiteIds ?? [], 'competencies');
    refs(`${p}.conceptIds`, c.conceptIds ?? [], 'concepts', { min: 1 });
    graph[c.id] = c.prerequisiteIds ?? [];
  });

  // ---- tracks & modules
  byCol.tracks.forEach((t, i) => {
    if (!isObj(t)) return; const p = `$.tracks[${i}]`;
    text(`${p}.title`, t.title, 200); refs(`${p}.moduleIds`, t.moduleIds, 'modules', { min: 1 });
  });
  byCol.modules.forEach((m, i) => {
    if (!isObj(m)) return; const p = `$.modules[${i}]`;
    text(`${p}.title`, m.title, 200); text(`${p}.description`, m.description, 2000);
    refs(`${p}.competencyIds`, m.competencyIds, 'competencies', { min: 1 });
    refs(`${p}.prerequisiteIds`, m.prerequisiteIds ?? [], 'modules');
    refs(`${p}.lessonIds`, m.lessonIds, 'lessons', { min: 1 });
    refs(`${p}.diagnosticItemIds`, m.diagnosticItemIds ?? [], 'items');
    if (!(typeof m.masteryThreshold === 'number' && m.masteryThreshold >= 0.5 && m.masteryThreshold <= 1)) err(`${p}.masteryThreshold`, 'prag de stăpânire între 0.5 și 1');
    graph[m.id] = m.prerequisiteIds ?? [];
  });

  // ---- lessons
  byCol.lessons.forEach((l, i) => {
    if (!isObj(l)) return; const p = `$.lessons[${i}]`;
    text(`${p}.title`, l.title, 200);
    const mod = ref(`${p}.moduleId`, l.moduleId, 'modules');
    if (mod && Array.isArray(mod.lessonIds) && !mod.lessonIds.includes(l.id)) err(`${p}.moduleId`, `modulul ${l.moduleId} nu listează lecția`);
    if (!isInt(l.minutes, 2, 60)) err(`${p}.minutes`, 'durată 2–60 minute');
    if (!Array.isArray(l.objectives) || !l.objectives.length) err(`${p}.objectives`, 'cel puțin un obiectiv');
    else l.objectives.forEach((o, j) => text(`${p}.objectives[${j}]`, o, 300));
    refs(`${p}.conceptIds`, l.conceptIds ?? [], 'concepts');
    if (!Array.isArray(l.segments) || !l.segments.length) err(`${p}.segments`, 'cel puțin un segment');
    else l.segments.forEach((s, j) => {
      const sp = `${p}.segments[${j}]`;
      if (!isObj(s) || !SEGMENT_TYPES.includes(s.type)) { err(`${sp}.type`, `una din ${SEGMENT_TYPES.join(', ')}`); return; }
      text(`${sp}.body`, s.body, 6000); text(`${sp}.heading`, s.heading, 200, { required: false });
      const claims = refs(`${sp}.claimIds`, s.claimIds ?? [], 'claims');
      if (s.type === 'fiction' && claims.length) err(`${sp}.claimIds`, 'un exemplu fictiv nu poate fi prezentat ca dovadă');
      if (s.type === 'text' && !claims.length && !isStr(s.claimFreeReason, 300)) err(`${sp}.claimIds`, 'segment explicativ fără afirmații legate; adaugă claimIds sau claimFreeReason');
    });
    const items = refs(`${p}.itemIds`, l.itemIds, 'items', { min: 2 });
    if (items.length && !items.some(it => it.purpose === 'transfer')) warn(`${p}.itemIds`, 'lecția nu are niciun exercițiu de transfer');
    refs(`${p}.cardIds`, l.cardIds ?? [], 'cards'); refs(`${p}.simulationIds`, l.simulationIds ?? [], 'simulations');
    if (l.missionId != null) ref(`${p}.missionId`, l.missionId, 'missions');
  });

  // ---- items
  byCol.items.forEach((it, i) => {
    if (!isObj(it)) return; const p = `$.items[${i}]`;
    if (!ITEM_TYPES.includes(it.type)) { err(`${p}.type`, `una din ${ITEM_TYPES.join(', ')}`); return; }
    if (!ITEM_PURPOSES.includes(it.purpose)) err(`${p}.purpose`, `una din ${ITEM_PURPOSES.join(', ')}`);
    if (!isInt(it.difficulty, 1, 5)) err(`${p}.difficulty`, '1–5');
    text(`${p}.prompt`, it.prompt, 3000);
    refs(`${p}.competencyIds`, it.competencyIds, 'competencies', { min: 1 });
    refs(`${p}.conceptIds`, it.conceptIds ?? [], 'concepts');
    if (it.timeLimitSec != null && !isInt(it.timeLimitSec, 15, 1800)) err(`${p}.timeLimitSec`, '15–1800 secunde');
    const opts = it.options;
    if (['single-choice', 'multi-choice', 'error-spotting'].includes(it.type)) {
      if (!Array.isArray(opts) || opts.length < 2 || opts.length > 8) { err(`${p}.options`, '2–8 opțiuni'); return; }
      const ids = new Set();
      opts.forEach((o, j) => {
        const op = `${p}.options[${j}]`;
        if (!isObj(o) || !/^[a-z0-9]{1,8}$/.test(o.id || '') || ids.has(o.id)) err(`${op}.id`, 'id de opțiune unic, scurt'); else ids.add(o.id);
        text(`${op}.text`, o?.text, 1000); text(`${op}.feedback`, o?.feedback, 1500);
        if (typeof o?.correct !== 'boolean') err(`${op}.correct`, 'boolean obligatoriu');
      });
      const n = opts.filter(o => o?.correct === true).length;
      if (it.type === 'single-choice' && n !== 1) err(`${p}.options`, 'exact o opțiune corectă');
      if (it.type !== 'single-choice' && n < 1) err(`${p}.options`, 'cel puțin o opțiune corectă');
      if (it.type === 'multi-choice' && n === opts.length) err(`${p}.options`, 'toate opțiunile corecte nu discriminează');
    } else if (it.type === 'ordering') {
      if (!Array.isArray(it.sequence) || it.sequence.length < 3) err(`${p}.sequence`, 'cel puțin 3 pași în ordinea corectă');
      else it.sequence.forEach((s, j) => text(`${p}.sequence[${j}]`, s, 500));
      text(`${p}.explanation`, it.explanation, 2000);
    } else if (it.type === 'matching') {
      if (!Array.isArray(it.pairs) || it.pairs.length < 2) err(`${p}.pairs`, 'cel puțin 2 perechi');
      else it.pairs.forEach((pr, j) => { text(`${p}.pairs[${j}].left`, pr?.left, 300); text(`${p}.pairs[${j}].right`, pr?.right, 300); });
      text(`${p}.explanation`, it.explanation, 2000);
    } else if (it.type === 'cloze') {
      if (!/\{\{\d+\}\}/.test(it.prompt || '')) err(`${p}.prompt`, 'cloze necesită goluri {{1}}');
      if (!Array.isArray(it.blanks) || !it.blanks.length) err(`${p}.blanks`, 'lista variantelor acceptate pentru fiecare gol');
      else it.blanks.forEach((b, j) => { if (!Array.isArray(b) || !b.length || !b.every(x => isStr(x, 120))) err(`${p}.blanks[${j}]`, 'variante acceptate (text)'); });
      text(`${p}.explanation`, it.explanation, 2000);
    } else { // rewrite, open-response: never auto-graded; guided self-assessment
      ref(`${p}.rubricId`, it.rubricId, 'rubrics');
      if (!Array.isArray(it.exemplars) || !it.exemplars.some(e => e?.quality === 'strong') || !it.exemplars.some(e => e?.quality === 'weak'))
        err(`${p}.exemplars`, 'necesită cel puțin un exemplu puternic și unul slab, comentate');
      else it.exemplars.forEach((e, j) => { text(`${p}.exemplars[${j}].text`, e.text, 3000); text(`${p}.exemplars[${j}].commentary`, e.commentary, 2000); });
      if (it.autoGraded === true) err(`${p}.autoGraded`, 'răspunsurile deschise nu pot fi marcate ca evaluate automat');
    }
  });

  // ---- cards, rubrics, terms, missions
  byCol.cards.forEach((c, i) => { if (!isObj(c)) return; const p = `$.cards[${i}]`; text(`${p}.front`, c.front, 600); text(`${p}.back`, c.back, 1500); ref(`${p}.conceptId`, c.conceptId, 'concepts'); refs(`${p}.claimIds`, c.claimIds ?? [], 'claims'); });
  byCol.rubrics.forEach((r, i) => {
    if (!isObj(r)) return; const p = `$.rubrics[${i}]`; text(`${p}.title`, r.title, 200);
    if (!Array.isArray(r.criteria) || !r.criteria.length) { err(`${p}.criteria`, 'cel puțin un criteriu'); return; }
    r.criteria.forEach((c, j) => {
      const cp = `${p}.criteria[${j}]`; text(`${cp}.label`, c?.label, 200);
      if (!Array.isArray(c?.levels) || c.levels.length < 2) err(`${cp}.levels`, 'cel puțin 2 niveluri descrise');
      else { c.levels.forEach((l, k) => { if (!isInt(l?.score, 0, 4)) err(`${cp}.levels[${k}].score`, '0–4'); text(`${cp}.levels[${k}].descriptor`, l?.descriptor, 500); });
        if (new Set(c.levels.map(l => l?.score)).size !== c.levels.length) err(`${cp}.levels`, 'scoruri duplicate'); }
    });
  });
  byCol.terms.forEach((t, i) => { if (!isObj(t)) return; const p = `$.terms[${i}]`; text(`${p}.term`, t.term, 120); text(`${p}.definition`, t.definition, 1000); (t.examples ?? []).forEach((x, j) => text(`${p}.examples[${j}]`, x, 500)); });
  byCol.missions.forEach((m, i) => {
    if (!isObj(m)) return; const p = `$.missions[${i}]`; text(`${p}.title`, m.title, 200); text(`${p}.instructions`, m.instructions, 4000);
    refs(`${p}.competencyIds`, m.competencyIds, 'competencies', { min: 1 });
    if (!Array.isArray(m.successCriteria) || !m.successCriteria.length) err(`${p}.successCriteria`, 'criterii observabile obligatorii');
    if (!Array.isArray(m.safeguards) || !m.safeguards.length) err(`${p}.safeguards`, 'limite etice și de siguranță obligatorii');
  });

  // ---- simulations: branched graph integrity
  byCol.simulations.forEach((s, i) => {
    if (!isObj(s)) return; const p = `$.simulations[${i}]`;
    text(`${p}.title`, s.title, 200); text(`${p}.context`, s.context, 3000);
    if (s.fictional !== true) err(`${p}.fictional`, 'simulările sunt scenarii fictive și trebuie marcate fictional: true');
    refs(`${p}.competencyIds`, s.competencyIds, 'competencies', { min: 1 });
    const vars = new Map((s.variables ?? []).map(v => [v?.id, v]));
    (s.variables ?? []).forEach((v, j) => { if (!isObj(v) || !/^[a-z][a-zA-Z0-9]{0,30}$/.test(v.id || '') || !isStr(v.label, 80) || !Number.isFinite(v.initial)) err(`${p}.variables[${j}]`, '{id, label, initial}'); });
    if (!Array.isArray(s.nodes) || s.nodes.length < 3) { err(`${p}.nodes`, 'minimum 3 noduri'); return; }
    const nodes = new Map();
    s.nodes.forEach((n, j) => { if (!isObj(n) || !/^[a-z0-9-]{1,40}$/.test(n.id || '') || nodes.has(n.id)) err(`${p}.nodes[${j}].id`, 'id de nod unic'); else nodes.set(n.id, n); });
    if (!nodes.has(s.startNodeId)) err(`${p}.startNodeId`, 'nodul de start nu există');
    let terminals = 0;
    s.nodes.forEach((n, j) => {
      if (!isObj(n)) return; const np = `${p}.nodes[${j}]`; text(`${np}.text`, n.text, 3000);
      const choices = n.choices ?? [];
      if (n.terminal === true) { terminals++; if (choices.length) err(`${np}.choices`, 'un nod final nu poate avea opțiuni'); text(`${np}.debrief`, n.debrief, 3000); }
      else if (choices.length < 2) err(`${np}.choices`, 'un nod nefinal necesită cel puțin 2 opțiuni');
      choices.forEach((c, k) => {
        const cp = `${np}.choices[${k}]`; text(`${cp}.text`, c?.text, 600); text(`${cp}.feedback`, c?.feedback, 1500);
        if (!nodes.has(c?.next)) err(`${cp}.next`, `nod inexistent: ${c?.next}`);
        for (const v of Object.keys(c?.effects ?? {})) if (!vars.has(v)) err(`${cp}.effects`, `variabilă nedeclarată: ${v}`);
      });
    });
    if (terminals < 2) err(`${p}.nodes`, 'cel puțin 2 finaluri diferite');
    const seen = new Set(), stack = [s.startNodeId];
    while (stack.length) { const x = stack.pop(); if (seen.has(x) || !nodes.has(x)) continue; seen.add(x); for (const c of nodes.get(x).choices ?? []) stack.push(c?.next); }
    for (const id of nodes.keys()) if (!seen.has(id)) err(`${p}.nodes`, `nod inaccesibil: ${id}`);
    const simGraph = {}; for (const [id, n] of nodes) simGraph[id] = (n.choices ?? []).map(c => c?.next);
    if (findCycle(simGraph)) err(`${p}.nodes`, 'graful simulării conține un ciclu');
  });

  const cyc = findCycle(graph);
  if (cyc) err('$', `dependențe circulare: ${cyc.join(' -> ')}`);

  for (const r of pack.retired ?? []) {
    if (!isObj(r) || typeof r.id !== 'string') { err('$.retired', 'intrări {id, replacedBy?}'); continue; }
    if (index.has(r.id) && index.get(r.id).e.status !== 'retired') err('$.retired', `${r.id} este încă activ`);
    if (r.replacedBy != null && !index.has(r.replacedBy)) err('$.retired', `înlocuitor inexistent: ${r.replacedBy}`);
  }

  const stats = Object.fromEntries(COLLECTIONS.map(c => [c, byCol[c].length]));
  return { ok: errors.length === 0, errors, warnings, stats };
}

export function findCycle(graph) {
  const state = new Map(), stack = [];
  const visit = n => {
    state.set(n, 1); stack.push(n);
    for (const m of graph[n] ?? []) {
      if (!(m in graph)) continue;
      if (state.get(m) === 1) return [...stack.slice(stack.indexOf(m)), m];
      if (!state.has(m)) { const c = visit(m); if (c) return c; }
    }
    stack.pop(); state.set(n, 2); return null;
  };
  for (const n of Object.keys(graph)) if (!state.has(n)) { const c = visit(n); if (c) return c; }
  return null;
}
