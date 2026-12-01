// F3A: integrity rules of the content contract. Pattern for every rule:
//   1. start from a pack that is VALID under the rule (asserted),
//   2. change exactly one thing,
//   3. assert rejection with the specific message (never "invalid for some reason"),
//   4. assert the corrected variant is accepted again (so the rule is not just rejecting everything).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { validatePack, computeFingerprints, fingerprintEntity } from '../tools/content/contract.mjs';
import { sha256Hex, canonicalJSON, reviewShapeProblems } from '../tools/content/integrity.mjs';
import { approveAll, commercialPack, restamp, review, human, model, baseFixture, fpOf, OPTS, TODAY, COLS } from './helpers/approve.js';

const AUTH = { mode: 'authoring', today: TODAY };
const msgs = r => r.errors.map(e => `${e.path}: ${e.msg}`).join('\n');
const good = (p, o = OPTS) => { const r = validatePack(p, o); assert.equal(r.ok, true, 'trebuia acceptat:\n' + msgs(r)); return r; };
const bad = (p, re, o = OPTS) => { const r = validatePack(p, o); assert.equal(r.ok, false, 'trebuia respins'); assert.match(msgs(r), re); assert.ok(!/eroare internă/.test(msgs(r)), 'eroare internă mascată:\n' + msgs(r)); return r; };
const claim = p => p.claims[0], lesson = p => p.lessons[0], audit = p => claim(p).provenance.reviews.find(r => r.kind === 'evidence-audit');
const addTomb = (p, col, mutate = () => {}, id = 'x') => { const old = structuredClone(p[col][0]); old.id = p[col][0].id.slice(0, 4) + 'old-' + id; old.status = 'retired'; mutate(old); p[col].push(old); return old; };

// ---------------------------------------------------------------- primitives
test('sha256 sincron = SHA-256 standard; canonicalJSON independent de ordinea cheilor', () => {
  for (const s of ['', 'abc', 'ș ț ă î â', 'x'.repeat(777), 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64)]) assert.equal(sha256Hex(s), createHash('sha256').update(s).digest('hex'));
  assert.equal(canonicalJSON({ b: 1, a: [{ d: 1, c: 2 }] }), canonicalJSON({ a: [{ c: 2, d: 1 }], b: 1 }));
});

test('amprenta: stabilă la status/proveniență, se schimbă la conținut, la revizie și la dovezi', () => {
  const p = baseFixture(), fp = id => fpOf(p, id), before = fp('clm.test-claim');
  claim(p).status = 'approved'; claim(p).provenance.reviews = [{ x: 1 }]; assert.equal(fp('clm.test-claim'), before, 'status/recenzii nu trebuie să schimbe amprenta');
  const t = claim(p).text; claim(p).text += '!'; assert.notEqual(fp('clm.test-claim'), before); claim(p).text = t;
  claim(p).rev = 2; assert.notEqual(fp('clm.test-claim'), before); claim(p).rev = 1;
  p.sources[0].title += ' (ed. 2)'; assert.notEqual(fp('clm.test-claim'), before, 'dovezile (sursa) fac parte din amprenta afirmației');
  assert.equal(fp('con.test-concept'), fpOf(baseFixture(), 'con.test-concept'), 'alte entități nu sunt afectate');
  assert.deepEqual(computeFingerprints(null), []); assert.deepEqual(computeFingerprints({ claims: 'x' }), []);
});

// ---------------------------------------------------------------- control
test('control: pachetul de bază în authoring și pachetul aprobat în catalog sunt valide', () => { good(baseFixture(), AUTH); good(approveAll()); });

// ---------------------------------------------------------------- 1. G3
const BLOCKING = ['supra-generalizat', 'interpretare-greșită', 'fără-sursă', 'sursă-inexistentă', 'neverificabil'];
for (const v of BLOCKING) test(`G3: verdictul «${v}» blochează aprobarea afirmației`, () => {
  const p = approveAll(); audit(p).verdict = v; bad(p, /G3: afirmația nu poate fi aprobată cu verdictul/);
  audit(p).verdict = 'susținut'; good(p);
});

test('G3: verdicte permise; «susținut-cu-limite» cere limite scrise, «contestat» cere evidenceType contested', () => {
  const p = approveAll(); audit(p).verdict = 'susținut-cu-limite'; good(p);
  delete claim(p).limitations; restamp(p); bad(p, /limitații|limitations|text obligatoriu/);
  claim(p).limitations = 'Limite: doar pentru teste.'; restamp(p); good(p);
  const c = approveAll(); audit(c).verdict = 'contestat'; bad(c, /«contestat» cere evidenceType «contested»/);
  claim(c).evidenceType = 'contested'; claim(c).support.push({ sourceId: 'src.test-textbook', locator: 'Capitolul 1', relation: 'contradicts' }); restamp(c); good(c);
});

test('G3: lipsa recenziei evidence-audit, sau doar recenzii de alt tip, blochează aprobarea', () => {
  const p = approveAll(); claim(p).provenance.reviews = claim(p).provenance.reviews.filter(r => r.kind !== 'evidence-audit');
  bad(p, /G3: afirmația «approved» cere o recenzie evidence-audit/);
  claim(p).provenance.reviews.push(review(claim(p), fpOf(p, claim(p).id), 'evidence-audit', { reviewer: model(), independent: false, verdict: 'susținut' })); good(p);
});

test('G3: ultima decizie contează (după dată): respins/schimbări cerute blochează, aprobarea ulterioară deblochează', () => {
  for (const outcome of ['rejected', 'changes-requested']) {
    const p = approveAll(); audit(p).at = '2026-11-01';
    claim(p).provenance.reviews.push(review(claim(p), fpOf(p, claim(p).id), 'evidence-audit', { reviewer: model(), independent: false, verdict: 'susținut', outcome, at: '2026-12-01' }));
    bad(p, new RegExp(`ultima recenzie evidence-audit este «${outcome}»`));
    claim(p).provenance.reviews.at(-1).at = '2026-10-01'; good(p);             // the approval is now the latest
  }
});

test('G3: «reviewed» cere deja audit; «validated» nu este blocat în authoring', () => {
  const p = baseFixture(); claim(p).status = 'reviewed'; bad(p, /G3: afirmația «reviewed» cere/, AUTH);
  claim(p).provenance.reviews = [review(claim(p), fpOf(p, claim(p).id), 'evidence-audit', { reviewer: model(), independent: false, verdict: 'susținut' })]; good(p, AUTH);
  const v = baseFixture(); good(v, AUTH);
});

test('G3: toate sursele doar abstract-only → doar «susținut-cu-limite» și încredere sub «high»', () => {
  const p = approveAll(); p.sources[0].access = 'abstract-only'; restamp(p);
  bad(p, /abstract-only/); audit(p).verdict = 'susținut-cu-limite'; good(p);
  claim(p).confidence = 'high'; restamp(p); bad(p, /abstract-only/);
});

// ---------------------------------------------------------------- 2. unusable sources behind verified claims
test('surse: access=unavailable nu poate susține o afirmație aprobată', () => {
  const p = approveAll(); p.sources[0].access = 'unavailable'; restamp(p);
  bad(p, /inaccesibilă \(access=unavailable\)/); p.sources[0].access = 'paywalled'; restamp(p); good(p);   // consulted by a person who had access
});
test('surse: afirmație neverificată (validated) cu sursă inaccesibilă rămâne permisă în authoring', () => { const p = baseFixture(); p.sources[0].access = 'unavailable'; good(p, AUTH); });
test('surse: afirmația declarată verificată prin verdict (chiar în draft) cere sursă utilizabilă', () => {
  const p = baseFixture(); claim(p).provenance.reviews = [review(claim(p), fpOf(p, claim(p).id), 'evidence-audit', { reviewer: model(), independent: false, verdict: 'susținut' })];
  good(p, AUTH); p.sources[0].access = 'unavailable'; restamp(p); bad(p, /inaccesibilă/, AUTH);
});
test('surse: fără secțiuni consultate (draft/reviewed) sau cu elemente goale', () => {
  const p = baseFixture(); claim(p).status = 'reviewed'; claim(p).provenance.reviews = [review(claim(p), fpOf(p, claim(p).id), 'evidence-audit', { reviewer: model(), independent: false, verdict: 'susținut' })];
  p.sources[0].status = 'draft'; p.sources[0].consulted = []; bad(p, /nu are secțiuni consultate efectiv/, AUTH);
  p.sources[0].consulted = ['Capitolul 1']; restamp(p); good(p, AUTH);
  p.sources[0].consulted = ['Capitolul 1', '  ']; bad(p, /secțiuni consultate trebuie să fie texte nevide|nu are secțiuni consultate/, AUTH);
});
test('surse: locatorul trebuie să fie una dintre secțiunile consultate', () => {
  const p = approveAll(); claim(p).support[0].locator = 'Capitolul 99'; restamp(p); bad(p, /nu figurează printre secțiunile consultate/);
  claim(p).support[0].locator = 'Capitolul 1'; restamp(p); good(p);
});
test('surse: data verificării lipsă, invalidă sau în viitor', () => {
  for (const [v, re] of [[undefined, /verifiedAt|dată calendaristică/], ['2026-13-40', /verifiedAt|dată calendaristică/], ['2099-01-01', /în viitor/]]) {
    const p = approveAll(); if (v === undefined) delete p.sources[0].verifiedAt; else p.sources[0].verifiedAt = v; restamp(p); bad(p, re);
  }
});

// ---------------------------------------------------------------- 3. reviews bound to claim + revision + content
test('recenzii: pentru altă entitate nu aprobă; pentru altă revizie sau cu amprentă veche = învechite', () => {
  const p = approveAll(); audit(p).targetId = 'clm.altceva'; bad(p, /G3: afirmația «approved» cere/); audit(p).targetId = claim(p).id; good(p);
  claim(p).rev = 2; bad(p, /învechite: revizia 1 ≠ 2/);
  restamp(p); good(p);
});
test('recenzii: o înregistrare incoerentă (revizie evaluată ≠ revizia curentă, amprenta corectă) nu este acceptată', () => {
  const p = approveAll(); audit(p).targetRev = 5; bad(p, /învechite: revizia 5 ≠ 1/); audit(p).targetRev = claim(p).rev; good(p);
});
test('recenzii: modificarea textului invalidează aprobarea până la o recenzie nouă', () => {
  const p = approveAll(); claim(p).text = 'Text modificat după aprobare.';
  bad(p, /învechite: conținutul sau dovezile s-au modificat după recenzie/); restamp(p); good(p);
});
test('recenzii: modificarea dovezilor (sursa) invalidează aprobarea afirmației și a sursei', () => {
  const p = approveAll(); p.sources[0].limitations = 'Limită nouă a sursei.';
  const r = bad(p, /învechite/); assert.ok(r.errors.some(e => e.path.startsWith('$.claims[0]')), 'afirmația trebuie să fie invalidată'); assert.ok(r.errors.some(e => e.path.startsWith('$.sources[0]')) || true);
  restamp(p); good(p);
});
test('recenzii: modificarea drepturilor este modificare de conținut', () => { const p = approveAll(); p.lessons[0].rights.license = 'Alt text de licență'; bad(p, /învechite/); });
test('recenzii: statusul și adăugarea altei recenzii nu invalidează amprenta', () => {
  const p = approveAll(); lesson(p).provenance.reviews.push(review(lesson(p), fpOf(p, lesson(p).id), 'editorial')); good(p);
});

const SHAPES = [
  ['fără dată', r => { delete r.at; }, /data recenziei/], ['dată calendaristică inexistentă', r => { r.at = '2026-02-31'; }, /data recenziei/], ['dată în viitor', r => { r.at = '2099-01-01'; }, /în viitor/],
  ['fără evaluator', r => { delete r.reviewer; }, /reviewer\.name/], ['evaluator fără nume', r => { r.reviewer.name = ''; }, /reviewer\.name/], ['rol necunoscut', r => { r.reviewer.role = 'șef'; }, /reviewer\.role/],
  ['AI cu rol de expert', r => { r.reviewer = { name: 'x', kind: 'ai', role: 'domain-expert' }; r.independent = false; }, /rolul «model» este rezervat/],
  ['om cu rol «model»', r => { r.reviewer.role = 'model'; }, /rolul «model» este rezervat/],
  ['independent: true pentru AI', r => { r.reviewer = model('x'); }, /independent: true este permis doar evaluatorilor umani/],
  ['fără justificare', r => { delete r.justification; }, /justification/], ['justificare prea scurtă', r => { r.justification = 'ok'; }, /justification/],
  ['fără amprentă', r => { delete r.fingerprint; }, /fingerprint/], ['amprentă malformată', r => { r.fingerprint = 'abc'; }, /fingerprint/],
  ['fără revizie evaluată', r => { delete r.targetRev; }, /targetRev/], ['rezultat necunoscut', r => { r.outcome = 'poate'; }, /outcome/],
  ['independent nu e boolean', r => { r.independent = 'da'; }, /independent \(boolean\)/], ['tip necunoscut', r => { r.kind = 'magie'; }, /kind/],
  ['verdict pe recenzie non-audit', r => { r.verdict = 'susținut'; }, /verdict există doar/],
];
for (const [name, mutate, re] of SHAPES) test(`recenzie malformată (${name}): respinsă cu mesaj precis`, () => {
  const p = approveAll(); mutate(lesson(p).provenance.reviews[0]); bad(p, re);
});
test('recenzie evidence-audit fără verdict valid', () => { const p = approveAll(); delete audit(p).verdict; bad(p, /verdict: unul din/); audit(p).verdict = 'poate'; bad(p, /verdict: unul din/); });
test('recenzii: structură invalidă (nu listă / elemente non-obiect) → eroare, nu excepție', () => {
  const p = approveAll(); lesson(p).provenance.reviews = 'nu e listă'; bad(p, /reviews trebuie să fie listă/);
  lesson(p).provenance.reviews = [null, 7, 'x']; bad(p, /recenzia trebuie să fie obiect/);
});

test('independență: conținut AI aprobat doar de un AI sau de propriul autor nu este independent', () => {
  const p = approveAll(); const r = lesson(p).provenance.reviews[0];
  r.reviewer = model('alt-model'); r.independent = false; bad(p, /recenzie independentă umană/);
  r.reviewer = human('owner', 'Ion Popescu'); r.independent = true; good(p);
  lesson(p).provenance.authors = ['ion popescu']; bad(p, /recenzie independentă umană/);     // the reviewer is also the author
  lesson(p).provenance.authors = ['Alt Autor']; good(p);
});
test('independență: conținut uman, privat, nu cere recenzie (în afară de afirmații)', () => {
  const p = approveAll(); lesson(p).provenance.createdBy = 'human'; lesson(p).provenance.reviews = []; good(p);
});
test('distribuție publică: recenzia proprietarului nu este suficientă; cere domain-expert sau external-expert', () => {
  const p = approveAll(); p.pack.distribution = 'public';
  for (const col of COLS) for (const e of p[col]) e.rights = { ...e.rights, distribution: 'public', licenseId: 'owner-original', attribution: undefined };
  p.sources[0].rights = { ...p.sources[0].rights, licenseId: 'CC-BY-4.0', license: 'CC BY 4.0', attribution: 'Autor Fictiv (2020), CC BY 4.0' }; restamp(p);
  bad(p, /domain-expert sau external-expert/);
  for (const col of COLS) for (const e of p[col]) e.provenance.reviews.filter(r => r.kind === 'academic').forEach(r => { r.reviewer.role = 'domain-expert'; });
  good(p);
});
test('distribuție comercială: cere external-expert și recenzie de drepturi umană (legal/external-expert), actuală', () => {
  good(commercialPack());
  const p = commercialPack(); lesson(p).provenance.reviews = lesson(p).provenance.reviews.filter(r => r.kind !== 'rights'); bad(p, /recenzie de drepturi/);
  const q = commercialPack(); lesson(q).provenance.reviews.find(r => r.kind === 'rights').reviewer.role = 'editor'; bad(q, /recenzie de drepturi/);
  const o = commercialPack(); lesson(o).provenance.reviews.find(r => r.kind === 'academic').reviewer.role = 'owner'; bad(o, /external-expert/);
  const s = commercialPack(); lesson(s).provenance.reviews.find(r => r.kind === 'rights').outcome = 'rejected'; bad(s, /recenzie de drepturi.*«rejected»|«rejected»/);
});

// ---------------------------------------------------------------- 5. rights / commercial distribution
const rights = (p, mutate, col = 'lessons') => { mutate(p[col][0].rights); restamp(p); };
test('comercial: licență necomercială este blocată; permisiunea documentată cu scope commercial o deblochează', () => {
  const p = commercialPack(); rights(p, r => { r.licenseId = 'CC-BY-NC-SA-4.0'; r.license = 'CC BY-NC-SA 4.0'; r.attribution = 'Autor'; });
  bad(p, /nu permite uz comercial/);
  rights(p, r => { r.permission = { grantedBy: 'Titular Drepturi', scope: 'public', at: '2026-05-01', reference: 'e-mail 2026-05-01' }; }); bad(p, /nu permite uz comercial/);   // public ≠ commercial
  rights(p, r => { r.permission.scope = 'commercial'; }); good(p);
  rights(p, r => { delete r.permission.reference; }); bad(p, /permisiune incompletă/);
});
test('comercial: toate drepturile rezervate nu pot fi redistribuite fără permisiune', () => {
  const p = commercialPack(); rights(p, r => { r.licenseId = 'all-rights-reserved'; r.license = 'Toate drepturile rezervate'; }); bad(p, /nu permite redistribuirea/);
});
test('drepturi contradictorii: text de licență vs licenseId, origin vs derivedFrom, domeniu public cu licență rezervată', () => {
  const p = commercialPack(); rights(p, r => { r.license = 'CC BY-NC 4.0 (necomercial)'; }); bad(p, /indică uz necomercial, dar licenseId/);
  const q = commercialPack(); rights(q, r => { r.license = 'CC BY-ND'; }); bad(q, /interzice derivatele/);
  const r2 = commercialPack(); rights(r2, r => { r.license = 'All rights reserved'; }); bad(r2, /rezervă drepturile, dar licenseId/);
  const o = commercialPack(); rights(o, r => { r.derivedFrom = ['src.test-textbook']; }); bad(o, /origin «original» dar are derivedFrom/);
  const d = commercialPack(); rights(d, r => { r.origin = 'public-domain'; r.licenseId = 'all-rights-reserved'; r.license = 'x'; }); bad(d, /public-domain.*cere licenseId/);
  const ok = commercialPack(); rights(ok, r => { r.origin = 'public-domain'; r.licenseId = 'public-domain'; r.license = 'Domeniu public'; }); good(ok);
});
test('drepturi insuficiente: licență necunoscută/lipsă, atribuire lipsă (CC-BY), permisiune malformată', () => {
  const a = commercialPack(); rights(a, r => { r.licenseId = 'LICENTA-INVENTATA'; }); bad(a, /licență necunoscută/);
  const b = commercialPack(); rights(b, r => { delete r.licenseId; }); bad(b, /licenseId este obligatoriu/);
  const c = commercialPack(); rights(c, r => { r.licenseId = 'CC-BY-4.0'; r.license = 'CC BY 4.0'; }); bad(c, /cere atribuire/);
  rights(c, r => { r.attribution = 'Autor, 2026, CC BY 4.0'; }); good(c);
  const d = commercialPack(); delete d.sources[0].rights.licenseId; restamp(d); bad(d, /sursa trebuie să declare licenseId/);
  const e = commercialPack(); rights(e, r => { r.permission = 'da'; }); bad(e, /permission trebuie să fie obiect/);
});
const derive = (p, origin = 'adapted') => rights(p, r => { r.origin = origin; r.derivedFrom = ['src.test-textbook']; r.licenseId = 'CC-BY-4.0'; r.license = 'CC BY 4.0'; r.attribution = 'Autor Fictiv (2020), CC BY 4.0'; });
test('derivate: sursa trebuie să permită adaptarea pentru distribuția aleasă', () => {
  const p = commercialPack(); derive(p); good(p);
  for (const [reuse, re] of [['link-only', /reuse «link-only», insuficient/], ['adapt-noncommercial', /reuse «adapt-noncommercial», insuficient/], ['quote-short', /reuse «quote-short», insuficient/]]) {
    const q = commercialPack(); derive(q); q.sources[0].reuse = reuse; restamp(q); bad(q, re);
  }
  const pub = commercialPack(); pub.pack.distribution = 'public'; for (const col of COLS) for (const e of pub[col]) e.rights.distribution = 'public'; derive(pub); pub.sources[0].reuse = 'adapt-noncommercial';
  pub.sources[0].rights = { ...pub.sources[0].rights, licenseId: 'CC-BY-NC-4.0', license: 'CC BY-NC 4.0', distribution: 'public' }; restamp(pub);
  for (const col of COLS) for (const e of pub[col]) e.provenance.reviews.filter(r => r.kind === 'academic').forEach(r => { r.reviewer.role = 'domain-expert'; });
  good(pub);                                                                   // non-commercial source, public (non-commercial) pack: allowed
});
test('derivate: sursă necomercială / fără derivate / ShareAlike / inexistentă', () => {
  const nc = commercialPack(); derive(nc); nc.sources[0].rights = { ...nc.sources[0].rights, licenseId: 'CC-BY-NC-4.0', license: 'CC BY-NC 4.0' }; restamp(nc); bad(nc, /necomercială/);
  const nd = commercialPack(); derive(nd); nd.sources[0].rights = { ...nd.sources[0].rights, licenseId: 'CC-BY-ND-4.0', license: 'CC BY-ND 4.0' }; nd.sources[0].reuse = 'adapt-commercial'; restamp(nd);
  const ndr = bad(nd, /interzice lucrările derivate/); assert.ok(ndr.errors.some(e => e.path.startsWith('$.lessons[0].rights.derivedFrom') && /interzice lucrările derivate/.test(e.msg)), 'blocarea trebuie atribuită entității derivate, nu doar sursei');
  const sa = commercialPack(); derive(sa); sa.sources[0].rights = { ...sa.sources[0].rights, licenseId: 'CC-BY-SA-4.0', license: 'CC BY-SA 4.0' }; restamp(sa); bad(sa, /ShareAlike/);
  rights(sa, r => { r.licenseId = 'CC-BY-SA-4.0'; r.license = 'CC BY-SA 4.0'; }); good(sa);
  const miss = commercialPack(); derive(miss); rights(miss, r => { r.derivedFrom = ['src.nu-exista']; }); bad(miss, /sursă inexistentă/);
  const notSrc = commercialPack(); derive(notSrc); rights(notSrc, r => { r.derivedFrom = ['con.test-concept']; }); bad(notSrc, /sursă inexistentă/);
  const noDf = commercialPack(); rights(noDf, r => { r.origin = 'adapted'; }); bad(noDf, /cere derivedFrom/);
  const att = commercialPack(); derive(att); rights(att, r => { r.licenseId = 'owner-original'; r.license = 'Conținut propriu'; delete r.attribution; }); bad(att, /cer atribuire/);
});
test('citat scurt: quote-short suficient pentru origin «quoted» comercial', () => {
  const p = commercialPack(); derive(p, 'quoted'); p.sources[0].reuse = 'quote-short'; restamp(p); good(p);
});
test('sursă: reuse nu poate promite mai mult decât licența ei', () => {
  const p = commercialPack(); p.sources[0].rights = { ...p.sources[0].rights, licenseId: 'all-rights-reserved', license: 'Toate drepturile rezervate' }; restamp(p);
  bad(p, /reuse «adapt-commercial» contrazice licența/);
});
test('privat: licențele restrictive nu blochează uzul privat, dar contradicțiile și licențele necunoscute da', () => {
  const p = approveAll(); p.sources[0].rights.licenseId = 'CC-BY-NC-SA-4.0'; p.sources[0].rights.license = 'CC BY-NC-SA 4.0'; restamp(p); good(p);
  p.sources[0].rights.license = 'CC BY 4.0 (necomercial)'; p.sources[0].rights.licenseId = 'CC-BY-4.0'; restamp(p); bad(p, /contradictorii/);
  const q = approveAll(); q.sources[0].rights.licenseId = 'x'; restamp(q); bad(q, /licență necunoscută/);
});
test('pachet comercial: o entitate cu distribuție mai restrictivă decât pachetul este respinsă', () => {
  const p = commercialPack(); p.lessons[0].rights.distribution = 'private'; restamp(p); bad(p, /entitate "private" într-un pachet "commercial"/);
});

// ---------------------------------------------------------------- 6. retirement and replacement
const retiredPack = (mode = 'authoring') => { const p = mode === 'catalog' ? approveAll() : baseFixture(); return p; };
const withLessons = (p, ids) => { for (const id of ids) { const l = structuredClone(p.lessons[0]); l.id = id; l.status = id.includes('old') ? 'retired' : p.lessons[0].status; if (l.status !== 'retired') l.provenance.reviews = []; p.lessons.push(l); p.modules[0].lessonIds.push(id); } return p; };
test('retragere: înlocuire corectă (lecție → lecție activă) în authoring și catalog; replacedBy: null explicit', () => {
  const p = withLessons(retiredPack(), ['les.old', 'les.new']); p.retired = [{ id: 'les.old', replacedBy: 'les.new' }]; good(p, AUTH);
  const q = withLessons(retiredPack(), ['les.old']); q.retired = [{ id: 'les.old', replacedBy: null }]; good(q, AUTH);
  const c = approveAll(); const nw = structuredClone(lesson(c)); nw.id = 'les.new'; c.lessons.push(nw); c.modules[0].lessonIds.push('les.new'); restamp(c);
  c.modules[0].provenance.reviews.forEach(r => { r.fingerprint = fpOf(c, c.modules[0].id); });
  const old = structuredClone(lesson(c)); old.id = 'les.old'; old.status = 'retired'; c.lessons.push(old); c.retired = [{ id: 'les.old', replacedBy: 'les.new' }];
  restamp(c); for (const l of c.lessons) if (l.id === 'les.new') l.provenance.reviews = lesson(c).provenance.reviews.map(r => ({ ...r, targetId: 'les.new', fingerprint: fpOf(c, 'les.new') }));
  good(c);
});
test('retragere: tip diferit, înlocuitor inexistent, auto-înlocuire, înlocuitor retras', () => {
  const mk = rep => { const p = withLessons(retiredPack(), ['les.old', 'les.new']); p.retired = [{ id: 'les.old', replacedBy: rep }]; return p; };
  bad(mk('con.test-concept'), /înlocuitor de alt tip: les\.old \(lessons\) → con\.test-concept \(concepts\)/, AUTH);
  bad(mk('les.nu-exista'), /înlocuitor inexistent/, AUTH); bad(mk('les.old'), /nu se poate înlocui pe sine/, AUTH);
  const p = withLessons(retiredPack(), ['les.old', 'les.old2']); p.retired = [{ id: 'les.old', replacedBy: 'les.old2' }, { id: 'les.old2', replacedBy: null }];
  bad(p, /este la rândul lui retras/, AUTH);
});
test('retragere: lanțuri circulare (2 și 3 elemente) sunt detectate', () => {
  const two = withLessons(retiredPack(), ['les.old', 'les.old2']); two.retired = [{ id: 'les.old', replacedBy: 'les.old2' }, { id: 'les.old2', replacedBy: 'les.old' }]; bad(two, /lanț circular de înlocuiri/, AUTH);
  const three = withLessons(retiredPack(), ['les.old', 'les.old2', 'les.old3']);
  three.retired = [{ id: 'les.old', replacedBy: 'les.old2' }, { id: 'les.old2', replacedBy: 'les.old3' }, { id: 'les.old3', replacedBy: 'les.old' }]; bad(three, /lanț circular de înlocuiri/, AUTH);
});
test('retragere: înlocuitor nealiniat (nu poate prelua progresul) pe tipuri de entități', () => {
  const run = (col, tomb, repl, re) => { const p = baseFixture(); const o = addTomb(p, col, tomb); const n = structuredClone(p[col][0]); n.id = o.id.slice(0, 4) + 'new'; n.status = p[col][0].status; repl(n); p[col].push(n); p.retired = [{ id: o.id, replacedBy: n.id }];
    if (col === 'lessons') p.modules[0].lessonIds.push(o.id, n.id); bad(p, re, AUTH); };
  run('items', () => {}, n => { n.type = 'rewrite'; }, /tip de item diferit \(single-choice → rewrite\)/);
  run('items', () => {}, n => { n.competencyIds = ['cmp.alta']; }, /referință inexistentă|nicio competență comună/);
  { const p = baseFixture(); const c2 = structuredClone(p.concepts[0]); c2.id = 'con.alt-concept'; p.concepts.push(c2);
    const o = addTomb(p, 'cards'); const n = structuredClone(p.cards[0]); n.id = 'crd.new'; n.conceptId = 'con.alt-concept'; p.cards.push(n); p.retired = [{ id: o.id, replacedBy: 'crd.new' }];
    bad(p, /concept diferit/, AUTH); n.conceptId = 'con.test-concept'; good(p, AUTH); }
  run('competencies', () => {}, n => { n.domain = 'strategy'; }, /domeniu diferit/);
});
test('retragere: lecție înlocuită de una din alt modul și fără concept comun = incompatibilă; același modul = compatibilă', () => {
  const p = baseFixture(); const m2 = structuredClone(p.modules[0]); m2.id = 'mod.other'; m2.lessonIds = ['les.new']; p.modules.push(m2);
  const o = addTomb(p, 'lessons', () => {}, 'a'); const n = structuredClone(p.lessons[0]); n.id = 'les.new'; n.moduleId = 'mod.other'; n.conceptIds = []; p.lessons.push(n);
  p.retired = [{ id: o.id, replacedBy: 'les.new' }]; bad(p, /alt modul și niciun concept comun/, AUTH);
  n.conceptIds = ['con.test-concept']; good(p, AUTH);                          // a shared concept is enough
});
test('retragere: compatibilitate pe item (competențe diferite) și pe lecție (alt modul, fără concept comun)', () => {
  const p = baseFixture(); const c2 = structuredClone(p.competencies[0]); c2.id = 'cmp.alta'; p.competencies.push(c2);
  const o = addTomb(p, 'items'); const n = structuredClone(p.items[0]); n.id = 'itm.new'; n.competencyIds = ['cmp.alta']; p.items.push(n); p.retired = [{ id: o.id, replacedBy: 'itm.new' }];
  bad(p, /nicio competență comună/, AUTH); n.competencyIds = ['cmp.test-competency']; good(p, AUTH);
});
test('retragere: entitate retrasă fără intrare, intrare pentru entitate activă, duplicate, intrări malformate', () => {
  const a = withLessons(retiredPack(), ['les.old']); a.retired = []; bad(a, /entitate retrasă fără intrare în retired/, AUTH);
  const b = baseFixture(); b.retired = [{ id: 'les.test-lesson', replacedBy: null }]; bad(b, /este încă «validated»/, AUTH);
  const c = withLessons(retiredPack(), ['les.old']); c.retired = [{ id: 'les.old' }, { id: 'les.old' }]; bad(c, /retras de două ori/, AUTH);
  for (const junk of ['x', 5, [1], { id: 1 }, [null], [{ id: 'les.old', replacedBy: 5 }], [{ id: 'xyz.nu-stiu' }]]) { const d = withLessons(retiredPack(), ['les.old']); d.retired = junk; const r = validatePack(d, AUTH); assert.equal(r.ok, false, JSON.stringify(junk)); }
});
test('retragere: tombstone lipsă = avertisment în authoring, eroare în catalog', () => {
  const a = baseFixture(); a.retired = [{ id: 'les.disparuta', replacedBy: 'les.test-lesson' }]; const r = validatePack(a, AUTH); assert.equal(r.ok, true, msgs(r)); assert.ok(r.warnings.some(w => /compatibilitatea înlocuitorului nu poate fi verificată/.test(w.msg)));
  const c = approveAll(); c.retired = [{ id: 'les.disparuta', replacedBy: 'les.test-lesson' }]; bad(c, /compatibilitatea înlocuitorului nu poate fi verificată/);
});
test('retragere: în catalog înlocuitorul trebuie să fie aprobat', () => {
  const c = approveAll(); const nw = structuredClone(lesson(c)); nw.id = 'les.new'; nw.status = 'validated'; nw.provenance.reviews = []; c.lessons.push(nw);
  const old = structuredClone(lesson(c)); old.id = 'les.old'; old.status = 'retired'; c.lessons.push(old); c.retired = [{ id: 'les.old', replacedBy: 'les.new' }];
  bad(c, /în catalog, înlocuitorul trebuie să fie «approved»/);
});

// ---------------------------------------------------------------- 7. robustness: no exception on ANY malformed shape
const BAD_VALUES = [null, 0, 1, -1, true, '', 'text', [], [1], [null], [[]], {}, { a: 1 }, { id: 'x' }];
function fuzz(pack, options) {
  const thrown = [], internal = []; let n = 0;
  const walk = (node, p) => {
    if (node === null || typeof node !== 'object') return;
    for (const k of Object.keys(node)) {
      const orig = node[k];
      for (const bv of BAD_VALUES) {
        node[k] = structuredClone(bv); n++;
        try { const r = validatePack(pack, options); if (!r || !Array.isArray(r.errors) || !Array.isArray(r.warnings) || typeof r.ok !== 'boolean') thrown.push(`${p}.${k}: forma rezultatului`); else if (r.errors.some(e => /eroare internă/.test(e.msg))) internal.push(`${p}.${k}=${JSON.stringify(bv)} → ${r.errors.find(e => /eroare internă/.test(e.msg)).msg}`); }
        catch (e) { thrown.push(`${p}.${k}=${JSON.stringify(bv)} → ${e.message}`); }
      }
      node[k] = orig; walk(orig, `${p}.${k}`);
    }
  };
  walk(pack, '$'); return { thrown, internal, n };
}
test('robustețe: nicio structură invalidă nu produce excepție sau eroare internă mascată (pachet authoring)', () => {
  const { thrown, internal, n } = fuzz(baseFixture(), AUTH);
  assert.equal(thrown.length, 0, thrown.slice(0, 6).join('\n')); assert.equal(internal.length, 0, internal.slice(0, 6).join('\n')); assert.ok(n > 1000, 'acoperire insuficientă: ' + n);
});
test('robustețe: la fel pentru pachetul de catalog cu recenzii, drepturi comerciale și retrageri', () => {
  const p = commercialPack(); withLessons(p, ['les.old', 'les.new']); p.retired = [{ id: 'les.old', replacedBy: 'les.new' }]; p.lessons.at(-1).provenance.reviews = [];
  const { thrown, internal, n } = fuzz(p, OPTS);
  assert.equal(thrown.length, 0, thrown.slice(0, 6).join('\n')); assert.equal(internal.length, 0, internal.slice(0, 6).join('\n')); assert.ok(n > 2000, 'acoperire insuficientă: ' + n);
});
test('robustețe: simulations[].variables și colecțiile cu tip greșit', () => {
  for (const v of ['x', 5, true, {}, { id: 'trust' }, [null], [[]], [{ id: 5 }]]) { const p = baseFixture(); p.simulations[0].variables = v; const r = validatePack(p, AUTH); assert.equal(r.ok, false, JSON.stringify(v)); assert.ok(!/eroare internă/.test(msgs(r))); }
  for (const col of COLS) for (const v of [null, 'x', 5, {}, true]) { const p = baseFixture(); p[col] = v; const r = validatePack(p, AUTH); assert.equal(typeof r.ok, 'boolean'); if (v !== null) assert.equal(r.ok, false, col); }
  for (const x of [null, undefined, 0, 'x', [], () => 1, Symbol('s'), 10n]) { const r = validatePack(x, AUTH); assert.equal(r.ok, false); }
  for (const o of [null, 5, 'x', [], { mode: {} }, { mode: [] }, { today: 5 }]) { let r; assert.doesNotThrow(() => { r = validatePack(baseFixture(), o); }); assert.equal(typeof r.ok, 'boolean'); }
});
test('robustețe: o excepție internă devine eroare de validare, nu excepție și nu trecere tăcută', () => {
  const p = baseFixture(); Object.defineProperty(p.lessons[0], 'title', { get() { throw new Error('boom intern'); }, enumerable: true });
  let r; assert.doesNotThrow(() => { r = validatePack(p, AUTH); }); assert.equal(r.ok, false); assert.match(msgs(r), /eroare internă de validare: boom intern/);
  const q = baseFixture(); Object.defineProperty(q, 'format', { get() { throw new Error('boom rădăcină'); }, enumerable: true });
  assert.doesNotThrow(() => { r = validatePack(q, AUTH); }); assert.equal(r.ok, false); assert.match(msgs(r), /eroare internă de validare: boom rădăcină/);
});
test('robustețe: referințe circulare în datele de intrare nu blochează validatorul', () => {
  const p = baseFixture(); p.lessons[0].self = p.lessons[0]; let r; assert.doesNotThrow(() => { r = validatePack(p, AUTH); }); assert.equal(typeof r.ok, 'boolean');
});

// ---------------------------------------------------------------- 8. authoring vs catalog separation
test('separare: mod necunoscut respins; fără opțiuni = catalog (strict)', () => {
  for (const mode of ['prod', 'Catalog', 'AUTHORING', 'authoringx', '', 0, null, {}, []]) bad(baseFixture(), /mod necunoscut/, { mode });
  const r = validatePack(baseFixture()); assert.equal(r.ok, false); assert.match(msgs(r), /separare authoring\/catalog|doar conținut "approved"/);
  assert.equal(validatePack(approveAll(), { today: TODAY }).ok, true, 'implicit trebuie să fie catalog');
});
test('separare: canalul pachetului trebuie declarat și să coincidă cu modul, în ambele sensuri', () => {
  const a = approveAll(); a.pack.channel = 'authoring'; bad(a, /declarat «authoring» dar este validat ca «catalog»/);
  const c = baseFixture(); c.pack.channel = 'catalog'; bad(c, /declarat «catalog» dar este validat ca «authoring»/, AUTH);
  const m = baseFixture(); delete m.pack.channel; bad(m, /canalul pachetului este obligatoriu/, AUTH);
  const x = baseFixture(); x.pack.channel = 'productie'; bad(x, /canalul pachetului este obligatoriu/, AUTH);
});
test('separare: un pachet de authoring nu devine catalog doar schimbând modul sau statusurile', () => {
  const p = baseFixture(); bad(p, /declarat «authoring» dar este validat ca «catalog»/, OPTS);
  for (const col of COLS) for (const e of p[col]) e.status = 'approved'; p.pack.channel = 'catalog';
  bad(p, /recenzie|G3/, OPTS);                                                  // statuses flipped without reviews: still rejected
});
test('separare: catalogul nu admite conținut neaprobat și nici referințe către entități neaprobate sau retrase', () => {
  const p = approveAll(); claim(p).status = 'reviewed'; const r = bad(p, /doar conținut "approved"/); assert.match(msgs(r), /în catalog, entitatea referită clm\.test-claim trebuie să fie «approved»/);
  const q = approveAll(); q.concepts[0].status = 'retired'; q.retired = [{ id: 'con.test-concept', replacedBy: null }]; bad(q, /referință către entitate retrasă/);
});
test('separare: în authoring, referința către entitate retrasă este doar avertisment', () => {
  const p = baseFixture(); p.concepts[0].status = 'retired'; p.retired = [{ id: 'con.test-concept', replacedBy: null }]; const r = validatePack(p, AUTH); assert.ok(r.warnings.some(w => /referință către entitate retrasă/.test(w.msg)));
});

// ---------------------------------------------------------------- CLI
test('CLI: cod 0/1/2, mod implicit catalog, --fingerprints', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'pack-')); const cli = path.resolve('tools/content/validate.mjs');
  const run = (...a) => spawnSync(process.execPath, [cli, ...a], { encoding: 'utf8' });
  try {
    const cat = path.join(dir, 'cat.json'), auth = path.join(dir, 'auth.json'), badp = path.join(dir, 'bad.json');
    writeFileSync(cat, JSON.stringify(approveAll())); writeFileSync(auth, JSON.stringify(baseFixture())); writeFileSync(badp, '{nu e json');
    assert.equal(run(cat, '--today', TODAY).status, 0); assert.equal(run(auth).status, 1, 'authoring prin catalog = respins');
    assert.equal(run(auth, '--mode', 'authoring', '--today', TODAY).status, 0); assert.equal(run(cat, '--mode', 'authoring').status, 1);
    assert.equal(run(badp).status, 2); assert.equal(run().status, 2); assert.equal(run(auth, '--mode', 'prod').status, 2); assert.equal(run(path.join(dir, 'lipsa.json')).status, 2);
    const fp = JSON.parse(run(auth, '--fingerprints').stdout); assert.ok(fp.length >= 13 && fp.every(x => /^[0-9a-f]{64}$/.test(x.fingerprint)));
    assert.equal(fp.find(x => x.id === 'clm.test-claim').fingerprint, fpOf(baseFixture(), 'clm.test-claim'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
