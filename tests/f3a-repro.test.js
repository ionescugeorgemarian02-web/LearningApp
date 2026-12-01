// F3A reproduction tests: each test states the DESIRED behaviour and is expected to FAIL on the pre-F3A validator,
// proving the audit finding. They are replaced by the full positive/negative suite in tests/contract-integrity.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePack } from '../tools/content/contract.mjs';

const base = JSON.parse(readFileSync(new URL('./fixtures/minimal-pack.json', import.meta.url), 'utf8'));
const COLS = ['sources', 'claims', 'concepts', 'competencies', 'tracks', 'modules', 'lessons', 'items', 'cards', 'simulations', 'missions', 'rubrics', 'terms'];
const REVIEW = { role: 'academic', at: '2026-12-01', independent: true, outcome: 'approved' };
// A pack the OLD validator accepts as an approved catalog (all approved, independent review present).
function approved() {
  const p = structuredClone(base);
  for (const c of COLS) for (const e of p[c]) { e.status = 'approved'; e.provenance.reviews = [{ ...REVIEW }]; }
  return p;
}
const verdict = (p, opts = { mode: 'catalog' }) => validatePack(p, opts);
const rejected = (p, opts) => { const r = verdict(p, opts); assert.equal(r.ok, false, 'validatorul a ACCEPTAT un pachet care trebuie respins'); return r; };

test('baza: pachetul aprobat în formatul vechi este acceptat (control)', () => { assert.equal(verdict(approved()).ok, true); });

// 1. G3
test('F3A-1 G3: afirmație aprobată cu verdict «neverificabil» trebuie respinsă', () => {
  const p = approved(); p.claims[0].provenance.reviews[0].verdict = 'neverificabil'; p.claims[0].provenance.reviews[0].kind = 'evidence-audit';
  rejected(p);
});

// 2. unusable sources behind verified claims
test('F3A-2a: afirmație aprobată susținută de o sursă inaccesibilă (access=unavailable)', () => { const p = approved(); p.sources[0].access = 'unavailable'; rejected(p); });
test('F3A-2b: afirmație «reviewed» susținută de o sursă fără secțiuni consultate (draft)', () => {
  const p = structuredClone(base); p.claims[0].status = 'reviewed'; p.sources[0].status = 'draft'; p.sources[0].consulted = []; rejected(p, { mode: 'authoring' });
});
test('F3A-2c: locatorul afirmației nu figurează printre secțiunile consultate', () => { const p = approved(); p.claims[0].support[0].locator = 'Capitolul 99'; rejected(p); });

// 3. review binding
test('F3A-3a: recenzie pentru altă afirmație/revizie nu aprobă această afirmație', () => {
  const p = approved(); Object.assign(p.claims[0].provenance.reviews[0], { targetId: 'clm.altceva', targetRev: 99 }); rejected(p);
});
test('F3A-3b: recenzie cu amprentă învechită (conținut modificat după recenzie)', () => {
  const p = approved(); p.claims[0].provenance.reviews[0].targetRev = p.claims[0].rev; p.claims[0].provenance.reviews[0].fingerprint = '0'.repeat(64); rejected(p);
});
test('F3A-3c: recenzie fără dată, rol, evaluator și justificare', () => {
  const p = approved(); p.claims[0].provenance.reviews = [{ independent: true, outcome: 'approved' }]; rejected(p);
});
test('F3A-3d: modificarea textului unei afirmații aprobate invalidează aprobarea', () => {
  const p = approved(); p.claims[0].provenance.reviews[0] = { ...REVIEW, targetId: p.claims[0].id, targetRev: 1, fingerprint: 'a'.repeat(64) };
  p.claims[0].text = 'Text modificat după aprobare.'; rejected(p);
});

// 5. rights
test('F3A-5a: licență NC într-un pachet comercial', () => {
  const p = approved(); p.pack.distribution = 'commercial'; for (const c of COLS) for (const e of p[c]) { e.rights = { origin: 'adapted', license: 'CC BY-NC-SA 4.0', distribution: 'commercial' }; } rejected(p);
});
test('F3A-5b: conținut adaptat dintr-o sursă «link-only», distribuit public', () => {
  const p = approved(); p.pack.distribution = 'public'; p.sources[0].reuse = 'link-only';
  for (const c of COLS) for (const e of p[c]) e.rights = { origin: 'adapted', license: 'CC BY 4.0', distribution: 'public', derivedFrom: ['src.test-textbook'] }; rejected(p);
});
test('F3A-5c: drepturi contradictorii (origine «original» dar derivat din sursă)', () => {
  const p = approved(); p.lessons[0].rights = { origin: 'original', license: 'proprietar', distribution: 'private', derivedFrom: ['src.test-textbook'] }; rejected(p);
});
test('F3A-5d: «domeniu public» cu licență «toate drepturile rezervate»', () => {
  const p = approved(); p.concepts[0].rights = { origin: 'public-domain', license: 'All rights reserved', licenseId: 'all-rights-reserved', distribution: 'private' }; rejected(p);
});

// 6. retirement
function withRetired(entries, patch = () => {}) {
  const p = structuredClone(base); const old = structuredClone(p.lessons[0]); old.id = 'les.old'; old.status = 'retired';
  const nw = structuredClone(p.lessons[0]); nw.id = 'les.new'; p.modules[0].lessonIds = ['les.test-lesson', 'les.old', 'les.new'];
  p.lessons.push(old, nw); p.retired = entries; patch(p); return p;
}
test('control 6: înlocuire corectă (lecție → lecție activă) este acceptată', () => { const r = verdict(withRetired([{ id: 'les.old', replacedBy: 'les.new' }]), { mode: 'authoring' }); assert.equal(r.ok, true, JSON.stringify(r.errors)); });
test('F3A-6a: înlocuitor de alt tip (lecție → concept)', () => rejected(withRetired([{ id: 'les.old', replacedBy: 'con.test-concept' }]), { mode: 'authoring' }));
test('F3A-6b: înlocuitor la rândul lui retras', () => rejected(withRetired([{ id: 'les.old', replacedBy: 'les.old2' }], p => { const o2 = structuredClone(p.lessons[0]); o2.id = 'les.old2'; o2.status = 'retired'; p.lessons.push(o2); p.modules[0].lessonIds.push('les.old2'); }), { mode: 'authoring' }));
test('F3A-6c: lanț circular de înlocuiri', () => rejected(withRetired([{ id: 'les.old', replacedBy: 'les.old2' }, { id: 'les.old2', replacedBy: 'les.old' }], p => { const o2 = structuredClone(p.lessons[0]); o2.id = 'les.old2'; o2.status = 'retired'; p.lessons.push(o2); p.modules[0].lessonIds.push('les.old2'); }), { mode: 'authoring' }));
test('F3A-6d: auto-înlocuire', () => rejected(withRetired([{ id: 'les.old', replacedBy: 'les.old' }]), { mode: 'authoring' }));
test('F3A-6e: înlocuitor nealiniat (alt tip de item) pentru un item retras', () => {
  const p = structuredClone(base); const old = structuredClone(p.items[0]); old.id = 'itm.old'; old.status = 'retired'; p.items.push(old);
  p.retired = [{ id: 'itm.old', replacedBy: 'itm.test-rewrite' }]; rejected(p, { mode: 'authoring' }); // single-choice replaced by rewrite
});
test('F3A-6f: entitate retrasă fără intrare în lista de înlocuiri', () => rejected(withRetired([]), { mode: 'authoring' }));

// 7. robustness (TypeError)
const BAD = [null, 0, 1, true, '', 'text', [], [1], [null], {}, { a: 1 }];
test('F3A-7: nicio structură invalidă nu produce excepție (TypeError) în validator', () => {
  const thrown = [];
  const walk = (node, path, root) => {
    if (node === null || typeof node !== 'object') return;
    for (const k of Object.keys(node)) {
      const orig = node[k];
      for (const bad of BAD) { node[k] = structuredClone(bad); try { validatePack(root, { mode: 'authoring' }); } catch (e) { thrown.push(`${path}.${k}=${JSON.stringify(bad)} → ${e.message}`); } }
      node[k] = orig; walk(orig, `${path}.${k}`, root);
    }
  };
  const p = structuredClone(base); walk(p, '$', p);
  for (const v of [null, undefined, 0, 'x', [], () => 1]) { try { validatePack(v, { mode: 'authoring' }); } catch (e) { thrown.push('rădăcină ' + String(v) + ' → ' + e.message); } }
  assert.equal(thrown.length, 0, `${thrown.length} excepții, de ex.:\n` + thrown.slice(0, 8).join('\n'));
});

// 8. authoring vs catalog separation
test('F3A-8a: mod necunoscut este respins (nu devine tăcut permisiv)', () => { for (const mode of ['prod', 'Catalog', 'authoringx', 0, null]) rejected(structuredClone(base), { mode }); });
test('F3A-8b: catalogul respinge o lecție aprobată care trimite la o afirmație retrasă', () => { const p = approved(); p.claims[0].status = 'retired'; rejected(p); });
test('F3A-8c: un pachet de authoring nu poate trece prin catalog (și invers)', () => {
  const a = approved(); a.pack.channel = 'authoring'; rejected(a, { mode: 'catalog' });
  const c = structuredClone(base); c.pack.channel = 'catalog'; rejected(c, { mode: 'authoring' });
});
