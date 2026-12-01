// LearningApp content contract v2 — deterministic validator.
// Browser- and Node-compatible. Pure function: validatePack(pack, options) -> {ok, errors, warnings, stats}.
// It checks structure, identifiers, references, graphs, rights, review binding (G3) and the authoring/catalog boundary.
// It does NOT decide whether a claim is true; that is the job of the research protocol and of human review.
// It never throws: malformed input of any shape yields errors, not exceptions.
import { isObj, isDate, unsafeTextProblem, urlProblem, fingerprintEntity, reviewIssues, evidenceIssues, rightsIssues, retirementIssues } from './integrity.mjs';

export { fingerprintEntity, canonicalJSON, sha256Hex, LICENSES } from './integrity.mjs';
export const SCHEMA_VERSION = 2;

export const PREFIX = {
  sources: 'src', claims: 'clm', concepts: 'con', competencies: 'cmp', tracks: 'trk', modules: 'mod',
  lessons: 'les', items: 'itm', cards: 'crd', simulations: 'sim', missions: 'mis', rubrics: 'rub', terms: 'trm'
};
export const COLLECTIONS = Object.keys(PREFIX);
const PREFIX_TO_COL = Object.fromEntries(Object.entries(PREFIX).map(([c, p]) => [p, c]));
export const MODES = ['authoring', 'catalog'];            // a pack declares its channel (pack.channel) and must match the validation mode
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
const CEDILLA_RE = /[\u015e\u015f\u0162\u0163]/; // cedilla forms (U+015E, U+015F, U+0162, U+0163) instead of the comma-below forms U+0218..U+021B
const HTML_RE = /<\/?[a-z][^>]*>/i;
// Unicode-aware word boundaries: JS \b treats "î", "ș", "ț" as non-word characters.
const ABSOLUTE_RE = /(?<!\p{L})(întotdeauna|niciodată|garantat\p{L}*|garanteaz\p{L}*|infailibil\p{L}*|dovedit științific|fără excepție|control total|elimin\p{L}* complet|100\s?%)(?!\p{L})/iu;

const isStr = (x, max = 20000) => typeof x === 'string' && x.trim().length > 0 && x.length <= max;
const isInt = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
const today0 = () => new Date().toISOString().slice(0, 10);

export function validatePack(pack, options) {
  const errors = [], warnings = [];
  try { return run(pack, options, errors, warnings); }
  catch (e) { errors.push({ path: '$', msg: 'eroare internă de validare: ' + (e?.message || e) }); return { ok: false, errors, warnings, stats: {} }; }
}

function run(pack, options, errors, warnings) {
  const err = (path, msg) => errors.push({ path, msg });
  const warn = (path, msg) => warnings.push({ path, msg });
  const done = stats => ({ ok: errors.length === 0, errors, warnings, stats: stats ?? {} });
  const merge = issues => { for (const i of issues) (i.level === 'warn' ? warn : err)(i.path, i.msg); };
  // Internal failures must surface as errors, never as exceptions or silent passes.
  const guard = (path, fn) => { try { fn(); } catch (e) { err(path, 'eroare internă de validare: ' + (e?.message || e)); } };

  const opts = isObj(options) ? options : {};
  const mode = opts.mode === undefined ? 'catalog' : opts.mode;                    // safest default: the strict boundary
  if (!MODES.includes(mode)) { err('options.mode', `mod necunoscut: ${JSON.stringify(mode)} (permise: ${MODES.join(', ')})`); return done(); }
  const today = isDate(opts.today) ? opts.today : today0();

  if (!isObj(pack)) { err('$', 'pachetul trebuie să fie un obiect JSON'); return done(); }
  // Every string in the pack (values and keys) is scanned once: hidden/bidi/control characters and prototype-polluting keys are errors anywhere.
  { let n = 0; const walk = (v, path, depth) => {
      if (n++ > 2_000_000 || depth > 40) return;
      if (typeof v === 'string') { const u = unsafeTextProblem(v); if (u) err(path, u); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`, depth + 1));
      else if (isObj(v)) for (const k of Object.keys(v)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') err(`${path}.${k}`, 'cheie nepermisă');
        const u = unsafeTextProblem(k); if (u) err(`${path}.<cheie>`, u);
        walk(v[k], `${path}.${k}`, depth + 1);
      }
    }; walk(pack, '$', 0); }
  if (pack.format !== 'learningapp.pack') err('$.format', 'trebuie să fie "learningapp.pack"');
  if (pack.schemaVersion !== SCHEMA_VERSION) err('$.schemaVersion', `versiune de schemă nesuportată (așteptat ${SCHEMA_VERSION})`);
  const meta = pack.pack;
  let packDistribution;
  if (!isObj(meta)) err('$.pack', 'lipsesc metadatele pachetului');
  else {
    if (!/^pack\.[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(meta.id || '')) err('$.pack.id', 'id de pachet invalid (ex. pack.core-ro)');
    if (!/^\d+\.\d+\.\d+$/.test(meta.version || '')) err('$.pack.version', 'versiunea trebuie să fie semver X.Y.Z');
    if (meta.language !== 'ro') err('$.pack.language', 'limba conținutului trebuie să fie "ro"');
    if (!DISTRIBUTION.includes(meta.distribution)) err('$.pack.distribution', `una din ${DISTRIBUTION.join(', ')}`); else packDistribution = meta.distribution;
    if (!isStr(meta.title, 200)) err('$.pack.title', 'titlu lipsă');
    if (!MODES.includes(meta.channel)) err('$.pack.channel', `canalul pachetului este obligatoriu: ${MODES.join(' | ')}`);
    else if (meta.channel !== mode) err('$.pack.channel', `separare authoring/catalog: pachetul este declarat «${meta.channel}» dar este validat ca «${mode}»`);
  }

  // ---- pass 1: collections, ids, common fields
  const index = new Map();       // id -> {col, e, p}
  const byCol = {};
  for (const col of COLLECTIONS) {
    const rows = pack[col] ?? [];
    if (!Array.isArray(rows)) { err(`$.${col}`, 'trebuie să fie o listă'); byCol[col] = []; continue; }
    byCol[col] = rows;
    rows.forEach((e, i) => guard(`$.${col}[${i}]`, () => {
      const p = `$.${col}[${i}]`;
      if (!isObj(e)) { err(p, 'înregistrarea trebuie să fie obiect'); return; }
      if (typeof e.id !== 'string' || e.id.length > 80 || !ID_RE.test(e.id)) { err(`${p}.id`, `id invalid: ${JSON.stringify(e.id)}`); return; }
      if (!e.id.startsWith(PREFIX[col] + '.')) err(`${p}.id`, `id-ul din ${col} trebuie să înceapă cu "${PREFIX[col]}."`);
      if (index.has(e.id)) err(`${p}.id`, `id duplicat: ${e.id}`);
      index.set(e.id, { col, e, p });
    }));
  }
  const live = col => byCol[col].map((e, i) => [e, `$.${col}[${i}]`]).filter(([e]) => isObj(e) && index.get(e.id)?.e === e && e.status !== 'retired');   // tombstones are not structurally validated

  const ctxFor = p => ({ path: p, index, today, mode, packDistribution });
  for (const [id, { col, e, p }] of index) guard(p, () => {
    if (!isInt(e.rev, 1, 100000)) err(`${p}.rev`, 'rev trebuie să fie întreg >= 1');
    if (!STATUS.includes(e.status)) err(`${p}.status`, `status invalid (${STATUS.join('|')})`);
    else if (mode === 'catalog' && e.status !== 'approved' && e.status !== 'retired') err(`${p}.status`, `în catalogul activ intră doar conținut "approved" (este "${e.status}")`);
    const r = e.rights;
    if (!isObj(r)) err(`${p}.rights`, 'drepturile lipsesc');
    else {
      if (!ORIGIN.includes(r.origin)) err(`${p}.rights.origin`, `una din ${ORIGIN.join(', ')}`);
      if (!isStr(r.license, 200)) err(`${p}.rights.license`, 'licența (text) lipsește');
      if (!DISTRIBUTION.includes(r.distribution)) err(`${p}.rights.distribution`, `una din ${DISTRIBUTION.join(', ')}`);
      else if (packDistribution && DISTRIBUTION.indexOf(r.distribution) < DISTRIBUTION.indexOf(packDistribution)) err(`${p}.rights.distribution`, `entitate "${r.distribution}" într-un pachet "${packDistribution}"`);
    }
    const pv = e.provenance;
    if (!isObj(pv) || !['human', 'ai', 'ai+human'].includes(pv.createdBy)) err(`${p}.provenance.createdBy`, 'human | ai | ai+human');
    else if (pv.authors !== undefined && !(Array.isArray(pv.authors) && pv.authors.every(a => isStr(a, 120)))) err(`${p}.provenance.authors`, 'authors trebuie să fie listă de nume');
    if (e.status !== 'retired') {
      merge(rightsIssues(e, col, ctxFor(p)));
      merge(reviewIssues(e, col, ctxFor(p)));
      if (col === 'claims') merge(evidenceIssues(e, ctxFor(p)));
    }
  });

  // ---- helpers bound to the index
  const ref = (path, id, col) => {
    if (id == null) { err(path, 'referință lipsă'); return null; }
    const hit = typeof id === 'string' ? index.get(id) : undefined;
    if (!hit) { err(path, `referință inexistentă: ${typeof id === 'string' ? id : JSON.stringify(id)}`); return null; }
    if (col && hit.col !== col) { err(path, `${id} este în ${hit.col}, nu în ${col}`); return null; }
    const st = hit.e.status;
    if (st === 'retired') (mode === 'catalog' ? err : warn)(path, `referință către entitate retrasă: ${id}`);
    else if (mode === 'catalog' && st !== 'approved') err(path, `în catalog, entitatea referită ${id} trebuie să fie «approved» (este «${st}»)`);
    return hit.e;
  };
  const refs = (path, ids, col, { min = 0 } = {}) => {
    if (!Array.isArray(ids)) { err(path, 'trebuie să fie listă de id-uri'); return []; }
    if (ids.length < min) err(path, `minimum ${min} referințe`);
    if (new Set(ids).size !== ids.length) err(path, 'referințe duplicate');
    return ids.map((id, i) => ref(`${path}[${i}]`, id, col)).filter(Boolean);
  };
  // list(): optional lists may be absent; anything present must really be a list.
  const list = (path, v, { min = 0, optional = false } = {}) => {
    if (v === undefined) { if (!optional) err(path, 'listă obligatorie'); return []; }
    if (!Array.isArray(v)) { err(path, 'trebuie să fie listă'); return []; }
    if (v.length < min) err(path, `minimum ${min} elemente`);
    return v;
  };
  const text = (path, v, max = 20000, { required = true } = {}) => {
    if (v === undefined && !required) return;
    if (!isStr(v, max)) { err(path, `text obligatoriu (max ${max} caractere)`); return; }
    if (CEDILLA_RE.test(v)) err(path, 'diacritice cu sedilă (forme greșite); folosește ș/ț cu virgulă');
    if (v.normalize('NFC') !== v) err(path, 'textul nu este normalizat NFC');
    if (HTML_RE.test(v)) err(path, 'textul nu poate conține HTML');
    if (ABSOLUTE_RE.test(v)) warn(path, `formulare absolută de verificat: "${v.match(ABSOLUTE_RE)[0]}"`);
  };
  const texts = (path, v, max, opt = {}) => list(path, v, opt).forEach((x, j) => text(`${path}[${j}]`, x, max));

  // ---- sources
  live('sources').forEach(([s, p]) => guard(p, () => {
    if (!SOURCE_KINDS.includes(s.kind)) err(`${p}.kind`, `una din ${SOURCE_KINDS.join(', ')}`);
    if (!Array.isArray(s.authors) || !s.authors.length || !s.authors.every(a => isStr(a, 200))) err(`${p}.authors`, 'cel puțin un autor');
    if (!isStr(s.title, 500)) err(`${p}.title`, 'titlul original lipsește');
    if (!(s.year === null || isInt(s.year, -800, 2100))) err(`${p}.year`, 'an invalid (sau null pentru necunoscut)');
    if (s.doi != null && !(typeof s.doi === 'string' && /^10\.\d{4,9}\/\S+$/.test(s.doi))) err(`${p}.doi`, 'DOI invalid (fără prefix https://doi.org/)');
    if (s.url != null) { const u = urlProblem(s.url); if (u) err(`${p}.url`, u); }
    if (s.doi == null && s.url == null && s.kind !== 'book' && s.kind !== 'historical-philosophical') err(p, 'sursa necesită DOI sau URL verificabil');
    if (!ACCESS.includes(s.access)) err(`${p}.access`, `una din ${ACCESS.join(', ')}`);
    if (!REUSE.includes(s.reuse)) err(`${p}.reuse`, `una din ${REUSE.join(', ')}`);
    if (!isDate(s.verifiedAt)) err(`${p}.verifiedAt`, 'data verificării YYYY-MM-DD (dată calendaristică reală)');
    if (!Array.isArray(s.consulted)) err(`${p}.consulted`, 'lista secțiunilor consultate efectiv (poate fi goală doar pentru status draft)');
    else if (!s.consulted.length && s.status !== 'draft') err(`${p}.consulted`, 'o sursă folosită trebuie să aibă secțiuni consultate efectiv');
    else if (!s.consulted.every(c => isStr(c, 300))) err(`${p}.consulted`, 'secțiunile consultate trebuie să fie texte nevide');
    if (['primary-study', 'meta-analysis', 'systematic-review'].includes(s.kind) && !isStr(s.method, 2000)) warn(`${p}.method`, 'metodologia lipsește pentru o sursă empirică');
    text(`${p}.limitations`, s.limitations, 3000, { required: false });
  }));

  // ---- claims
  live('claims').forEach(([c, p]) => guard(p, () => {
    text(`${p}.text`, c.text, 1500);
    if (!EVIDENCE_TYPES.includes(c.evidenceType)) err(`${p}.evidenceType`, `una din ${EVIDENCE_TYPES.join(', ')}`);
    if (!['causal', 'correlational', 'descriptive', 'normative', 'n/a'].includes(c.inference)) err(`${p}.inference`, 'causal | correlational | descriptive | normative | n/a');
    if (!['high', 'moderate', 'low'].includes(c.confidence)) err(`${p}.confidence`, 'high | moderate | low');
    const support = list(`${p}.support`, c.support, { min: 1 });
    if (!support.length) { if (Array.isArray(c.support)) err(`${p}.support`, 'orice afirmație necesită cel puțin o sursă'); return; }
    let supporting = 0;
    support.forEach((s, j) => {
      const sp = `${p}.support[${j}]`;
      if (!isObj(s)) { err(sp, 'obiect {sourceId, locator, relation}'); return; }
      const src = ref(`${sp}.sourceId`, s.sourceId, 'sources');
      if (!isStr(s.locator, 300)) err(`${sp}.locator`, 'locator obligatoriu (capitol, secțiune, pagină, tabel)');
      if (!['supports', 'qualifies', 'contradicts'].includes(s.relation)) err(`${sp}.relation`, 'supports | qualifies | contradicts');
      if (s.relation === 'supports') supporting++;
      if (src && typeof c.evidenceType === 'string' && c.evidenceType.startsWith('empirical') && s.relation === 'supports' && !['primary-study', 'meta-analysis', 'systematic-review', 'textbook'].includes(src.kind))
        err(`${sp}.sourceId`, `afirmație empirică susținută de o sursă de tip "${src.kind}"`);
    });
    if (!supporting && c.evidenceType !== 'contested') err(`${p}.support`, 'nicio sursă cu relation="supports"');
    if (c.inference === 'causal' && c.evidenceType === 'empirical-primary' && c.confidence === 'high') warn(p, 'cauzalitate cu încredere ridicată dintr-un singur studiu primar');
    if (c.evidenceType === 'contested' && !support.some(s => isObj(s) && s.relation === 'contradicts')) warn(`${p}.support`, 'afirmație contestată fără sursa care o contrazice');
    text(`${p}.limitations`, c.limitations, 2000, { required: c.evidenceType !== 'philosophical' && c.evidenceType !== 'historical' });
  }));

  // ---- concepts, competencies (+ prerequisite graph)
  const graph = {};
  live('concepts').forEach(([c, p]) => guard(p, () => {
    text(`${p}.name`, c.name, 200); text(`${p}.definition`, c.definition, 2000);
    refs(`${p}.claimIds`, c.claimIds ?? [], 'claims'); refs(`${p}.relatedIds`, c.relatedIds ?? [], 'concepts'); refs(`${p}.prerequisiteIds`, c.prerequisiteIds ?? [], 'concepts');
    graph[c.id] = Array.isArray(c.prerequisiteIds) ? c.prerequisiteIds.filter(x => typeof x === 'string') : [];
    texts(`${p}.misconceptions`, c.misconceptions, 600, { optional: true });
  }));
  live('competencies').forEach(([c, p]) => guard(p, () => {
    text(`${p}.name`, c.name, 200); text(`${p}.description`, c.description, 2000);
    if (!DOMAINS.includes(c.domain)) err(`${p}.domain`, `una din ${DOMAINS.join(', ')}`);
    if (!isInt(c.level, 1, 5)) err(`${p}.level`, 'nivel 1–5');
    texts(`${p}.indicators`, c.indicators, 400, { min: 1 });
    refs(`${p}.prerequisiteIds`, c.prerequisiteIds ?? [], 'competencies'); refs(`${p}.conceptIds`, c.conceptIds ?? [], 'concepts', { min: 1 });
    graph[c.id] = Array.isArray(c.prerequisiteIds) ? c.prerequisiteIds.filter(x => typeof x === 'string') : [];
  }));

  // ---- tracks, modules
  live('tracks').forEach(([t, p]) => guard(p, () => { text(`${p}.title`, t.title, 200); refs(`${p}.moduleIds`, t.moduleIds, 'modules', { min: 1 }); }));
  live('modules').forEach(([m, p]) => guard(p, () => {
    text(`${p}.title`, m.title, 200); text(`${p}.description`, m.description, 2000);
    refs(`${p}.competencyIds`, m.competencyIds, 'competencies', { min: 1 }); refs(`${p}.prerequisiteIds`, m.prerequisiteIds ?? [], 'modules');
    refs(`${p}.lessonIds`, m.lessonIds, 'lessons', { min: 1 }); refs(`${p}.diagnosticItemIds`, m.diagnosticItemIds ?? [], 'items');
    if (!(typeof m.masteryThreshold === 'number' && m.masteryThreshold >= 0.5 && m.masteryThreshold <= 1)) err(`${p}.masteryThreshold`, 'prag de stăpânire între 0.5 și 1');
    graph[m.id] = Array.isArray(m.prerequisiteIds) ? m.prerequisiteIds.filter(x => typeof x === 'string') : [];
  }));

  // ---- lessons
  live('lessons').forEach(([l, p]) => guard(p, () => {
    text(`${p}.title`, l.title, 200);
    const mod = ref(`${p}.moduleId`, l.moduleId, 'modules');
    if (mod && Array.isArray(mod.lessonIds) && !mod.lessonIds.includes(l.id)) err(`${p}.moduleId`, `modulul ${l.moduleId} nu listează lecția`);
    if (!isInt(l.minutes, 2, 60)) err(`${p}.minutes`, 'durată 2–60 minute');
    texts(`${p}.objectives`, l.objectives, 300, { min: 1 });
    refs(`${p}.conceptIds`, l.conceptIds ?? [], 'concepts');
    list(`${p}.segments`, l.segments, { min: 1 }).forEach((s, j) => {
      const sp = `${p}.segments[${j}]`;
      if (!isObj(s) || !SEGMENT_TYPES.includes(s.type)) { err(`${sp}.type`, `una din ${SEGMENT_TYPES.join(', ')}`); return; }
      text(`${sp}.body`, s.body, 6000); text(`${sp}.heading`, s.heading, 200, { required: false });
      const claims = refs(`${sp}.claimIds`, s.claimIds ?? [], 'claims');
      if (s.type === 'fiction' && claims.length) err(`${sp}.claimIds`, 'un exemplu fictiv nu poate fi prezentat ca dovadă');
      if (s.type === 'text' && !claims.length && !isStr(s.claimFreeReason, 300)) err(`${sp}.claimIds`, 'segment explicativ fără afirmații legate; adaugă claimIds sau claimFreeReason');
    });
    const items = refs(`${p}.itemIds`, l.itemIds, 'items', { min: 2 });
    if (items.length && !items.some(it => isObj(it) && it.purpose === 'transfer')) warn(`${p}.itemIds`, 'lecția nu are niciun exercițiu de transfer');
    refs(`${p}.cardIds`, l.cardIds ?? [], 'cards'); refs(`${p}.simulationIds`, l.simulationIds ?? [], 'simulations');
    if (l.missionId != null) ref(`${p}.missionId`, l.missionId, 'missions');
  }));

  // ---- items
  live('items').forEach(([it, p]) => guard(p, () => {
    if (!ITEM_TYPES.includes(it.type)) { err(`${p}.type`, `una din ${ITEM_TYPES.join(', ')}`); return; }
    if (!ITEM_PURPOSES.includes(it.purpose)) err(`${p}.purpose`, `una din ${ITEM_PURPOSES.join(', ')}`);
    if (!isInt(it.difficulty, 1, 5)) err(`${p}.difficulty`, '1–5');
    text(`${p}.prompt`, it.prompt, 3000);
    refs(`${p}.competencyIds`, it.competencyIds, 'competencies', { min: 1 }); refs(`${p}.conceptIds`, it.conceptIds ?? [], 'concepts');
    if (it.timeLimitSec != null && !isInt(it.timeLimitSec, 15, 1800)) err(`${p}.timeLimitSec`, '15–1800 secunde');
    if (['single-choice', 'multi-choice', 'error-spotting'].includes(it.type)) {
      const opts = list(`${p}.options`, it.options);
      if (opts.length < 2 || opts.length > 8) { err(`${p}.options`, '2–8 opțiuni'); return; }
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
      const seq = list(`${p}.sequence`, it.sequence); if (seq.length < 3) err(`${p}.sequence`, 'cel puțin 3 pași în ordinea corectă');
      seq.forEach((s, j) => text(`${p}.sequence[${j}]`, s, 500)); text(`${p}.explanation`, it.explanation, 2000);
    } else if (it.type === 'matching') {
      const pairs = list(`${p}.pairs`, it.pairs); if (pairs.length < 2) err(`${p}.pairs`, 'cel puțin 2 perechi');
      pairs.forEach((pr, j) => { text(`${p}.pairs[${j}].left`, pr?.left, 300); text(`${p}.pairs[${j}].right`, pr?.right, 300); }); text(`${p}.explanation`, it.explanation, 2000);
    } else if (it.type === 'cloze') {
      if (!/\{\{\d+\}\}/.test(typeof it.prompt === 'string' ? it.prompt : '')) err(`${p}.prompt`, 'cloze necesită goluri {{1}}');
      const blanks = list(`${p}.blanks`, it.blanks, { min: 1 });
      blanks.forEach((b, j) => { if (!Array.isArray(b) || !b.length || !b.every(x => isStr(x, 120))) err(`${p}.blanks[${j}]`, 'variante acceptate (text)'); });
      text(`${p}.explanation`, it.explanation, 2000);
    } else { // rewrite, open-response: never auto-graded; guided self-assessment
      ref(`${p}.rubricId`, it.rubricId, 'rubrics');
      const ex = list(`${p}.exemplars`, it.exemplars);
      if (!ex.some(e => isObj(e) && e.quality === 'strong') || !ex.some(e => isObj(e) && e.quality === 'weak')) err(`${p}.exemplars`, 'necesită cel puțin un exemplu puternic și unul slab, comentate');
      else ex.forEach((e, j) => { text(`${p}.exemplars[${j}].text`, e?.text, 3000); text(`${p}.exemplars[${j}].commentary`, e?.commentary, 2000); });
      if (it.autoGraded === true) err(`${p}.autoGraded`, 'răspunsurile deschise nu pot fi marcate ca evaluate automat');
    }
  }));

  // ---- cards, rubrics, terms, missions
  live('cards').forEach(([c, p]) => guard(p, () => { text(`${p}.front`, c.front, 600); text(`${p}.back`, c.back, 1500); ref(`${p}.conceptId`, c.conceptId, 'concepts'); refs(`${p}.claimIds`, c.claimIds ?? [], 'claims'); }));
  live('rubrics').forEach(([r, p]) => guard(p, () => {
    text(`${p}.title`, r.title, 200);
    list(`${p}.criteria`, r.criteria, { min: 1 }).forEach((c, j) => {
      const cp = `${p}.criteria[${j}]`; text(`${cp}.label`, c?.label, 200);
      const levels = list(`${cp}.levels`, c?.levels, { min: 2 });
      levels.forEach((lv, k) => { if (!isInt(lv?.score, 0, 4)) err(`${cp}.levels[${k}].score`, '0–4'); text(`${cp}.levels[${k}].descriptor`, lv?.descriptor, 500); });
      if (new Set(levels.map(lv => lv?.score)).size !== levels.length) err(`${cp}.levels`, 'scoruri duplicate');
    });
  }));
  live('terms').forEach(([t, p]) => guard(p, () => { text(`${p}.term`, t.term, 120); text(`${p}.definition`, t.definition, 1000); texts(`${p}.examples`, t.examples, 500, { optional: true }); }));
  live('missions').forEach(([m, p]) => guard(p, () => {
    text(`${p}.title`, m.title, 200); text(`${p}.instructions`, m.instructions, 4000);
    refs(`${p}.competencyIds`, m.competencyIds, 'competencies', { min: 1 });
    list(`${p}.successCriteria`, m.successCriteria, { min: 1 }); list(`${p}.safeguards`, m.safeguards, { min: 1 });
  }));

  // ---- simulations: branched graph integrity
  live('simulations').forEach(([s, p]) => guard(p, () => {
    text(`${p}.title`, s.title, 200); text(`${p}.context`, s.context, 3000);
    if (s.fictional !== true) err(`${p}.fictional`, 'simulările sunt scenarii fictive și trebuie marcate fictional: true');
    refs(`${p}.competencyIds`, s.competencyIds, 'competencies', { min: 1 });
    const vars = new Map();
    list(`${p}.variables`, s.variables, { optional: true }).forEach((v, j) => {
      if (!isObj(v) || !/^[a-z][a-zA-Z0-9]{0,30}$/.test(v.id || '') || !isStr(v.label, 80) || !Number.isFinite(v.initial)) err(`${p}.variables[${j}]`, '{id, label, initial}');
      else if (vars.has(v.id)) err(`${p}.variables[${j}].id`, `variabilă duplicată: ${v.id}`); else vars.set(v.id, v);
    });
    const rawNodes = list(`${p}.nodes`, s.nodes);
    if (rawNodes.length < 3) { err(`${p}.nodes`, 'minimum 3 noduri'); return; }
    const nodes = new Map();
    rawNodes.forEach((n, j) => { if (!isObj(n) || !/^[a-z0-9-]{1,40}$/.test(n.id || '') || nodes.has(n.id)) err(`${p}.nodes[${j}].id`, 'id de nod unic'); else nodes.set(n.id, n); });
    if (!nodes.has(s.startNodeId)) err(`${p}.startNodeId`, 'nodul de start nu există');
    let terminals = 0;
    rawNodes.forEach((n, j) => {
      if (!isObj(n)) return; const np = `${p}.nodes[${j}]`; text(`${np}.text`, n.text, 3000);
      const choices = list(`${np}.choices`, n.choices, { optional: true });
      if (n.terminal === true) { terminals++; if (choices.length) err(`${np}.choices`, 'un nod final nu poate avea opțiuni'); text(`${np}.debrief`, n.debrief, 3000); }
      else if (choices.length < 2) err(`${np}.choices`, 'un nod nefinal necesită cel puțin 2 opțiuni');
      choices.forEach((c, k) => {
        const cp = `${np}.choices[${k}]`; text(`${cp}.text`, c?.text, 600); text(`${cp}.feedback`, c?.feedback, 1500);
        if (!nodes.has(c?.next)) err(`${cp}.next`, `nod inexistent: ${JSON.stringify(c?.next)}`);
        const eff = c?.effects;
        if (eff !== undefined && !isObj(eff)) err(`${cp}.effects`, 'effects trebuie să fie obiect {variabilă: număr}');
        else for (const [v, delta] of Object.entries(eff ?? {})) { if (!vars.has(v)) err(`${cp}.effects`, `variabilă nedeclarată: ${v}`); else if (!Number.isFinite(delta)) err(`${cp}.effects.${v}`, 'efectul trebuie să fie număr'); }
      });
    });
    if (terminals < 2) err(`${p}.nodes`, 'cel puțin 2 finaluri diferite');
    const seen = new Set(), stack = [s.startNodeId];
    while (stack.length) { const x = stack.pop(); if (seen.has(x) || !nodes.has(x)) continue; seen.add(x); const ch = nodes.get(x).choices; if (Array.isArray(ch)) for (const c of ch) stack.push(c?.next); }
    for (const id of nodes.keys()) if (!seen.has(id)) err(`${p}.nodes`, `nod inaccesibil: ${id}`);
    const sg = {}; for (const [id, n] of nodes) sg[id] = Array.isArray(n.choices) ? n.choices.map(c => c?.next).filter(x => typeof x === 'string') : [];
    if (findCycle(sg)) err(`${p}.nodes`, 'graful simulării conține un ciclu');
  }));

  const cyc = findCycle(graph);
  if (cyc) err('$', `dependențe circulare: ${cyc.join(' -> ')}`);

  guard('$.retired', () => merge(retirementIssues(pack, { mode, index, prefixToCol: PREFIX_TO_COL })));

  return done(Object.fromEntries(COLLECTIONS.map(c => [c, byCol[c].length])));
}

// Fingerprints of every entity (what review records must quote). Same indexing as validatePack; never throws.
export function computeFingerprints(pack) {
  const index = new Map();
  if (isObj(pack)) for (const col of COLLECTIONS) if (Array.isArray(pack[col])) for (const e of pack[col]) if (isObj(e) && typeof e.id === 'string' && !index.has(e.id)) index.set(e.id, { col, e });
  return [...index].map(([id, { col, e }]) => ({ id, collection: col, rev: e.rev ?? null, status: e.status ?? null, fingerprint: fingerprintEntity(e, col, index) }));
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
