import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePack } from '../tools/content/contract.mjs';
import { buildAll, AI_REVIEWER } from '../tools/content/build-library.mjs';
import { approveForPersonalUse, reviewSummary, ownerApprovedOnly, CONFIRM_PHRASE, OwnerReviewError } from '../owner-review.js';
import { LibraryStore } from '../library.js';
import { projectPacks } from '../catalog-view.js';
import { MemoryBackend } from './helpers/memory-backend.js';

const TODAY = '2026-12-02';
const { results } = buildAll({ write: false });
const packs = results.map(r => r.pack);
const vol1 = () => structuredClone(packs.find(p => p.pack.id === 'pack.vol1-invatare'));
const ok = { ownerName: 'Proprietarul Aplicației', phrase: CONFIRM_PHRASE, today: TODAY };
const code = c => e => e instanceof OwnerReviewError && e.code === c;

test('pachetele construite din surse trec validatorul în modul authoring și nu pot fi importate direct', () => {
  for (const { pack, res } of results) {
    assert.ok(res.ok, `${pack.pack.id}: ${res.errors.map(e => e.path + ' ' + e.msg).slice(0, 3).join(' | ')}`);
    assert.equal(pack.pack.channel, 'authoring'); assert.equal(pack.pack.distribution, 'private');
    assert.equal(validatePack(pack, { mode: 'catalog', today: TODAY }).ok, false, 'un pachet AI neaprobat nu trebuie să treacă în catalog');
  }
});

test('fiecare afirmație are un audit AI de dovezi (rol «model», niciodată independent) legat de amprentă', () => {
  for (const p of packs) for (const c of p.claims) {
    const a = c.provenance.reviews.filter(r => r.kind === 'evidence-audit');
    assert.equal(a.length, 1, c.id); assert.equal(a[0].reviewer.role, 'model'); assert.equal(a[0].reviewer.name, AI_REVIEWER.name); assert.equal(a[0].independent, false);
    assert.ok(c.support.every(s => p.sources.find(x => x.id === s.sourceId).consulted.includes(s.locator)), `${c.id}: locator neconsultat`);
  }
});

test('aprobarea cere nume și fraza exactă; fără ele nu se aprobă nimic', () => {
  assert.throws(() => approveForPersonalUse(vol1(), { ...ok, ownerName: ' ' }), code('NAME'));
  assert.throws(() => approveForPersonalUse(vol1(), { ...ok, phrase: 'aprob' }), code('PHRASE'));
  assert.throws(() => approveForPersonalUse(vol1(), { ...ok, ownerName: AI_REVIEWER.name }), code('NOT_INDEPENDENT'));
});

test('aprobarea refuză pachetele publice sau invalide (nu ocolește recenzia de specialitate)', () => {
  const pub = vol1(); pub.pack.distribution = 'public';
  assert.throws(() => approveForPersonalUse(pub, ok), code('PACK'));
  const bad = vol1(); bad.lessons[0].segments[1].claimIds = ['clm.nu-exista'];
  assert.throws(() => approveForPersonalUse(bad, ok), code('PACK'));
  assert.equal(reviewSummary(bad, { today: TODAY }).ok, false);
});

test('aprobare reușită: catalog valid, recenzie umană pe fiecare entitate, auditul AI păstrat, eticheta «doar proprietar»', () => {
  const src = vol1(), out = approveForPersonalUse(src, ok);
  assert.equal(out.pack.channel, 'catalog');
  const v = validatePack(out, { mode: 'catalog', today: TODAY }); assert.ok(v.ok, v.errors.slice(0, 3).map(e => e.path + ' ' + e.msg).join(' | '));
  for (const col of ['sources', 'claims', 'lessons', 'items']) for (const e of out[col]) {
    assert.equal(e.status, 'approved');
    const own = e.provenance.reviews.filter(r => r.reviewer.role === 'owner');
    assert.equal(own.length, 1); assert.equal(own[0].independent, true); assert.equal(own[0].reviewer.kind, 'human');
  }
  assert.ok(out.claims.every(c => c.provenance.reviews.some(r => r.kind === 'evidence-audit' && r.reviewer.role === 'model')));
  assert.ok(ownerApprovedOnly(out));
  assert.equal(src.pack.channel, 'authoring', 'originalul nu se modifică');
});

test('orice modificare după aprobare invalidează recenzia (amprenta), deci catalogul o respinge', () => {
  const out = approveForPersonalUse(vol1(), ok);
  out.lessons[0].segments[1].body += ' Text adăugat ulterior.';
  const v = validatePack(out, { mode: 'catalog', today: TODAY });
  assert.equal(v.ok, false); assert.match(v.errors.map(e => e.msg).join(' '), /recenzie independentă|învechite/);
});

test('pachetul aprobat se importă prin importatorul existent și apare în proiecția bibliotecii', async () => {
  const lib = new LibraryStore(new MemoryBackend(), { now: () => Date.parse(TODAY + 'T10:00:00Z') });
  const out = approveForPersonalUse(vol1(), ok);
  const rep = await lib.importPack(out);
  assert.equal(rep.version, '1.0.0'); assert.ok(rep.added.length > 100);
  const rec = await lib.read(); assert.equal(rec.packs.length, 1);
  const { catalog, index } = projectPacks(rec.packs.map(e => e.pack));
  assert.equal(catalog.lessons.filter(l => l.origin === 'v2').length, out.lessons.length);
  assert.ok(catalog.modules.length >= 6); assert.equal(index.items.size, out.items.length);
});

test('rezumatul pentru proprietar spune onest ce a fost citit', () => {
  const s = reviewSummary(vol1(), { today: TODAY });
  assert.ok(s.ok, s.problems.join(' '));
  assert.equal(s.claimsWithAiAudit, s.claims); assert.ok(s.booksNotRead >= 7); assert.ok(s.abstractOnlySources >= 10);
  assert.equal(s.aiEntities, s.total);
});
