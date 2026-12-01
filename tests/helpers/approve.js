// Test helper: turns the (authoring) fixture into a compliant catalog pack with real fingerprints and well-formed reviews.
import { readFileSync } from 'node:fs';
import { computeFingerprints } from '../../tools/content/contract.mjs';

export const COLS = ['sources', 'claims', 'concepts', 'competencies', 'tracks', 'modules', 'lessons', 'items', 'cards', 'simulations', 'missions', 'rubrics', 'terms'];
export const TODAY = '2027-01-01';
export const OPTS = { mode: 'catalog', today: TODAY };
export const baseFixture = () => JSON.parse(readFileSync(new URL('../fixtures/minimal-pack.json', import.meta.url), 'utf8'));

export const human = (role = 'owner', name = 'Revizor Uman') => ({ name, kind: 'human', role });
export const model = (name = 'evidence-auditor') => ({ name, kind: 'ai', role: 'model' });
export function review(e, fp, kind, extra = {}) {
  return { kind, targetId: e.id, targetRev: e.rev, fingerprint: fp, reviewer: human(), at: '2026-12-01', outcome: 'approved', independent: true,
    justification: 'Verificat în teste: surse citite, locatori confirmați și drepturi clarificate.', ...extra };
}
export const fpOf = (pack, id) => computeFingerprints(pack).find(x => x.id === id).fingerprint;

// Adds a current, well-formed set of reviews to every entity and marks the pack as a catalog.
export function approveAll(pack = baseFixture(), { reviewerRole = 'owner', rights = false } = {}) {
  pack.pack.channel = 'catalog';
  const fps = new Map(computeFingerprints(pack).map(x => [x.id, x.fingerprint]));
  for (const col of COLS) for (const e of pack[col]) {
    if (e.status === 'retired') continue;   // tombstones keep their status
    e.status = 'approved';
    const fp = fps.get(e.id), reviews = [review(e, fp, 'academic', { reviewer: human(reviewerRole) })];
    if (rights) reviews.push(review(e, fp, 'rights', { reviewer: human('legal', 'Jurist Extern') }));
    if (col === 'claims') reviews.push(review(e, fp, 'evidence-audit', { reviewer: model(), independent: false, verdict: 'susținut' }));
    e.provenance.reviews = reviews;
  }
  return pack;
}
// Recompute and replace every review fingerprint (use after deliberately editing content that should stay approved).
export function restamp(pack) {
  const fps = new Map(computeFingerprints(pack).map(x => [x.id, x.fingerprint]));
  for (const col of COLS) for (const e of pack[col]) for (const r of e.provenance.reviews ?? []) if (r.targetId === e.id) { r.targetRev = e.rev; r.fingerprint = fps.get(e.id); }
  return pack;
}

// A commercial catalog pack that satisfies every rule (the positive control for rights tests).
export function commercialPack() {
  const p = baseFixture(); p.pack.distribution = 'commercial';
  for (const col of COLS) for (const e of p[col]) e.rights = { origin: 'original', license: 'Conținut propriu', licenseId: 'owner-original', distribution: 'commercial' };
  p.sources[0].rights = { origin: 'original', license: 'CC BY 4.0', licenseId: 'CC-BY-4.0', distribution: 'commercial', attribution: 'Autor Fictiv (2020), CC BY 4.0' };
  p.sources[0].reuse = 'adapt-commercial';
  return approveAll(p, { reviewerRole: 'external-expert', rights: true });
}
