#!/usr/bin/env node
// Builds the library from the compact authoring files in content/library/src/:
//   content/library/sources-master.json  — the full bibliographic registry (books, papers, Drive inventory) with verification state
//   content/library/manifest.json        — counts, volume structure, validation results
//   content/build/<pack>.json            — importable v2 packs, channel «authoring», distribution «private» (working copy, not committed)
//   content/library/packs/<pack>.json    — the same packs, published with the app (owner's decision of 2026-12-02) so the app can
//                                          install the whole library in one step; index.json lists id, version and content hash.
//                                          A content change without a version bump stops the build (the importer would refuse it).
// Every pack is validated with the same validator the app uses (tools/content/contract.mjs). Any error stops the build.
// AI evidence-audit records (reviewer «model», never independent) are attached to claims with the exact fingerprint; an
// independent human approval is still required before anything can enter the active catalog (done by the owner in the app).
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePack, fingerprintEntity, COLLECTIONS } from './contract.mjs';
import { BOOKS } from '../../content/library/src/books.mjs';
import { PAPERS } from '../../content/library/src/papers.mjs';
import { DRIVE, DRIVE_REJECTED, DRIVE_RECORD_COUNT } from '../../content/library/src/drive.mjs';
import { VOLUMES } from '../../content/library/src/volumes.mjs';
import { ABS, PUB } from '../../content/library/src/dsl.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const BUILD_DATE = '2026-12-02';
export const AI_REVIEWER = Object.freeze({ name: 'Claude (model AI)', kind: 'ai', role: 'model' });
const RIGHTS = Object.freeze({ origin: 'original', license: 'Conținut original scris pentru LearningApp (cu asistență AI); citează sursele, nu le reproduce', licenseId: 'owner-original', distribution: 'private' });
const PROV = () => ({ createdBy: 'ai', authors: [AI_REVIEWER.name] });
const KIND = { 'meta-analysis': 'meta-analysis', primary: 'primary-study', replication: 'primary-study', review: 'other', theory: 'other', book: 'book' };
const REF = new Map([...BOOKS.map(b => [b.id, { ...b, _type: 'book' }]), ...PAPERS.map(p => [p.id, { ...p, _type: 'paper' }])]);

function sourceEntity(id, vol) {
  const r = REF.get(id);
  if (!r) throw new Error(`${vol.pack.id}: sursa ${id} nu există în registru (books.mjs / papers.mjs)`);
  const consulted = vol.consulted?.[id];
  if (!Array.isArray(consulted) || !consulted.length) throw new Error(`${vol.pack.id}: sursa ${id} este folosită, dar nu are secțiuni consultate declarate`);
  const note = vol.notes?.[id] ?? {};
  const isBook = r._type === 'book';
  const onlyAbstract = !isBook && consulted.every(c => c === ABS);
  const access = vol.access?.[id] ?? (isBook ? (r.access === 'full-text-available' ? 'open' : 'paywalled') : onlyAbstract ? 'abstract-only' : 'open');
  const lic = r.license === 'CC-BY' ? { licenseId: 'CC-BY-4.0', license: 'CC BY 4.0 (lucrarea citată)' } : { licenseId: r.access === 'full-text-available' ? 'public-domain' : 'all-rights-reserved', license: r.access === 'full-text-available' ? 'Lucrare a guvernului SUA, domeniu public (lucrarea citată)' : 'Toate drepturile rezervate (lucrarea citată)' };
  const e = {
    id, rev: 1, status: 'validated',
    rights: { origin: lic.licenseId === 'public-domain' ? 'public-domain' : 'original', ...lic, distribution: 'private' },
    provenance: PROV(),
    kind: isBook ? 'book' : KIND[r.kind] ?? 'other',
    authors: r.authors, title: r.title, year: r.year,
    ...(isBook ? { edition: [r.publisher, r.edition, r.isbn ? 'ISBN ' + r.isbn : null].filter(Boolean).join(' · ') } : { edition: r.venue }),
    doi: r.doi ?? null, url: r.doi ? 'https://doi.org/' + r.doi : r.url,
    access, consulted, reuse: 'link-only', verifiedAt: BUILD_DATE,
    ...(note.method ? { method: note.method } : {}),
    limitations: [note.lim, isBook && r.access === 'metadata' ? 'Cartea NU a fost citită integral: am consultat doar pagina editurii/catalogului. Ideile cărții sunt prezentate prin cercetarea autorilor și prin literatura de specialitate.' : null, !isBook && onlyAbstract ? 'Consultat doar rezumatul; cifrele și condițiile din textul integral nu au fost verificate.' : null, r.kind === 'review' ? 'Articol de sinteză narativă (nu meta-analiză).' : null, r.yearNote ? 'An: ' + r.yearNote + '.' : null].filter(Boolean).join(' ') || undefined,
  };
  if (e.limitations === undefined) delete e.limitations;
  return e;
}

const SUPPORT = s => ({ sourceId: s[0], locator: s[1] ?? ABS, relation: s[2] ?? 'supports' });

export function buildPack(vol) {
  const P = { format: 'learningapp.pack', schemaVersion: 2, pack: { id: vol.pack.id, version: vol.pack.version, title: vol.pack.title, language: 'ro', distribution: 'private', channel: 'authoring' } };
  for (const c of COLLECTIONS) P[c] = [];
  P.retired = [];
  const stamp = e => ({ rev: 1, status: 'validated', rights: { ...RIGHTS }, provenance: PROV(), ...e });
  const claims = (vol.claims ?? []).map(c => stamp({ id: c.id, status: 'reviewed', text: c.text, evidenceType: c.ev, inference: c.inf, confidence: c.conf, support: c.sup.map(SUPPORT), ...(c.lim ? { limitations: c.lim } : {}) }));
  const used = new Set([...claims.flatMap(c => c.support.map(s => s.sourceId)), ...(vol.lessons ?? []).map(l => l.guideFor).filter(Boolean), ...(vol.extraSources ?? [])]);
  P.sources = [...used].sort().map(id => sourceEntity(id, vol));
  P.claims = claims;
  for (const col of ['concepts', 'competencies', 'modules', 'lessons', 'items', 'cards', 'simulations', 'missions', 'rubrics', 'terms']) P[col] = (vol[col] ?? []).map(stamp);
  P.tracks = (vol.tracks ?? []).map(t => stamp({ id: t.id, title: t.title, moduleIds: t.moduleIds }));
  // AI evidence audit, bound to the exact claim revision and fingerprint (content + evidence).
  const index = new Map(); for (const col of COLLECTIONS) for (const e of P[col]) index.set(e.id, { col, e });
  const src = new Map((vol.claims ?? []).map(c => [c.id, c]));
  for (const c of P.claims) {
    const a = src.get(c.id);
    c.provenance.reviews = [{ kind: 'evidence-audit', targetId: c.id, targetRev: c.rev, fingerprint: fingerprintEntity(c, 'claims', index), reviewer: { ...AI_REVIEWER }, at: BUILD_DATE, outcome: 'approved', independent: false, justification: a.why, verdict: a.verdict }];
  }
  return P;
}

export function buildAll({ write = true } = {}) {
  const packs = VOLUMES.map(buildPack);
  const results = packs.map(p => ({ pack: p, res: validatePack(p, { mode: 'authoring', today: BUILD_DATE }) }));
  const usage = new Map();
  for (const { pack } of results) {
    for (const c of pack.claims) for (const s of c.support) { const u = usage.get(s.sourceId) ?? { packs: new Set(), claims: [], lessons: new Set() }; u.packs.add(pack.pack.id); u.claims.push(c.id); usage.set(s.sourceId, u); }
    for (const l of pack.lessons) {
      const ids = new Set(l.segments.flatMap(s => s.claimIds ?? []));
      for (const c of pack.claims) if (ids.has(c.id)) for (const s of c.support) usage.get(s.sourceId)?.lessons.add(l.id);
      if (l.guideFor) { const u = usage.get(l.guideFor) ?? { packs: new Set([pack.pack.id]), claims: [], lessons: new Set() }; u.lessons.add(l.id); usage.set(l.guideFor, u); }
    }
  }
  const inPack = new Map(results.flatMap(({ pack }) => pack.sources.map(s => [s.id, s])));
  const reg = [
    ...BOOKS.map(b => ({ id: b.id, type: 'carte', volume: b.vol, title: b.title, authors: b.authors, year: b.year, publisher: b.publisher, edition: b.edition, isbn: b.isbn, doi: b.doi ?? null, url: b.url, verification: { method: 'căutare în cataloage de bibliotecă / pagina editurii', checkedAt: b.checkedAt, at: BUILD_DATE }, bookAccess: b.access, note: b.note ?? null })),
    ...PAPERS.map(p => ({ id: p.id, type: p.kind === 'book' ? 'carte academică' : 'lucrare academică', paperKind: p.kind, volume: p.vol, title: p.title, authors: p.authors, year: p.year, venue: p.venue, doi: p.doi, url: 'https://doi.org/' + p.doi, openAccess: !!p.oa, verification: { method: 'OpenAlex resolve_references (titlu, autori, an, DOI)', openalex: p.openalex, at: BUILD_DATE }, note: p.yearNote ?? null })),
    ...DRIVE.map(d => ({ id: d.id, type: { textbook: 'manual universitar', talk: 'prelegere video', 'historical-philosophical': 'text clasic' }[d.kind], volume: d.vol, title: d.title, authors: d.authors, url: d.url, edition: d.edition, origin: 'Google Drive KnowledgeBase-v2 (' + d.notebooks.join(', ') + ')', driveRecords: d.driveRecords, driveAccess: d.driveAccess, licenseNote: d.license, verification: { method: 'inventar din Drive; neconsultat direct în sesiunea 2026-12-02', at: BUILD_DATE } })),
  ].map(r => { const s = inPack.get(r.id), u = usage.get(r.id); return { ...r, status: s ? 'în pachet: consultat și folosit' : r.id.startsWith('drive.') ? 'inventariat din Drive, neconsultat' : 'verificat bibliografic, nefolosit încă', consulted: s?.consulted ?? [], access: s?.access ?? null, usedBy: u ? { packs: [...u.packs], claims: [...new Set(u.claims)], lessons: [...u.lessons] } : null }; });
  const manifest = {
    generatedAt: BUILD_DATE, builder: 'tools/content/build-library.mjs',
    registry: { total: reg.length, books: BOOKS.length, papers: PAPERS.length, drive: DRIVE.length, driveRecords: DRIVE_RECORD_COUNT, driveRejected: DRIVE_REJECTED, inPacks: inPack.size, byVolume: Object.fromEntries([1, 2, 3, 4, 5].map(v => [v, reg.filter(r => r.volume === v).length])) },
    packs: results.map(({ pack, res }) => ({ id: pack.pack.id, title: pack.pack.title, version: pack.pack.version, file: `content/build/${pack.pack.id}.json`, counts: Object.fromEntries(COLLECTIONS.map(c => [c, pack[c].length])), modules: pack.modules.map(m => ({ id: m.id, title: m.title, lessons: m.lessonIds.length })), validation: { mode: 'authoring', ok: res.ok, errors: res.errors.length, warnings: res.warnings.length } })),
  };
  // Published copies: same content, compact JSON. The hash covers the pack content (not formatting).
  const PUB = join(ROOT, 'content', 'library', 'packs');
  const prevIndex = existsSync(join(PUB, 'index.json')) ? JSON.parse(readFileSync(join(PUB, 'index.json'), 'utf8')) : { packs: [] };
  const published = results.map(({ pack }) => {
    const body = JSON.stringify(pack), hash = createHash('sha256').update(body).digest('hex').slice(0, 32);
    const prev = prevIndex.packs.find(x => x.id === pack.pack.id);
    const versionProblem = prev && prev.version === pack.pack.version && prev.hash !== hash ? `${pack.pack.id}: conținutul s-a schimbat, dar versiunea a rămas ${pack.pack.version}. Crește versiunea (semver) în content/library/src/<volum>/index.mjs; altfel aplicația nu poate actualiza pachetul.` : null;
    return { pack, body, entry: { id: pack.pack.id, title: pack.pack.title, version: pack.pack.version, hash, file: `${pack.pack.id}.json`, bytes: Buffer.byteLength(body), lessons: pack.lessons.length, items: pack.items.length, sources: pack.sources.length }, versionProblem };
  });
  manifest.published = { dir: 'content/library/packs', packs: published.map(p => p.entry) };
  manifest.versionProblems = published.map(p => p.versionProblem).filter(Boolean);
  if (write) {
    if (!manifest.versionProblems.length) {
      mkdirSync(PUB, { recursive: true });
      for (const p of published) writeFileSync(join(PUB, p.entry.file), p.body + '\n');
      writeFileSync(join(PUB, 'index.json'), JSON.stringify({ format: 'learningapp.bundled-library', generatedAt: BUILD_DATE, note: 'Pachete scrise cu ajutorul unui model AI, cu surse verificate, fără recenzie academică independentă. Se instalează în aplicație cu aprobarea utilizatorului pentru uz personal.', packs: published.map(p => p.entry) }, null, 1) + '\n');
    }
    mkdirSync(join(ROOT, 'content', 'build'), { recursive: true });
    for (const { pack } of results) writeFileSync(join(ROOT, 'content', 'build', pack.pack.id + '.json'), JSON.stringify(pack, null, 1) + '\n');
    writeFileSync(join(ROOT, 'content', 'library', 'sources-master.json'), JSON.stringify({ format: 'learningapp.sources-registry', generatedAt: BUILD_DATE, note: 'Registru bibliografic. «consulted» = ce s-a citit efectiv; o carte «metadata» NU a fost citită integral. Nu conține text din lucrări.', sources: reg }, null, 1) + '\n');
    writeFileSync(join(ROOT, 'content', 'library', 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  }
  return { results, manifest, registry: reg };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { results, manifest } = buildAll({ write: !process.argv.includes('--check') });
  let bad = 0;
  for (const { pack, res } of results) {
    console.log(`${pack.pack.id}: ${res.ok ? 'VALID (authoring)' : 'INVALID'} · ${res.errors.length} erori · ${res.warnings.length} avertismente · ` + COLLECTIONS.filter(c => pack[c].length).map(c => `${c} ${pack[c].length}`).join(', '));
    for (const e of res.errors.slice(0, 40)) console.log('  ERR ', e.path, '—', e.msg);
    if (process.argv.includes('--warnings')) for (const w of res.warnings) console.log('  WARN', w.path, '—', w.msg);
    if (!res.ok) bad++;
  }
  for (const m of manifest.versionProblems) { console.log('  ERR ', m); bad++; }
  console.log(`Registru: ${manifest.registry.total} surse (${manifest.registry.books} cărți, ${manifest.registry.papers} lucrări, ${manifest.registry.drive} din Drive); în pachete: ${manifest.registry.inPacks}`);
  process.exit(bad ? 1 : 0);
}
