// Owner approval for personal use (QUALITY_GATES: «approved … proprietarul pentru privat»).
// An «authoring» pack written with AI cannot enter the active catalog by itself: the contract requires an independent HUMAN
// review for every AI-made entity. This module lets the owner record that review on this device, after previewing the pack:
// each entity receives a review {reviewer: owner (human), independent: true} bound to its exact revision and fingerprint,
// the pack becomes «catalog» + «private», and the result is validated by the SAME validator as every import.
// Nothing is approved automatically: the caller must pass the owner's name and the exact confirmation phrase typed by them.
// Limits that stay visible: this is not an academic review; claims keep their AI evidence-audit (reviewer «model»).
import { validatePack, fingerprintEntity, COLLECTIONS } from './tools/content/contract.mjs';

export const CONFIRM_PHRASE = 'APROB PENTRU UZ PERSONAL';
export const OWNER_JUSTIFICATION = 'Aprobat de proprietar pentru uz personal pe propriul dispozitiv, după previzualizarea pachetului în aplicație. Nu este o recenzie academică independentă.';

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const entities = pack => COLLECTIONS.flatMap(col => (Array.isArray(pack[col]) ? pack[col] : []).map(e => [col, e]));

export class OwnerReviewError extends Error { constructor(code, message) { super(message); this.code = code; } }

// What the owner sees before deciding. Pure; never throws on a malformed pack (returns problems instead).
export function reviewSummary(pack, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const problems = [];
  if (!isObj(pack) || pack.format !== 'learningapp.pack' || !isObj(pack.pack)) return { ok: false, problems: ['Fișierul nu este un pachet de conținut v2.'] };
  if (pack.pack.channel !== 'authoring') problems.push('Pachetul nu este marcat «authoring»; aprobarea proprietarului se aplică doar pachetelor în lucru.');
  if (pack.pack.distribution !== 'private') problems.push('Doar pachetele pentru uz personal («private») pot fi aprobate de proprietar; distribuția publică sau comercială cere o recenzie de specialitate.');
  const v = validatePack(pack, { mode: 'authoring', today });
  if (!v.ok) problems.push(`Pachetul nu trece validarea (${v.errors.length} erori; prima: ${v.errors[0].path} ${v.errors[0].msg}).`);
  const all = entities(pack), live = all.filter(([, e]) => isObj(e) && e.status !== 'retired');
  const nonPrivate = live.filter(([, e]) => e.rights?.distribution !== 'private');
  if (nonPrivate.length) problems.push(`${nonPrivate.length} entități nu sunt marcate «private».`);
  const ai = live.filter(([, e]) => ['ai', 'ai+human'].includes(e.provenance?.createdBy)).length;
  const claims = (pack.claims ?? []).filter(isObj);
  const audited = claims.filter(c => (c.provenance?.reviews ?? []).some(r => r?.kind === 'evidence-audit')).length;
  const sources = (pack.sources ?? []).filter(isObj);
  return {
    ok: problems.length === 0, problems, warnings: v.warnings?.length ?? 0,
    id: pack.pack.id, title: pack.pack.title, version: pack.pack.version,
    counts: Object.fromEntries(COLLECTIONS.map(c => [c, Array.isArray(pack[c]) ? pack[c].length : 0])),
    aiEntities: ai, total: live.length, claims: claims.length, claimsWithAiAudit: audited,
    abstractOnlySources: sources.filter(s => s.access === 'abstract-only').length,
    booksNotRead: sources.filter(s => s.kind === 'book' && s.access !== 'open').length,
    modules: (pack.modules ?? []).filter(isObj).map(m => ({ id: m.id, title: m.title, lessons: (m.lessonIds ?? []).length })),
  };
}

// Returns the catalog pack. Throws OwnerReviewError when the owner input or the pack does not allow approval.
export function approveForPersonalUse(pack, { ownerName, phrase, today = new Date().toISOString().slice(0, 10) } = {}) {
  const name = typeof ownerName === 'string' ? ownerName.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 120) throw new OwnerReviewError('NAME', 'Scrie numele tău (2–120 caractere): recenzia se înregistrează pe numele proprietarului.');
  if (phrase !== CONFIRM_PHRASE) throw new OwnerReviewError('PHRASE', `Pentru confirmare, scrie exact: ${CONFIRM_PHRASE}`);
  const sum = reviewSummary(pack, { today });
  if (!sum.ok) throw new OwnerReviewError('PACK', sum.problems.join(' '));
  const out = structuredClone(pack);
  out.pack.channel = 'catalog';
  const index = new Map(entities(out).filter(([, e]) => isObj(e) && typeof e.id === 'string').map(([col, e]) => [e.id, { col, e }]));
  for (const [id, { col, e }] of index) {
    if (e.status === 'retired') continue;
    const prov = isObj(e.provenance) ? e.provenance : {};
    const authors = (prov.authors ?? []).map(a => String(a).trim().toLowerCase());
    if (authors.includes(name.toLowerCase())) throw new OwnerReviewError('NOT_INDEPENDENT', `Numele «${name}» apare printre autorii entității ${id}; o recenzie proprie nu este independentă.`);
    const review = { kind: 'pedagogic', targetId: id, targetRev: e.rev, fingerprint: fingerprintEntity(e, col, index), reviewer: { name, kind: 'human', role: 'owner' }, at: today, outcome: 'approved', independent: true, justification: OWNER_JUSTIFICATION };
    e.provenance = { ...prov, reviews: [...(Array.isArray(prov.reviews) ? prov.reviews : []), review] };
    e.status = 'approved';
  }
  const v = validatePack(out, { mode: 'catalog', today });
  if (!v.ok) throw new OwnerReviewError('VALIDATION', `Pachetul aprobat nu trece validarea de catalog: ${v.errors[0].path} ${v.errors[0].msg}`);
  return out;
}

// True when every live entity of a catalog pack was approved by the owner only (no expert review): the UI labels it.
export function ownerApprovedOnly(pack) {
  const live = entities(pack ?? {}).filter(([, e]) => isObj(e) && e.status === 'approved');
  return live.length > 0 && live.every(([, e]) => (e.provenance?.reviews ?? []).some(r => r?.reviewer?.role === 'owner' && r.outcome === 'approved'))
    && !live.some(([, e]) => (e.provenance?.reviews ?? []).some(r => ['domain-expert', 'external-expert'].includes(r?.reviewer?.role) && r.outcome === 'approved'));
}
