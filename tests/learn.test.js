import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAll } from '../tools/content/build-library.mjs';
import { approveForPersonalUse, CONFIRM_PHRASE } from '../owner-review.js';
import { projectPacks } from '../catalog-view.js';
import { blankState } from '../core.js';
import { norm, lessonOfItems, latestAttempts, mistakeItems, competencyItems, transferItems, chapterItems, mixedItems, dailyDrill, writingHistory, articulationItems, searchLibrary, volumes, books, ideaCard, ideaCardId } from '../learn.js';

const TODAY = '2026-12-02', NOW = Date.parse(TODAY + 'T09:00:00Z');
const approved = buildAll({ write: false }).results.map(r => approveForPersonalUse(r.pack, { ownerName: 'Proprietar Test', phrase: CONFIRM_PHRASE, today: TODAY }));
const { index } = projectPacks(approved);
const attempt = (itemId, result, at, extra = {}) => { const it = index.items.get(itemId); return { id: 'a-' + itemId + '-' + at, itemId, itemRev: it.rev, lessonId: null, lessonRev: null, packId: it.packId, type: it.type, at: new Date(at).toISOString(), result, score: result === 'correct' ? 1 : result === 'incorrect' ? 0 : 0.5, response: {}, ...extra }; };
const S = attempts => ({ ...blankState(), attempts });

test('proiecția include volumele, sursele, conceptele, vocabularul (toate cele 6 volume + Elocvența)', () => {
  const v = volumes(index);
  assert.equal(v.length, 7, 'șase volume + traseul Elocvență');
  assert.ok(v.every(x => x.modules.length >= 5 && x.modules.every(m => m.lessons.length >= 1)));
  assert.ok(index.sources.size >= 100, 'cel puțin 100 de surse consultate');
  assert.ok(index.terms.size >= 15 && index.concepts.size >= 40);
});

test('cărțile: 39, fiecare cu ghid, și niciuna nu e declarată citită integral fără text integral consultat', () => {
  const b = books(index);
  assert.equal(b.length, 39);
  assert.ok(b.every(x => x.guide), 'fiecare carte are ghidul ei');
  assert.ok(b.every(x => !x.readInFull), 'nicio carte nu a fost citită integral în această sesiune');
});

test('greșelile: doar ultima încercare la revizia curentă contează; o corectare scoate itemul din listă', () => {
  const id = 'itm.v1-rp-best';
  assert.deepEqual(mistakeItems(S([attempt(id, 'incorrect', NOW - 1000)]), index).map(i => i.id), [id]);
  assert.deepEqual(mistakeItems(S([attempt(id, 'incorrect', NOW - 2000), attempt(id, 'correct', NOW - 1000)]), index), []);
  const stale = attempt(id, 'incorrect', NOW); stale.itemRev = 99;
  assert.deepEqual(mistakeItems(S([stale]), index), [], 'revizie veche ignorată');
});

test('competență, transfer, capitol: fără itemi de diagnostic, neîncercatele primele, ordine stabilă în aceeași zi', () => {
  const c = competencyItems(S([]), index, 'cmp.v1-choose-strategies', { now: NOW });
  assert.ok(c.length > 0 && c.every(i => i.competencyIds.includes('cmp.v1-choose-strategies') && i.purpose !== 'diagnostic'));
  assert.deepEqual(c.map(i => i.id), competencyItems(S([]), index, 'cmp.v1-choose-strategies', { now: NOW + 3600e3 }).map(i => i.id));
  const t = transferItems(S([]), index, { now: NOW }); assert.ok(t.length && t.every(i => i.purpose === 'transfer'));
  const done = t[0].id, t2 = transferItems(S([attempt(done, 'correct', NOW - 1)]), index, { now: NOW, limit: 200 });
  assert.notEqual(t2[0].id, done, 'itemul rezolvat corect coboară în listă');
  const ch = chapterItems(S([]), index, 'mod.v1-c2-mecanisme', { now: NOW });
  const allowed = new Set(index.modules.get('mod.v1-c2-mecanisme').lessonIds.flatMap(l => index.lessons.get(l).itemIds));
  assert.ok(ch.length && ch.every(i => allowed.has(i.id) && i.purpose !== 'diagnostic'));
  assert.deepEqual(chapterItems(S([]), index, 'mod.nu-exista'), []);
});

test('recapitularea mixtă folosește doar itemi încercați și alternează capitolele', () => {
  const ids = ['itm.v1-rp-best', 'itm.v1-rp-recall', 'itm.v2-h-anchor', 'itm.v2-h-name'];
  const m = mixedItems(S(ids.map((id, i) => attempt(id, 'correct', NOW - i * 1000))), index);
  assert.equal(m.length, 4);
  const lo = lessonOfItems(index), mods = m.map(i => lo.get(i.id).moduleId);
  for (let i = 1; i < mods.length; i++) assert.notEqual(mods[i], mods[i - 1], 'capitolele alternează');
  assert.deepEqual(mixedItems(S([]), index), []);
});

test('Articulation: exercițiul zilei e un exercițiu scris de comunicare, se rotește zilnic și preferă ce nu ai încercat', () => {
  const all = articulationItems(index);
  assert.ok(all.length >= 30 && all.every(i => i.competencyIds.some(c => index.competencies.get(c).domain === 'eloquence')));
  const d1 = dailyDrill(S([]), index, NOW), d2 = dailyDrill(S([]), index, NOW + 86400e3);
  assert.ok(['rewrite', 'open-response'].includes(d1.type)); assert.notEqual(d1.id, d2.id);
  assert.notEqual(dailyDrill(S([attempt(d1.id, 'self-assessed', NOW - 1)]), index, NOW).id, d1.id);
});

test('istoricul scris păstrează prima și ultima variantă, nu doar ultima', () => {
  const id = 'itm.ar-mi-rewrite';
  const a1 = attempt(id, 'self-assessed', NOW - 86400e3, { response: { text: 'Prima variantă, ezitantă.', rubric: { rubricId: 'rub.ar-clarity', rubricRev: 1, scores: [1, 1, 1] } } });
  const a2 = attempt(id, 'self-assessed', NOW, { response: { text: 'Ideea întâi, apoi dovada.', rubric: { rubricId: 'rub.ar-clarity', rubricRev: 1, scores: [4, 4, 4] } } });
  const h = writingHistory(S([a2, a1]), index);
  assert.equal(h.length, 1); assert.equal(h[0].count, 2);
  assert.equal(h[0].first.response.text, 'Prima variantă, ezitantă.'); assert.equal(h[0].latest.response.text, 'Ideea întâi, apoi dovada.');
});

test('căutarea globală ignoră diacriticele și găsește lecții, concepte, vocabular, surse și exerciții', () => {
  assert.equal(norm('Ședință ȘI Țară'), 'sedinta si tara');
  const kinds = q => new Set(searchLibrary(index, q).map(r => r.kind));
  assert.ok(kinds('recuperare activa').has('lesson') || kinds('recuperare activa').has('concept'));
  assert.ok(kinds('prioritiza').has('term'));
  assert.ok(kinds('Kahneman').has('source'));
  assert.ok(kinds('Make It Stick').has('guide'));
  assert.ok(kinds('furnizorul').has('exercise'));
  assert.deepEqual(searchLibrary(index, 'a'), [], 'minimum două caractere');
  assert.ok(searchLibrary(index, 'e', { limit: 5 }).length <= 5);
});

test('ideea salvată ca fișă respectă limitele fișelor personale și are id determinist', () => {
  const l = { id: 'les.v1-retrieval', title: 'T'.repeat(600) }, sec = { heading: 'H', text: 'x'.repeat(7000) };
  const c = ideaCard(l, sec, 2);
  assert.equal(c.id, ideaCardId('les.v1-retrieval', 2)); assert.notEqual(c.id, ideaCardId('les.v1-retrieval', 3));
  assert.ok(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(c.id));
  assert.equal(c.front.length, 500); assert.equal(c.back.length, 5000); assert.equal(c.review, null);
});

test('latestAttempts ignoră itemii necunoscuți', () => {
  assert.equal(latestAttempts(S([{ ...attempt('itm.v1-rp-best', 'correct', NOW), itemId: 'itm.necunoscut' }]), index).size, 0);
});

// ---- F8: training by sections
import { sectionItems, seriesSummary, sectionProgress, itemPlaces } from '../learn.js';
test('secțiuni: doar capitolele alese, fără diagnostice, amestecate între capitole; filtrul „greșite” și limita', () => {
  const mods = ['mod.v1-c2-mecanisme', 'mod.v2-c2-mecanisme'], places = itemPlaces(index);
  const s = sectionItems(S([]), index, { moduleIds: mods, limit: 12, now: NOW });
  assert.equal(s.length, 12);
  assert.ok(s.every(i => mods.includes(places.get(i.id).module.id) && i.purpose !== 'diagnostic'));
  for (let i = 1; i < s.length; i++) assert.ok(places.get(s[i].id).module.id !== places.get(s[i - 1].id).module.id || i > 2 * Math.min(...mods.map(m => s.filter(x => places.get(x.id).module.id === m).length)) - 1, 'alternează cât timp există din ambele');
  assert.deepEqual(sectionItems(S([]), index, { moduleIds: mods, kind: 'greseli' }), [], 'fără greșeli, nimic');
  const wrong = s[0].id;
  assert.deepEqual(sectionItems(S([attempt(wrong, 'incorrect', NOW - 1)]), index, { moduleIds: mods, kind: 'greseli' }).map(i => i.id), [wrong]);
  assert.ok(!sectionItems(S([attempt(wrong, 'correct', NOW - 1)]), index, { moduleIds: mods, kind: 'noi', limit: 500 }).some(i => i.id === wrong));
  assert.deepEqual(sectionItems(S([]), index, { moduleIds: [] }), []);
});

test('rezultatul seriei: numără prima încercare de după start, o singură dată; sărite; pe secțiuni', () => {
  const ids = sectionItems(S([]), index, { moduleIds: ['mod.v1-c2-mecanisme'], limit: 4, now: NOW }).map(i => i.id);
  const start = new Date(NOW - 60000).toISOString();
  const r = seriesSummary(S([attempt(ids[0], 'correct', NOW - 120000), attempt(ids[0], 'incorrect', NOW - 30000), attempt(ids[0], 'correct', NOW - 20000), attempt(ids[1], 'correct', NOW - 10000)]), index, { itemIds: ids, startedAt: start, skipped: [ids[2]] });
  assert.equal(r.answered, 2); assert.equal(r.correct, 1); assert.equal(r.incorrect, 1); assert.equal(r.skipped, 1);
  assert.equal(r.accuracy, 0.5); assert.deepEqual(r.wrongIds, [ids[0]]);
  assert.equal(r.bySection.length, 1); assert.equal(r.bySection[0].answered, 2);
});

test('progresul pe secțiuni: din încercări și lecții parcurse; totalurile se potrivesc cu biblioteca', () => {
  const empty = sectionProgress(S([]), index);
  assert.equal(empty.length, 7);
  assert.ok(empty.every(v => v.tried === 0 && v.lessonsDone === 0 && v.items > 0));
  const id = 'itm.v1-rp-best', st = { ...S([attempt(id, 'correct', NOW)]), completed: [{ id: 'les.v1-retrieval', at: new Date(NOW).toISOString(), rev: 1 }] };
  const v1 = sectionProgress(st, index).find(v => v.chapters.some(c => c.id === 'mod.v1-c2-mecanisme'));
  assert.equal(v1.tried, 1); assert.equal(v1.right, 1); assert.ok(v1.lessonsDone >= 1);
});

test('G7: niciun pachet «private» nu este publicat cu aplicația; fișierul bibliotecii conține exact volumele construite', async () => {
  const fs = await import('node:fs'), path = await import('node:path');
  const pub = new URL('../content/library/packs/', import.meta.url);
  if (fs.existsSync(pub)) for (const f of fs.readdirSync(pub).filter(f => f.endsWith('.json') && f !== 'index.json')) {
    const pk = JSON.parse(fs.readFileSync(new URL(f, pub), 'utf8'));
    assert.equal(pk.pack.distribution, 'public', 'pachet nepublic în content/library/packs: ' + f);
  }
  const { execSync } = await import('node:child_process');
  const tracked = execSync('git ls-files content', { cwd: path.dirname(new URL(import.meta.url).pathname) + '/..' }).toString().split('\n').filter(Boolean);
  for (const f of tracked.filter(f => f.endsWith('.json'))) {
    const j = JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
    assert.ok(!(j.format === 'learningapp.pack' && j.pack?.distribution === 'private'), 'pachet privat versionat în git: ' + f);
    assert.notEqual(j.format, 'learningapp.library-bundle', 'fișierul bibliotecii nu se versionează: ' + f);
  }
  const built = buildAll({ write: false });
  assert.equal(built.manifest.bundle.packs.length, built.results.length);
  assert.ok(built.manifest.published.packs.every(p => p.distribution === 'public'));
});

test('Volumul VI: 18 lecții de bază cu 4–6 exerciții, transfer în fiecare, alegere unică ≤ 60%, ≥ 2 simulări și misiuni', () => {
  const v6 = buildAll({ write: false }).results.find(r => r.pack.pack.id === 'pack.vol6-operational').pack;
  const core = v6.lessons.filter(l => !l.guideFor), items = new Map(v6.items.map(i => [i.id, i]));
  assert.equal(core.length, 18);
  for (const l of core) {
    assert.ok(l.itemIds.length >= 4 && l.itemIds.length <= 6, l.id + ': ' + l.itemIds.length + ' exerciții');
    assert.ok(l.itemIds.some(id => items.get(id).purpose === 'transfer'), l.id + ' fără transfer');
  }
  const single = v6.items.filter(i => i.type === 'single-choice').length / v6.items.length;
  assert.ok(single <= 0.6, 'alegere unică ' + Math.round(single * 100) + '%');
  assert.ok(new Set(v6.items.map(i => i.type)).size === 8, 'toate cele 8 tipuri de exerciții');
  assert.ok(v6.simulations.length >= 2 && v6.missions.length >= 2);
  assert.ok(v6.sources.every(s => s.access && Array.isArray(s.consulted) && s.consulted.length), 'fiecare sursă are statut de acces și secțiuni consultate');
});
