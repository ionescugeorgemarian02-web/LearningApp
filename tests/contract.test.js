import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePack, findCycle } from '../tools/content/contract.mjs';

const base = JSON.parse(readFileSync(new URL('./fixtures/minimal-pack.json', import.meta.url), 'utf8'));
const clone = () => structuredClone(base);
const msgs = r => r.errors.map(e => `${e.path}: ${e.msg}`).join('\n');
const fails = (pack, re, mode = 'authoring') => {
  const r = validatePack(pack, { mode });
  assert.equal(r.ok, false, 'expected invalid');
  assert.match(msgs(r), re);
};

test('pozitiv: fixture-ul minimal este valid în modul authoring', () => {
  const r = validatePack(clone(), { mode: 'authoring' });
  assert.equal(r.ok, true, msgs(r));
  assert.equal(r.stats.lessons, 1);
});

test('pozitiv: catalog acceptă conținut approved cu recenzie independentă', () => {
  const p = clone();
  for (const col of ['sources', 'claims', 'concepts', 'competencies', 'tracks', 'modules', 'lessons', 'items', 'cards', 'simulations', 'missions', 'rubrics', 'terms'])
    for (const e of p[col]) { e.status = 'approved'; e.provenance.reviews = [{ role: 'academic', at: '2026-12-01', independent: true, outcome: 'approved' }]; }
  const r = validatePack(p, { mode: 'catalog' });
  assert.equal(r.ok, true, msgs(r));
});

test('negativ: catalogul respinge conținut neaprobat', () => fails(clone(), /doar conținut "approved"/, 'catalog'));
test('negativ: conținut AI aprobat fără recenzie independentă', () => { const p = clone(); p.claims[0].status = 'approved'; fails(p, /recenzie independentă/); });
test('negativ: id duplicat', () => { const p = clone(); p.concepts.push(structuredClone(p.concepts[0])); fails(p, /id duplicat/); });
test('negativ: prefix de id greșit', () => { const p = clone(); p.concepts[0].id = 'cmp.wrong'; fails(p, /trebuie să înceapă cu "con\."/); });
test('negativ: referință inexistentă', () => { const p = clone(); p.lessons[0].missionId = 'mis.nope'; fails(p, /referință inexistentă: mis\.nope/); });
test('negativ: referință în colecția greșită', () => { const p = clone(); p.lessons[0].missionId = 'con.test-concept'; fails(p, /este în concepts, nu în missions/); });
test('negativ: afirmație fără surse', () => { const p = clone(); p.claims[0].support = []; fails(p, /cel puțin o sursă/); });
test('negativ: afirmație empirică susținută de o prelegere', () => {
  const p = clone(); p.sources[0].kind = 'talk'; p.claims[0].evidenceType = 'empirical-primary'; fails(p, /susținută de o sursă de tip "talk"/);
});
test('negativ: segment explicativ fără afirmații', () => { const p = clone(); p.lessons[0].segments[0].claimIds = []; fails(p, /fără afirmații legate/); });
test('negativ: exemplu fictiv folosit ca dovadă', () => { const p = clone(); p.lessons[0].segments[1].claimIds = ['clm.test-claim']; fails(p, /exemplu fictiv/); });
test('negativ: două răspunsuri corecte la single-choice', () => { const p = clone(); p.items[0].options[1].correct = true; fails(p, /exact o opțiune corectă/); });
test('negativ: opțiune fără feedback', () => { const p = clone(); delete p.items[0].options[0].feedback; fails(p, /options\[0\]\.feedback/); });
test('negativ: răspuns deschis marcat ca evaluat automat', () => { const p = clone(); p.items[1].autoGraded = true; fails(p, /nu pot fi marcate ca evaluate automat/); });
test('negativ: răspuns deschis fără exemplu slab', () => { const p = clone(); p.items[1].exemplars.pop(); fails(p, /exemplu puternic și unul slab/); });
test('negativ: simulare cu nod final care are opțiuni', () => { const p = clone(); p.simulations[0].nodes[1].choices = [{ text: 'x', next: 'end-b', feedback: 'y' }]; fails(p, /nod final nu poate avea opțiuni/); });
test('negativ: simulare cu nod inaccesibil', () => { const p = clone(); p.simulations[0].nodes.push({ id: 'orphan', text: 'Orfan.', terminal: true, debrief: 'x' }); fails(p, /nod inaccesibil: orphan/); });
test('negativ: simulare nemarcată ca fictivă', () => { const p = clone(); p.simulations[0].fictional = false; fails(p, /fictional: true/); });
test('negativ: efect asupra unei variabile nedeclarate', () => { const p = clone(); p.simulations[0].nodes[0].choices[0].effects = { power: 1 }; fails(p, /variabilă nedeclarată: power/); });
test('negativ: dependențe circulare între competențe', () => {
  const p = clone(); const c2 = structuredClone(p.competencies[0]); c2.id = 'cmp.test-two'; c2.prerequisiteIds = ['cmp.test-competency'];
  p.competencies[0].prerequisiteIds = ['cmp.test-two']; p.competencies.push(c2); fails(p, /dependențe circulare/);
});
test('negativ: diacritice cu sedilă', () => { const p = clone(); p.concepts[0].definition = 'Definiţie greşită.'; fails(p, /sedilă/); });
test('negativ: HTML în text', () => { const p = clone(); p.concepts[0].definition = '<b>x</b>'; fails(p, /HTML/); });
test('negativ: entitate privată într-un pachet public', () => { const p = clone(); p.pack.distribution = 'public'; fails(p, /entitate "private" într-un pachet "public"/); });
test('negativ: DOI cu prefix URL', () => { const p = clone(); p.sources[0].doi = 'https://doi.org/10.1/x'; fails(p, /DOI invalid/); });
test('negativ: URL http', () => { const p = clone(); p.sources[0].url = 'http://example.org'; fails(p, /doar https/); });
test('negativ: lecția nelistată de modul', () => { const p = clone(); p.modules[0].lessonIds = ['les.test-lesson']; p.lessons.push({ ...structuredClone(p.lessons[0]), id: 'les.other' }); fails(p, /nu listează lecția/); });
test('negativ: schemă incompatibilă', () => { const p = clone(); p.schemaVersion = 1; fails(p, /versiune de schemă/); });
test('avertisment: formulare absolută', () => {
  const p = clone(); p.concepts[0].definition = 'Funcționează întotdeauna.';
  const r = validatePack(p, { mode: 'authoring' });
  assert.equal(r.ok, true, msgs(r));
  assert.ok(r.warnings.some(w => /formulare absolută/.test(w.msg)));
});
test('findCycle detectează și ignoră corect', () => {
  assert.deepEqual(findCycle({ a: ['b'], b: ['a'] }), ['a', 'b', 'a']);
  assert.equal(findCycle({ a: ['b'], b: [] }), null);
});
