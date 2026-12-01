// Integrity rules for content packs: content fingerprints, review binding (G3), rights/licensing, retirement.
// Pure functions, no imports (browser- and Node-compatible, packageable with the knowledgebase-validator skill).
// Every function returns plain issue lists: [{path, msg, level: 'error' | 'warn'}]. None of them throws on malformed input.

export const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);

// ---- Safe text and URLs (single definition, shared by the pack validator and the app's catalog validator) ----
// Rejected in imported content: C0/C1 controls (except tab, LF, CR), DEL, zero-width and bidirectional controls that hide or
// reorder text, line/paragraph separators, BOM inside text, lone surrogates and the replacement character (damaged decoding).
const UNSAFE_TEXT_RE = new RegExp('[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F\\u061C\\u200B\\u200E\\u200F\\u2028-\\u202E\\u2060\\u2066-\\u2069\\uFEFF\\uFFFD]'
  + '|[\\uD800-\\uDBFF](?![\\uDC00-\\uDFFF])|(?<![\\uD800-\\uDBFF])[\\uDC00-\\uDFFF]');
export function unsafeTextProblem(v) {
  if (typeof v !== 'string') return null;
  const m = UNSAFE_TEXT_RE.exec(v);
  return m ? `caracter nepermis (control, invizibil sau BiDi) U+${m[0].charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}` : null;
}
// https only, no credentials, bounded length, no whitespace/control characters.
export function urlProblem(raw) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2000) return 'URL invalid (lipsă sau prea lung)';
  if (/[\s\u0000-\u001F\u007F-\u009F]/.test(raw) || unsafeTextProblem(raw)) return 'URL invalid (spații sau caractere de control)';
  let u; try { u = new URL(raw); } catch { return 'URL invalid'; }
  if (u.protocol !== 'https:') return 'protocol nepermis (doar https)';
  if (u.username || u.password) return 'URL cu credențiale (utilizator/parolă) nepermis';
  if (!u.hostname) return 'URL fără gazdă';
  return null;
}
const str = (x, min = 1, max = 5000) => typeof x === 'string' && x.trim().length >= min && x.length <= max;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = s => typeof s === 'string' && DATE_RE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

// ---------------------------------------------------------------- canonical JSON + SHA-256 (sync)
export function canonicalJSON(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return '[' + v.map(canonicalJSON).join(',') + ']';
  return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + canonicalJSON(v[k])).join(',') + '}';
}
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
export function sha256Hex(text) {
  const msg = new TextEncoder().encode(text), l = msg.length, padded = new Uint8Array(((l + 9 + 63) >> 6) << 6);
  padded.set(msg); padded[l] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((l * 8) / 0x100000000)); view.setUint32(padded.length - 4, (l * 8) >>> 0);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]), W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) { const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3), s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10); W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0, t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return Array.from(H, x => x.toString(16).padStart(8, '0')).join('');
}

// ---------------------------------------------------------------- fingerprints
// The fingerprint covers everything a reviewer judged: the entity content (all fields except `status` and `provenance`,
// so adding a review or changing the workflow status does not invalidate it) and, for claims, the content of the
// supporting sources (the evidence). Any change to either makes existing reviews stale.
export const contentOf = e => { const { status, provenance, ...rest } = isObj(e) ? e : {}; return rest; };
export function fingerprintEntity(e, col, index) {
  let evidence = null;
  if (col === 'claims' && isObj(e) && Array.isArray(e.support)) {
    const ids = [...new Set(e.support.map(s => (isObj(s) ? s.sourceId : null)).filter(x => typeof x === 'string'))].sort();
    evidence = ids.map(id => [id, index.has(id) ? contentOf(index.get(id).e) : null]);
  }
  return sha256Hex(canonicalJSON({ content: contentOf(e), evidence }));
}

// ---------------------------------------------------------------- reviews (G3)
export const REVIEW_KINDS = ['evidence-audit', 'academic', 'pedagogic', 'editorial', 'rights'];
export const REVIEW_OUTCOMES = ['approved', 'rejected', 'changes-requested'];
export const REVIEWER_ROLES = ['owner', 'domain-expert', 'external-expert', 'legal', 'editor', 'model'];
export const AUDIT_VERDICTS_OK = ['susținut', 'susținut-cu-limite', 'contestat'];
export const AUDIT_VERDICTS = [...AUDIT_VERDICTS_OK, 'supra-generalizat', 'interpretare-greșită', 'fără-sursă', 'sursă-inexistentă', 'neverificabil'];

// Shape of one review record. Returns a list of problems (empty = well-formed).
export function reviewShapeProblems(r, today) {
  if (!isObj(r)) return ['recenzia trebuie să fie obiect'];
  const out = [];
  if (!REVIEW_KINDS.includes(r.kind)) out.push(`kind: una din ${REVIEW_KINDS.join(', ')}`);
  if (!str(r.targetId, 1, 80)) out.push('targetId lipsește');
  if (!Number.isInteger(r.targetRev) || r.targetRev < 1) out.push('targetRev (revizia evaluată) lipsește');
  if (typeof r.fingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(r.fingerprint)) out.push('fingerprint (amprenta conținutului și a dovezilor) lipsește sau este invalidă');
  if (!isObj(r.reviewer) || !str(r.reviewer.name, 1, 120)) out.push('reviewer.name (evaluatorul) lipsește');
  else {
    if (!['human', 'ai'].includes(r.reviewer.kind)) out.push('reviewer.kind: human | ai');
    if (!REVIEWER_ROLES.includes(r.reviewer.role)) out.push(`reviewer.role: una din ${REVIEWER_ROLES.join(', ')}`);
    else if ((r.reviewer.kind === 'ai') !== (r.reviewer.role === 'model')) out.push('rolul «model» este rezervat evaluatorilor AI, iar un AI nu poate avea alt rol');
  }
  if (!isDate(r.at)) out.push('at (data recenziei, YYYY-MM-DD) lipsește sau este invalidă');
  else if (today && r.at > today) out.push('data recenziei este în viitor');
  if (!REVIEW_OUTCOMES.includes(r.outcome)) out.push(`outcome: una din ${REVIEW_OUTCOMES.join(', ')}`);
  if (typeof r.independent !== 'boolean') out.push('independent (boolean) lipsește');
  else if (r.independent && isObj(r.reviewer) && r.reviewer.kind !== 'human') out.push('independent: true este permis doar evaluatorilor umani');
  if (!str(r.justification, 20, 2000)) out.push('justification (minimum 20 de caractere) lipsește');
  if (r.kind === 'evidence-audit') { if (!AUDIT_VERDICTS.includes(r.verdict)) out.push(`verdict: unul din ${AUDIT_VERDICTS.join(', ')}`); }
  else if (r.verdict !== undefined) out.push('verdict există doar la recenziile de tip evidence-audit');
  return out;
}

const latest = rs => rs.reduce((best, r, i) => (!best || r.at >= best.r.at ? { r, i } : best), null)?.r ?? null;

// Reviews + G3 for one (non-retired) entity. `ctx`: {mode, today, index}.
export function reviewIssues(e, col, ctx) {
  const issues = [], p = ctx.path, add = (sub, msg, level = 'error') => issues.push({ path: `${p}${sub}`, msg, level });
  const prov = isObj(e.provenance) ? e.provenance : {};
  let raw = prov.reviews;
  if (raw !== undefined && !Array.isArray(raw)) { add('.provenance.reviews', 'reviews trebuie să fie listă'); raw = []; }
  raw = raw ?? [];
  const fp = fingerprintEntity(e, col, ctx.index);
  const wellFormed = [];
  raw.forEach((r, i) => { const probs = reviewShapeProblems(r, ctx.today); if (probs.length) add(`.provenance.reviews[${i}]`, probs.join('; ')); else wellFormed.push(r); });
  const mine = wellFormed.filter(r => r.targetId === e.id);
  const current = mine.filter(r => r.targetRev === e.rev && r.fingerprint === fp);
  for (const r of wellFormed) if (r.targetId !== e.id) add('.provenance.reviews', `recenzie care aparține altei entități (${r.targetId}); nu are efect aici`, 'warn');

  const names = Array.isArray(prov.authors) ? prov.authors.filter(a => typeof a === 'string').map(a => a.trim().toLowerCase()) : [];
  const isIndep = r => r.independent === true && r.reviewer.kind === 'human' && !names.includes(r.reviewer.name.trim().toLowerCase());
  const why = needed => {
    const stale = mine.filter(r => r.outcome === 'approved' && !current.includes(r));
    return stale.length ? ` Există recenzii, dar sunt învechite: ${[...new Set(stale.map(r => r.targetRev !== e.rev ? `revizia ${r.targetRev} ≠ ${e.rev}` : 'conținutul sau dovezile s-au modificat după recenzie'))].join('; ')}.` : ` Lipsește: ${needed}.`;
  };
  const status = e.status;
  const verifiedClaim = col === 'claims' && (status === 'reviewed' || status === 'approved');

  if (verifiedClaim) {                                                       // G3: evidence audit bound to this claim revision
    const audits = current.filter(r => r.kind === 'evidence-audit'), last = latest(audits);
    if (!last) add('.provenance.reviews', `G3: afirmația «${status}» cere o recenzie evidence-audit pentru revizia ${e.rev} și amprenta curentă.` + why('recenzie evidence-audit'));
    else if (last.outcome !== 'approved') add('.provenance.reviews', `G3: ultima recenzie evidence-audit este «${last.outcome}»`);
    else if (!AUDIT_VERDICTS_OK.includes(last.verdict)) add('.provenance.reviews', `G3: afirmația nu poate fi aprobată cu verdictul «${last.verdict}» (permise: ${AUDIT_VERDICTS_OK.join(', ')})`);
    else {
      if (last.verdict === 'susținut-cu-limite' && !str(e.limitations, 10, 2000)) add('.limitations', 'G3: verdictul «susținut-cu-limite» cere limitele scrise în afirmație');
      if (last.verdict === 'contestat' && e.evidenceType !== 'contested') add('.evidenceType', 'G3: verdictul «contestat» cere evidenceType «contested»');
      const supports = Array.isArray(e.support) ? e.support.filter(s => isObj(s) && s.relation === 'supports').map(s => ctx.index.get(s.sourceId)?.e) : [];
      if (supports.length && supports.every(s => isObj(s) && s.access === 'abstract-only') && (last.verdict !== 'susținut-cu-limite' || e.confidence === 'high'))
        add('.provenance.reviews', 'G3: toate sursele de sprijin sunt doar rezumate (abstract-only): verdict permis doar «susținut-cu-limite», cu încredere sub «high»');
    }
  }

  if (status === 'approved') {
    const dist = isObj(e.rights) ? e.rights.distribution : undefined;
    const ai = prov.createdBy === 'ai' || prov.createdBy === 'ai+human';
    const indep = current.filter(r => r.outcome === 'approved' && isIndep(r));
    const needIndep = ai || dist === 'public' || dist === 'commercial';
    if (needIndep) {
      const roleOk = dist === 'commercial' ? r => r.reviewer.role === 'external-expert' : dist === 'public' ? r => ['domain-expert', 'external-expert'].includes(r.reviewer.role) : () => true;
      const hit = indep.filter(roleOk), lastIndep = latest(current.filter(r => isIndep(r) && roleOk(r)));
      const need = dist === 'commercial' ? 'recenzie independentă umană, rol external-expert' : dist === 'public' ? 'recenzie independentă umană, rol domain-expert sau external-expert' : 'recenzie independentă umană (conținutul are componentă AI)';
      if (!hit.length) add('.provenance.reviews', `recenzie independentă obligatorie pentru revizia ${e.rev}.` + why(need));
      else if (lastIndep && lastIndep.outcome !== 'approved') add('.provenance.reviews', `ultima recenzie independentă este «${lastIndep.outcome}»`);
    }
    if (dist === 'commercial') {
      const rights = current.filter(r => r.kind === 'rights' && ['legal', 'external-expert'].includes(r.reviewer?.role) && r.reviewer.kind === 'human'), last = latest(rights);
      if (!last || last.outcome !== 'approved') add('.provenance.reviews', 'distribuția comercială cere o recenzie de drepturi (kind «rights») aprobată, făcută de un om cu rol legal sau external-expert, pentru revizia curentă.' + (last ? ` Ultima este «${last.outcome}».` : why('recenzie de drepturi')));
    }
  }
  return issues;
}

// Evidence usable behind a claim that is declared verified (reviewed/approved or carrying an approving audit verdict).
export function declaredVerified(e) {
  if (!isObj(e)) return false;
  if (e.status === 'reviewed' || e.status === 'approved') return true;
  const rs = isObj(e.provenance) && Array.isArray(e.provenance.reviews) ? e.provenance.reviews : [];
  return rs.some(r => isObj(r) && r.kind === 'evidence-audit' && r.outcome === 'approved' && ['susținut', 'susținut-cu-limite'].includes(r.verdict));
}
export function evidenceIssues(claim, ctx) {
  const issues = [], p = ctx.path, add = (sub, msg) => issues.push({ path: `${p}${sub}`, msg, level: 'error' });
  if (!declaredVerified(claim) || !Array.isArray(claim.support)) return issues;
  claim.support.forEach((s, j) => {
    if (!isObj(s)) return;
    const src = ctx.index.get(s.sourceId)?.e, sp = `.support[${j}]`;
    if (!isObj(src)) return;                                                 // missing source is reported by the reference check
    if (src.access === 'unavailable') add(`${sp}.sourceId`, `sursa ${s.sourceId} este inaccesibilă (access=unavailable) și nu poate susține o afirmație declarată verificată`);
    const cons = src.consulted;
    if (!Array.isArray(cons) || !cons.length || !cons.every(c => str(c, 1, 300))) add(`${sp}.sourceId`, `sursa ${s.sourceId} nu are secțiuni consultate efectiv; nu poate susține o afirmație declarată verificată`);
    else if (typeof s.locator === 'string' && !cons.includes(s.locator)) add(`${sp}.locator`, `locatorul «${s.locator}» nu figurează printre secțiunile consultate din ${s.sourceId} (${cons.join('; ')})`);
    if (!isDate(src.verifiedAt)) add(`${sp}.sourceId`, `sursa ${s.sourceId} nu are o dată de verificare validă`);
    else if (ctx.today && src.verifiedAt > ctx.today) add(`${sp}.sourceId`, `data verificării sursei ${s.sourceId} este în viitor`);
  });
  return issues;
}

// ---------------------------------------------------------------- rights and licensing
// licenseId → what the license allows. `redistribute:false` = the work may not be passed on without the owner's permission.
export const LICENSES = {
  'CC0-1.0': { commercial: true, derivatives: true, shareAlike: false, attribution: false, redistribute: true },
  'public-domain': { commercial: true, derivatives: true, shareAlike: false, attribution: false, redistribute: true },
  'MIT': { commercial: true, derivatives: true, shareAlike: false, attribution: true, redistribute: true },
  'CC-BY-4.0': { commercial: true, derivatives: true, shareAlike: false, attribution: true, redistribute: true },
  'CC-BY-SA-4.0': { commercial: true, derivatives: true, shareAlike: true, attribution: true, redistribute: true },
  'CC-BY-NC-4.0': { commercial: false, derivatives: true, shareAlike: false, attribution: true, redistribute: true },
  'CC-BY-NC-SA-4.0': { commercial: false, derivatives: true, shareAlike: true, attribution: true, redistribute: true },
  'CC-BY-ND-4.0': { commercial: true, derivatives: false, shareAlike: false, attribution: true, redistribute: true },
  'CC-BY-NC-ND-4.0': { commercial: false, derivatives: false, shareAlike: false, attribution: true, redistribute: true },
  'owner-original': { commercial: true, derivatives: true, shareAlike: false, attribution: false, redistribute: true },   // authored by the project owner / this project
  'all-rights-reserved': { commercial: false, derivatives: false, shareAlike: false, attribution: false, redistribute: false },
  'unknown': { commercial: false, derivatives: false, shareAlike: false, attribution: false, redistribute: false },
};
const SCOPE_RANK = { public: 1, commercial: 2 };
const permissionOk = (perm, scope) => isObj(perm) && str(perm.grantedBy, 1, 200) && SCOPE_RANK[perm.scope] >= SCOPE_RANK[scope] && isDate(perm.at) && str(perm.reference, 3, 500);
const PUBLIC_OR_COMMERCIAL = d => d === 'public' || d === 'commercial';

// ctx: {path, index, packDistribution}. `e` is any entity with a `rights` object (shape checked by the caller).
export function rightsIssues(e, col, ctx) {
  const issues = [], r = e.rights, p = `${ctx.path}.rights`, add = (sub, msg, level = 'error') => issues.push({ path: `${p}${sub}`, msg, level });
  if (!isObj(r)) return issues;
  const lic = typeof r.licenseId === 'string' ? LICENSES[r.licenseId] : undefined;
  const strict = PUBLIC_OR_COMMERCIAL(r.distribution) || PUBLIC_OR_COMMERCIAL(ctx.packDistribution);
  const perm = scope => permissionOk(r.permission, scope);
  if (r.permission !== undefined && !isObj(r.permission)) add('.permission', 'permission trebuie să fie obiect {grantedBy, scope, at, reference}');
  else if (r.permission !== undefined && !permissionOk(r.permission, 'public')) add('.permission', 'permisiune incompletă: cere grantedBy, scope (public|commercial), at (YYYY-MM-DD) și reference (document/e-mail de dovadă)');

  if (r.licenseId !== undefined && !lic) add('.licenseId', `licență necunoscută: ${JSON.stringify(r.licenseId)} (permise: ${Object.keys(LICENSES).join(', ')})`);
  if (r.licenseId == null && (strict || col === 'sources')) add('.licenseId', col === 'sources' ? 'sursa trebuie să declare licenseId (licența lucrării citate)' : 'licenseId este obligatoriu pentru distribuție publică sau comercială');

  if (lic && typeof r.license === 'string') {                                  // free-text license must not contradict the identifier
    if (/(^|[^a-z])NC([^a-z]|$)|non-?commercial|necomercial/i.test(r.license) && lic.commercial) add('.license', `text «${r.license}» indică uz necomercial, dar licenseId «${r.licenseId}» permite uz comercial (drepturi contradictorii)`);
    if (/(^|[^a-z])ND([^a-z]|$)|no-?derivatives?/i.test(r.license) && lic.derivatives) add('.license', `text «${r.license}» interzice derivatele, dar licenseId «${r.licenseId}» le permite (drepturi contradictorii)`);
    if (/all rights reserved|toate drepturile rezervate/i.test(r.license) && (lic.commercial || lic.derivatives)) add('.license', `text «${r.license}» rezervă drepturile, dar licenseId «${r.licenseId}» le acordă (drepturi contradictorii)`);
  }

  // origin coherence
  const df = r.derivedFrom;
  if (df !== undefined && !Array.isArray(df)) add('.derivedFrom', 'derivedFrom trebuie să fie listă de id-uri de surse');
  const derived = Array.isArray(df) ? df : [];
  if (r.origin === 'adapted' || r.origin === 'quoted') { if (!derived.length) add('.derivedFrom', `origin «${r.origin}» cere derivedFrom (sursele din care provine)`); }
  else if (r.origin === 'original' || r.origin === 'public-domain') {
    if (derived.length) add('.derivedFrom', `drepturi contradictorii: origin «${r.origin}» dar are derivedFrom`);
    if (r.origin === 'public-domain' && !['public-domain', 'CC0-1.0'].includes(r.licenseId)) add('.licenseId', 'origin «public-domain» cere licenseId «public-domain» sau «CC0-1.0»');
  }

  // distribution vs license
  if (PUBLIC_OR_COMMERCIAL(r.distribution) && lic) {
    if (!lic.redistribute && !perm('public')) add('.distribution', `licența «${r.licenseId}» nu permite redistribuirea; distribuția «${r.distribution}» cere o permisiune documentată (rights.permission)`);
    if (r.distribution === 'commercial' && !lic.commercial && !perm('commercial')) add('.distribution', `licența «${r.licenseId}» nu permite uz comercial; distribuția comercială este blocată fără o permisiune documentată cu scope «commercial»`);
  }
  if (strict && lic && lic.attribution && !str(r.attribution, 3, 500)) add('.attribution', `licența «${r.licenseId}» cere atribuire: completează rights.attribution`);

  // derivations: what each source allows
  let needAttribution = false;
  derived.forEach((sid, i) => {
    const sp = `.derivedFrom[${i}]`, hit = ctx.index.get(sid);
    if (!hit || hit.col !== 'sources') { add(sp, `sursă inexistentă: ${JSON.stringify(sid)}`); return; }
    if (!PUBLIC_OR_COMMERCIAL(r.distribution)) return;                         // private use: no redistribution question
    const s = hit.e, sl = isObj(s.rights) ? LICENSES[s.rights.licenseId] : undefined, sperm = scope => isObj(s.rights) && permissionOk(s.rights.permission, scope);
    const commercial = r.distribution === 'commercial', scope = commercial ? 'commercial' : 'public';
    const reuseOk = r.origin === 'quoted' ? ['quote-short', 'adapt-noncommercial', 'adapt-commercial'].filter(x => !commercial || x !== 'adapt-noncommercial') : commercial ? ['adapt-commercial'] : ['adapt-noncommercial', 'adapt-commercial'];
    if (!reuseOk.includes(s.reuse)) add(sp, `sursa ${sid} are reuse «${s.reuse}», insuficient pentru conținut ${r.origin === 'quoted' ? 'citat' : 'adaptat'} cu distribuție «${r.distribution}» (necesar: ${reuseOk.join(' sau ')})`);
    if (!sl) add(sp, `sursa ${sid} nu are un licenseId valid; drepturi insuficiente`);
    else {
      if (commercial && !sl.commercial && !sperm('commercial')) add(sp, `sursa ${sid} are licența «${s.rights.licenseId}» (necomercială): conținutul derivat nu poate fi distribuit comercial fără permisiune`);
      if (r.origin === 'adapted' && !sl.derivatives && !sperm(scope)) add(sp, `sursa ${sid} are licența «${s.rights.licenseId}» care interzice lucrările derivate`);
      if (!sl.redistribute && !sperm('public') && r.origin !== 'quoted') add(sp, `sursa ${sid} nu poate fi redistribuită (${s.rights.licenseId}) fără permisiune`);
      if (sl.shareAlike && r.licenseId !== s.rights.licenseId) add(sp, `sursa ${sid} este ${s.rights.licenseId} (ShareAlike): derivatul trebuie să poarte aceeași licență, nu «${r.licenseId ?? 'nespecificată'}»`);
      if (sl.attribution) needAttribution = true;
    }
  });
  if (needAttribution && strict && !str(r.attribution, 3, 500)) add('.attribution', 'sursele din care provine conținutul cer atribuire: completează rights.attribution');

  // a source record must not promise more reuse than its own license grants
  if (col === 'sources' && lic) {
    const sperm = scope => perm(scope);
    if (e.reuse === 'adapt-commercial' && !(lic.commercial && lic.derivatives) && !sperm('commercial')) add('', `reuse «adapt-commercial» contrazice licența «${r.licenseId}»`, 'error');
    if (e.reuse === 'adapt-noncommercial' && !lic.derivatives && !sperm('public')) add('', `reuse «adapt-noncommercial» contrazice licența «${r.licenseId}» (fără lucrări derivate)`, 'error');
  }
  return issues;
}

// ---------------------------------------------------------------- retirement and replacement
const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a.some(x => b.includes(x));
// A replacement must be able to inherit the progress recorded against the retired entity.
export const COMPAT = {
  items: (o, n) => (o.type !== n.type ? `tip de item diferit (${o.type} → ${n.type})` : !same(o.competencyIds, n.competencyIds) ? 'nicio competență comună' : null),
  cards: (o, n) => (o.conceptId !== n.conceptId ? 'concept diferit' : null),
  lessons: (o, n) => (o.moduleId !== n.moduleId && !same(o.conceptIds, n.conceptIds) ? 'alt modul și niciun concept comun' : null),
  modules: (o, n) => (!same(o.competencyIds, n.competencyIds) ? 'nicio competență comună' : null),
  competencies: (o, n) => (o.domain !== n.domain ? `domeniu diferit (${o.domain} → ${n.domain})` : null),
  missions: (o, n) => (!same(o.competencyIds, n.competencyIds) ? 'nicio competență comună' : null),
  simulations: (o, n) => (!same(o.competencyIds, n.competencyIds) ? 'nicio competență comună' : null),
};

// ctx: {mode, index, prefixToCol}. `pack.retired` may be anything: this function validates its shape too.
export function retirementIssues(pack, ctx) {
  const issues = [], add = (path, msg, level = 'error') => issues.push({ path, msg, level });
  let list = pack.retired;
  if (list !== undefined && !Array.isArray(list)) { add('$.retired', 'retired trebuie să fie listă de {id, replacedBy}'); list = []; }
  list = list ?? [];
  const entries = new Map();
  list.forEach((r, i) => {
    if (!isObj(r) || typeof r.id !== 'string') { add(`$.retired[${i}]`, 'intrare invalidă: așteptat {id, replacedBy}'); return; }
    if (entries.has(r.id)) { add(`$.retired[${i}].id`, `id retras de două ori: ${r.id}`); return; }
    if (r.replacedBy !== undefined && r.replacedBy !== null && typeof r.replacedBy !== 'string') { add(`$.retired[${i}].replacedBy`, 'replacedBy trebuie să fie id sau null'); return; }
    entries.set(r.id, { replacedBy: r.replacedBy ?? null, i });
  });
  for (const [id, h] of ctx.index) if (h.e.status === 'retired' && !entries.has(id)) add(`${h.p}.status`, `entitate retrasă fără intrare în retired (adaugă {id, replacedBy}; replacedBy: null dacă nu are înlocuitor)`);

  const follow = (start, origin) => { const seen = new Set([origin]); let cur = start; while (cur != null && entries.has(cur)) { if (seen.has(cur)) return true; seen.add(cur); cur = entries.get(cur).replacedBy; } return cur != null && seen.has(cur); };
  for (const [id, { replacedBy, i }] of entries) {
    const p = `$.retired[${i}]`, tomb = ctx.index.get(id);
    const col = tomb?.col ?? ctx.prefixToCol[id.split('.')[0]];
    if (!col) { add(`${p}.id`, `id necunoscut: ${id}`); continue; }
    if (tomb && tomb.e.status !== 'retired') add(`${p}.id`, `${id} este în retired, dar entitatea este încă «${tomb.e.status}»`);
    if (!tomb) add(`${p}.id`, `entitatea retrasă ${id} nu mai există în pachet, deci compatibilitatea înlocuitorului nu poate fi verificată (păstrează înregistrarea cu status «retired»)`, ctx.mode === 'catalog' ? 'error' : 'warn');
    if (replacedBy === null) continue;
    if (replacedBy === id) { add(`${p}.replacedBy`, `${id} nu se poate înlocui pe sine`); continue; }
    if (follow(replacedBy, id)) { add(`${p}.replacedBy`, `lanț circular de înlocuiri care revine la ${id}`); continue; }
    const target = ctx.index.get(replacedBy);
    if (!target) { add(`${p}.replacedBy`, `înlocuitor inexistent: ${replacedBy}`); continue; }
    if (target.col !== col) { add(`${p}.replacedBy`, `înlocuitor de alt tip: ${id} (${col}) → ${replacedBy} (${target.col})`); continue; }
    if (target.e.status === 'retired' || entries.has(replacedBy)) { add(`${p}.replacedBy`, `înlocuitorul ${replacedBy} este la rândul lui retras; indică direct entitatea activă`); continue; }
    if (ctx.mode === 'catalog' && target.e.status !== 'approved') add(`${p}.replacedBy`, `în catalog, înlocuitorul trebuie să fie «approved» (este «${target.e.status}»)`);
    if (tomb && COMPAT[col]) { const why = COMPAT[col](tomb.e, target.e); if (why) add(`${p}.replacedBy`, `înlocuitor incompatibil, progresul nu poate fi preluat: ${why}`); }
  }
  return issues;
}
