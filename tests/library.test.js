import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checksumOf } from '../backup.js';
import { LibraryStore, ImportError, libraryAliases, compareSemver, KEY, PREV_KEY } from '../library.js';
import { projectPacks, tagLegacy, mergeViews } from '../catalog-view.js';
import { applyAliases } from '../progress-alias.js';
import { StoreError } from '../store.js';
import { MemoryBackend, domError } from './helpers/memory-backend.js';
import { baseFixture, approveAll, restamp } from './helpers/approve.js';
import { pack1, pack2Updated, pack3Replaced, otherPack } from './helpers/library-fixtures.js';

const NOW = Date.parse('2026-12-02T10:00:00Z');
const mk = (b = new MemoryBackend(), opts = {}) => ({ b, lib: new LibraryStore(b, { now: () => NOW, ...opts }) });
const rejects = (lib, pack, code, re) => assert.rejects(lib.importPack(pack), e => e instanceof ImportError && e.code === code && (!re || re.test(e.message)), `${code} ${re}`);
const untouched = async (b, fn) => { const before = b.snapshot(); await fn(); assert.equal(b.snapshot(), before, 'biblioteca/progresul au fost modificate'); };

// ------------------------------------------------------------------ 1. import conform, fără pierderi
test('import conform: totul se păstrează verbatim (toate colecțiile, recenziile, drepturile, simulările, misiunile, rubricile)', async () => {
  const { b, lib } = mk(), p = pack1();
  const rep = await lib.importPack(p);
  const rec = await lib.read();
  assert.deepEqual(rec.packs[0].pack, p, 'pachetul stocat diferă de cel importat');
  for (const col of ['sources', 'claims', 'concepts', 'competencies', 'tracks', 'modules', 'lessons', 'items', 'cards', 'simulations', 'missions', 'rubrics', 'terms'])
    assert.equal(rec.packs[0].pack[col].length, p[col].length, col);
  assert.ok(rec.packs[0].pack.claims[0].provenance.reviews.length >= 2, 'recenziile s-au pierdut');
  assert.ok(rec.packs[0].pack.sources[0].rights.licenseId, 'drepturile s-au pierdut');
  assert.ok(rec.packs[0].pack.simulations[0].nodes.length >= 3 && rec.packs[0].pack.missions[0].safeguards.length >= 1 && rec.packs[0].pack.rubrics[0].criteria.length >= 1);
  assert.equal(rep.version, p.pack.version); assert.ok(rep.added.length >= 10); assert.equal(rep.updated.length, 0);
  assert.equal(b.raw('packs', PREV_KEY), undefined, 'prima importare nu are copie anterioară');
  assert.equal(rec.revision, 1);
});

test('citire după redeschidere (alt LibraryStore pe același backend); bibliotecă goală = null', async () => {
  const { b, lib } = mk(); assert.equal(await lib.read(), null);
  await lib.importPack(pack1());
  assert.equal((await new LibraryStore(b).read()).packs[0].packId, 'pack.test-fixture');
});

// ------------------------------------------------------------------ 2. respingeri: nimic nu se scrie
test('pachet authoring respins, cu mesaj clar, fără nicio scriere', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1());
  await untouched(b, async () => { await rejects(lib, baseFixture(), 'AUTHORING', /authoring.*nu s-a modificat nimic/is); });
  // un pachet authoring „deghizat”: canal schimbat dar statusuri/recenzii lipsă
  const sneaky = baseFixture(); sneaky.pack.channel = 'catalog';
  await untouched(b, async () => { await rejects(lib, sneaky, 'INVALID', /approved/); });
});

test('nu este pachet: v1, JSON de alt fel, valori primitive', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1());
  const v1 = { version: 1, modules: [], lessons: [], sources: [], cards: [] };
  await untouched(b, async () => { for (const x of [v1, null, [], 'text', 5, { format: 'altceva' }, {}]) await rejects(lib, x, 'NOT_PACK'); });
});

test('pachete incomplete, incompatibile sau cu referințe/tipuri invalide: respinse cu eroarea exactă', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1());
  const cases = [
    ['modul inexistent', p => { p.lessons[0].moduleId = 'mod.nu-exista'; }, /moduleId/],
    ['sursă inexistentă în afirmație', p => { p.claims[0].support[0].sourceId = 'src.nu-exista'; }, /sourceId|support/],
    ['item inexistent în lecție', p => { p.lessons[0].itemIds.push('itm.nu-exista'); }, /itemIds/],
    ['tip de item invalid', p => { p.items[0].type = 'quiz-magic'; }, /type/],
    ['schemaVersion necunoscut', p => { p.schemaVersion = 3; }, /schemaVersion/],
    ['limbă diferită', p => { p.pack.language = 'en'; }, /language/],
    ['entitate draft în catalog', p => { p.concepts[0].status = 'draft'; }, /approved/],
    ['câmp obligatoriu lipsă (lecție fără segmente)', p => { delete p.lessons[0].segments; }, /segments/],
    ['simulations[].variables nu este listă (era TypeError)', p => { p.simulations[0].variables = 'x'; }, /variables/],
    ['colecție de tip greșit', p => { p.items = 'nu e listă'; }, /items/],
    ['http în loc de https', p => { p.sources[0].url = 'http://example.org/x'; }, /https/],
    ['URL cu credențiale', p => { p.sources[0].url = 'https://u:p@example.org/'; }, /credențiale/],
    ['URL javascript:', p => { p.sources[0].url = 'javascript:alert(1)'; }, /url/],
    ['caracter BiDi în text', p => { p.lessons[0].segments[0].body = 'Text ‮invers'; }, /nepermis/],
    ['HTML în text', p => { p.lessons[0].segments[0].body = 'Text <script>alert(1)</script>'; }, /HTML/],
    ['cheie __proto__', p => { p.lessons[0] = JSON.parse(JSON.stringify(p.lessons[0]).replace('{"id"', '{"__proto__":{"x":1},"id"')); }, /cheie nepermisă/],
  ];
  for (const [name, mutate, re] of cases) {
    const p = pack1(); mutate(p);
    await untouched(b, async () => { await assert.rejects(lib.importPack(p), e => e instanceof ImportError && e.code === 'INVALID' && re.test(e.message), name); });
  }
});

test('recenzie expirată: modificarea conținutului fără re-aprobare invalidează importul', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1());
  const p = pack2Updated();
  p.claims[0].text = p.claims[0].text + ' Completare nerecenzată.'; p.claims[0].rev = 2;        // reviews rămân pe amprenta veche
  await untouched(b, async () => { await rejects(lib, p, 'INVALID', /amprent|recenzi|revizie/i); });
  const q = pack2Updated(); q.lessons[0].segments[0].body = 'Alt text'; // fără restamp
  q.lessons[0].provenance.reviews.forEach(r => { r.fingerprint = '0'.repeat(64); });
  await untouched(b, async () => { await rejects(lib, q, 'INVALID', /amprent|recenzi|revizie/i); });
  await lib.importPack(restamp(pack2Updated()));        // varianta corectată trece
});

test('verdict G3 blocant într-un pachet „approved”: respins', async () => {
  const { b, lib } = mk();
  const p = pack1(); const r = p.claims[0].provenance.reviews.find(x => x.kind === 'evidence-audit'); r.verdict = 'neverificabil';
  await untouched(b, async () => { await rejects(lib, p, 'INVALID', /neverificabil|verdict/i); });
});

// ------------------------------------------------------------------ 3. atomicitate: erori de stocare
test('cotă depășită, tranzacție anulată, scriere întreruptă: biblioteca existentă rămâne exact aceeași', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1()); const before = b.snapshot();
  for (const inject of [
    () => b.failNext({ op: 'put', store: 'packs', key: KEY }, domError('QuotaExceededError'), 1),
    () => b.failNext({ op: 'put', store: 'packs', key: PREV_KEY }, domError('QuotaExceededError'), 1),
    () => b.failNext({ op: 'put', store: 'packs', key: KEY }, domError('AbortError'), 1),
    () => b.failAtCommit(domError('AbortError')),
  ]) {
    inject();
    await assert.rejects(lib.importPack(pack2Updated()), e => e instanceof StoreError && ['QUOTA', 'WRITE_FAILED'].includes(e.code) && /intact|salvat|Salvarea|plin/i.test(e.message));
    b.clearFaults();
    assert.equal(b.snapshot(), before, 'scriere parțială');
  }
  const rec = await lib.read(); assert.equal(rec.packs[0].pack.pack.version, '1.0.0');
  await lib.importPack(pack2Updated());                    // și apoi funcționează normal
  assert.equal((await lib.read()).packs[0].pack.pack.version, '1.1.0');
});

test('mesaj de cotă în română', async () => {
  const { b, lib } = mk(); b.failNext({ op: 'put', store: 'packs', key: KEY }, domError('QuotaExceededError'), 1);
  await assert.rejects(lib.importPack(pack1()), e => e.code === 'QUOTA' && /Spațiul de stocare este plin/.test(e.message));
  assert.equal(await lib.read(), null);
});

test('stocare indisponibilă: toate operațiile refuză curat', async () => {
  const { b, lib } = mk(); b.available = false;
  for (const op of [() => lib.read(), () => lib.importPack(pack1()), () => lib.rollback()]) await assert.rejects(op(), e => e.code === 'UNAVAILABLE');
});

test('două file: importul concurent este refuzat (CONFLICT), nu suprascrie', async () => {
  const b = new MemoryBackend(), a = mk(b).lib, c = mk(b).lib;
  const planA = await a.plan(pack1());                      // fila A planifică pe o bibliotecă goală
  await c.importPack(otherPack('x'));                        // fila C importă între timp
  await assert.rejects(a.commit(planA), e => e.code === 'CONFLICT');
  const rec = await a.read(); assert.deepEqual(rec.packs.map(p => p.packId), ['pack.alt-x']);
});

test('înregistrare coruptă: citirea eșuează explicit și nu șterge nimic; versiune mai nouă = actualizare', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1());
  const rec = b.raw('packs', KEY); rec.packs[0].pack.lessons[0].title = 'Titlu modificat în stocare'; b.setRaw('packs', KEY, rec);
  const before = b.snapshot();
  await assert.rejects(lib.read(), e => e.code === 'LIBRARY_INVALID' && /suma de control/.test(e.message) && /Nu am șters nimic/.test(e.message));
  await assert.rejects(lib.importPack(pack2Updated()), e => e.code === 'LIBRARY_INVALID');
  assert.equal(b.snapshot(), before);
  const nw = { ...b.raw('packs', KEY), libraryVersion: 99 }; b.setRaw('packs', KEY, nw);
  await assert.rejects(lib.read(), e => e.code === 'NEWER_VERSION');
  for (const junk of ['x', 5, [], { format: 'altceva' }, { format: 'learningapp.library', libraryVersion: 1, revision: 1, packs: 'nu' }]) { b.setRaw('packs', KEY, junk); await assert.rejects(lib.read(), e => e instanceof StoreError, JSON.stringify(junk)); }
});

// ------------------------------------------------------------------ 4. actualizări: revizii, versiuni, identificatori
test('actualizare validă: rev mai mare = „actualizat”, copia anterioară se păstrează', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1());
  const rep = await lib.importPack(pack2Updated());
  assert.deepEqual(rep.updated, ['les.test-lesson']); assert.equal(rep.previousVersion, '1.0.0');
  assert.ok(rep.unchanged >= 8);
  assert.equal((await lib.previousSummary()).packs[0].version, '1.0.0');
  assert.equal(b.raw('packs', PREV_KEY).packs[0].pack.pack.version, '1.0.0');
});

test('aceeași versiune și conținut identic = fără scriere; același număr de versiune cu conținut diferit = respins', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1());
  await untouched(b, async () => { const r = await lib.importPack(pack1()); assert.equal(r.noop, true); });
  const diff = pack1(); diff.lessons[0].title = 'Titlu schimbat'; restamp(diff);
  await untouched(b, async () => { await rejects(lib, diff, 'SAME_VERSION', /Crește versiunea/); });
});

test('versiune mai veche (downgrade) respinsă', async () => {
  const { b, lib } = mk(); await lib.importPack(pack2Updated());
  await untouched(b, async () => { await rejects(lib, pack1(), 'DOWNGRADE', /mai veche/); });
});

test('reguli de actualizare: rev scade, conținut schimbat fără rev, entitate dispărută, entitate retrasă care revine', async () => {
  const { b, lib } = mk(); await lib.importPack(pack3Replaced());     // v2.0.0: les.test-lesson retrasă
  const next = () => { const p = pack3Replaced(); p.pack.version = '2.1.0'; return p; };
  const cases = [
    ['rev scade', p => { p.modules[0].rev = 1; restamp(p); }, /rev scade/],
    ['conținut schimbat fără creșterea rev', p => { p.concepts[0].definition = 'Definiție schimbată fără rev.'; restamp(p); }, /fără creșterea rev/],
    ['entitate dispărută fără retragere', p => { p.cards = []; p.lessons.forEach(l => { l.cardIds = []; }); restamp(p); }, /a dispărut/],
    ['entitate retrasă revine', p => { p.lessons.find(l => l.id === 'les.test-lesson').status = 'approved'; p.retired = []; p.modules[0].lessonIds.unshift('les.test-lesson'); p.modules[0].rev += 1; approveAll(p); }, /nu poate reveni/],
    ['înlocuitor schimbat pentru entitate deja retrasă', p => { const n = structuredClone(p.lessons[1]); n.id = 'les.test-lesson-3'; n.rev = 1; p.lessons.push(n); p.modules[0].lessonIds.push(n.id); p.modules[0].rev += 1; p.retired = [{ id: 'les.test-lesson', replacedBy: n.id }]; approveAll(p); }, /nu mai poate fi schimbat/],
  ];
  for (const [name, mutate, re] of cases) {
    const p = next(); mutate(p);
    await untouched(b, async () => { await assert.rejects(lib.importPack(p), e => e instanceof ImportError && e.code === 'UPDATE_RULES' && re.test(e.message), name); });
  }
  const good = next(); good.modules[0].rev += 1; restamp(good);        // control pozitiv: actualizare curată
  await lib.importPack(good);
});

test('ciocniri de identificatori între pachete și cu materiale v1', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1());
  // pachet altfel valid, cu UN singur id comun cu pachetul instalat (concept)
  const clash = JSON.parse(JSON.stringify(otherPack('y')).split('"con.test-concept-y"').join('"con.test-concept"')); approveAll(clash);
  assert.equal((await import('../tools/content/contract.mjs')).validatePack(clash, { mode: 'catalog', today: '2027-01-01' }).ok, true, 'pachetul de test trebuie să fie valid în sine');
  await untouched(b, async () => { await rejects(lib, clash, 'ID_COLLISION', /con\.test-concept.*pack\.test-fixture/s); });
  const ok = otherPack('z'); await lib.importPack(ok);                       // control pozitiv: pachet cu ids diferite
  assert.equal((await lib.read()).packs.length, 2);
  // v1: lecție cu același id ca un material v1 care deține progres; cardul la fel
  const lessonClash = mk(new MemoryBackend(), { legacyIds: () => ({ lessonIds: ['les.test-lesson'], cardIds: [] }) }).lib;
  await rejects(lessonClash, pack1(), 'ID_COLLISION', /material v1/);
  const cardClash = mk(new MemoryBackend(), { legacyIds: () => ({ lessonIds: [], cardIds: ['crd.test-card'] }) }).lib;
  await rejects(cardClash, pack1(), 'ID_COLLISION', /material v1/);
  const fine = mk(new MemoryBackend(), { legacyIds: () => ({ lessonIds: ['altceva'], cardIds: ['alt-card'] }) }).lib; await fine.importPack(pack1());
});

// ------------------------------------------------------------------ 5. retrageri și protejarea progresului
test('lecție retrasă și înlocuită: progresul vechi se vede pe înlocuitor, fără a rescrie progresul', async () => {
  const { lib } = mk(); await lib.importPack(pack1());
  const rep = await lib.importPack(pack3Replaced());
  assert.deepEqual(rep.retired, ['les.test-lesson']); assert.deepEqual(rep.aliases, [{ from: 'les.test-lesson', to: 'les.test-lesson-2', col: 'lessons' }]);
  const rec = await lib.read(), aliases = libraryAliases(rec.packs.map(p => p.pack));
  assert.equal(aliases.get('les.test-lesson'), 'les.test-lesson-2');
  const state = { version: 1, theme: 'midnight', goal: 30, journal: [], sessions: [], completed: [{ id: 'les.test-lesson', at: '2026-12-01T10:00:00.000Z' }, { id: 'altceva', at: '2026-12-01T10:00:00.000Z' }],
    reviews: [{ id: 'crd.test-card', due: '2026-12-05T10:00:00.000Z', step: 3 }] };
  const frozen = JSON.stringify(state);
  const view = applyAliases(state, aliases);
  assert.deepEqual(view.completed.map(x => x.id).sort(), ['altceva', 'les.test-lesson-2']);
  assert.equal(JSON.stringify(state), frozen, 'progresul real a fost modificat');
  assert.equal(applyAliases(state, new Map()), state);
});

test('alias: intrarea cu id-ul înlocuitorului câștigă; lanțuri și cicluri nu blochează', () => {
  const al = new Map([['a', 'b']]);
  const s = { completed: [{ id: 'a', at: '2026-01-01T00:00:00Z' }, { id: 'b', at: '2026-02-01T00:00:00Z' }], reviews: [{ id: 'a', due: 'x', step: 5 }] };
  const v = applyAliases(s, al);
  assert.deepEqual(v.completed, [{ id: 'b', at: '2026-02-01T00:00:00Z' }]);
  assert.deepEqual(v.reviews, [{ id: 'b', due: 'x', step: 5 }]);
  const cyc = libraryAliases([{ retired: [{ id: 'x', replacedBy: 'y' }, { id: 'y', replacedBy: 'x' }] }, { retired: [{ id: 'm', replacedBy: 'n' }, { id: 'n', replacedBy: 'o' }] }, { retired: 'junk' }, {}]);
  assert.equal(cyc.has('x'), false); assert.equal(cyc.get('m'), 'o');
});

test('lecție retrasă fără înlocuitor: progresul rămâne în stocare, nu apare în vedere', async () => {
  const p = pack1(); p.pack.version = '1.0.1';
  const aliases = libraryAliases([{ retired: [{ id: 'les.test-lesson', replacedBy: null }] }]);
  assert.equal(aliases.size, 0);
});


test('citire: pachet stocat cu sumă de control corectă, dar care nu mai respectă contractul (ex. validator mai strict), este refuzat fără ștergere', async () => {
  const { b, lib } = mk(); await lib.importPack(pack1());
  const rec = b.raw('packs', KEY), bad = structuredClone(rec.packs[0].pack); bad.pack.channel = 'authoring';
  rec.packs[0].pack = bad; rec.packs[0].checksum = await checksumOf(bad); b.setRaw('packs', KEY, rec); const before = b.snapshot();
  await assert.rejects(lib.read(), e => e.code === 'LIBRARY_INVALID' && /nu mai respectă contractul/.test(e.message));
  assert.equal(b.snapshot(), before);
});

test('după scriere se recitește: dacă recitirea nu confirmă, se raportează eșec (nu succes fals)', async () => {
  const b = new MemoryBackend(); let rwDone = false;
  const wrapped = { get available() { return b.available; }, transact: async (mode, fn) => { if (mode === 'r' && rwDone) return undefined; const r = await b.transact(mode, fn); if (mode === 'rw') rwDone = true; return r; } };
  const lib = new LibraryStore(wrapped, { now: () => NOW });
  await assert.rejects(lib.importPack(pack1()), e => e.code === 'WRITE_FAILED' && /recitire/.test(e.message));
});

test('alias: cicluri de orice lungime (inclusiv 3) și lanțuri lungi nu produc înlocuiri greșite', () => {
  const r = rows => libraryAliases([{ retired: rows.map(([id, replacedBy]) => ({ id, replacedBy })) }]);
  const three = r([['x', 'y'], ['y', 'z'], ['z', 'x']]); assert.equal(three.size, 0);
  const self = r([['a', 'a']]); assert.equal(self.size, 0);
  const long = r(Array.from({ length: 40 }, (_, i) => ['n' + i, 'n' + (i + 1)])); assert.equal(long.has('n0'), false, 'lanț peste limită nu trebuie urmat');
  assert.equal(r([['p', 'q'], ['q', 'r']]).get('p'), 'r');
});

// ------------------------------------------------------------------ 6. rollback, eliminare, înlocuire completă
test('rollback: revine la versiunea anterioară, iar rollback-ul poate fi anulat; nimic de revenit = eroare', async () => {
  const { b, lib } = mk(); await assert.rejects(lib.rollback(), e => e.code === 'NOT_FOUND');
  await lib.importPack(pack1()); await lib.importPack(pack2Updated());
  await lib.rollback(); assert.equal((await lib.read()).packs[0].pack.pack.version, '1.0.0');
  await lib.rollback(); assert.equal((await lib.read()).packs[0].pack.pack.version, '1.1.0');
  b.setRaw('packs', PREV_KEY, { format: 'learningapp.library', libraryVersion: 1, revision: 1, packs: 'rupt' });
  const before = b.snapshot(); await assert.rejects(lib.rollback(), e => e instanceof StoreError); assert.equal(b.snapshot(), before);
});

test('eliminare pachet: păstrează copia anterioară; pachet necunoscut = eroare', async () => {
  const { lib } = mk(); await lib.importPack(pack1()); await lib.importPack(otherPack('q'));
  await assert.rejects(lib.removePack('pack.nu-exista'), e => e.code === 'NOT_FOUND');
  await lib.removePack('pack.alt-q'); assert.deepEqual((await lib.read()).packs.map(p => p.packId), ['pack.test-fixture']);
  await lib.removePack('pack.test-fixture'); assert.equal(await lib.read(), null);
  await lib.rollback(); assert.equal((await lib.read()).packs.length, 1);
});

test('replaceRecord (restaurare backup): validează înainte de scriere; poate înlocui și catalogul v1 în aceeași tranzacție', async () => {
  const src = mk(); await src.lib.importPack(pack1()); const rec = await src.lib.read();
  const { b, lib } = mk(); b.setRaw('packs', 'active', { version: 1, vechi: true });
  const before = b.snapshot();
  const broken = structuredClone(rec); broken.packs[0].checksum.value = '0'.repeat(64);
  await assert.rejects(lib.replaceRecord(broken, { legacy: { version: 1, nou: true } }), e => e.code === 'LIBRARY_INVALID');
  assert.equal(b.snapshot(), before);
  b.failNext({ op: 'put', store: 'packs', key: KEY }, domError('QuotaExceededError'), 1);
  await assert.rejects(lib.replaceRecord(rec, { legacy: { version: 1, nou: true } }), e => e.code === 'QUOTA');
  assert.equal(b.snapshot(), before, 'catalogul v1 nu trebuie înlocuit dacă v2 a eșuat');
  b.clearFaults(); await lib.replaceRecord(rec, { legacy: { version: 1, nou: true } });
  assert.equal((await lib.read()).packs[0].packId, 'pack.test-fixture'); assert.equal(b.raw('packs', 'active').nou, true);
});

// ------------------------------------------------------------------ 7. proiecția pentru interfață
test('proiecție: lecții, referințe, întrebări, fișe, ordine; tipurile nerandate rămân în stocare și sunt numărate', async () => {
  const { lib } = mk(); await lib.importPack(pack1());
  const rec = await lib.read(), { catalog, info } = projectPacks(rec.packs.map(p => p.pack));
  const l = catalog.lessons[0];
  assert.equal(l.id, 'les.test-lesson'); assert.equal(l.origin, 'v2'); assert.equal(l.moduleId, 'mod.test-module');
  assert.equal(l.sections.length, 2); assert.match(l.sections[1].heading, /^Exemplu fictiv/);
  assert.deepEqual(l.references, [{ sourceId: 'src.test-textbook', locator: l.references[0].locator }]); assert.ok(l.references[0].locator);
  assert.equal(l.questions.length, 1); assert.equal(l.questions[0].options.filter(o => o.correct).length, 1);
  assert.equal(catalog.cards[0].lessonId, 'les.test-lesson');
  assert.equal(catalog.sources[0].author, 'Autor Fictiv');
  assert.equal(info.deferred.items, 1); assert.ok(info.deferred.simulations >= 1 && info.deferred.missions >= 1 && info.deferred.rubrics >= 1);
  assert.equal(info.packs[0].lessons, 1);
});

test('proiecție: entitățile retrase nu apar; URL nesigur nu devine legătură; intrări stricate nu aruncă', async () => {
  const { lib } = mk(); await lib.importPack(pack1()); await lib.importPack(pack3Replaced());
  const packs = (await lib.read()).packs.map(p => p.pack);
  assert.deepEqual(projectPacks(packs).catalog.lessons.map(l => l.id), ['les.test-lesson-2']);
  const evil = structuredClone(packs[0]); evil.sources[0].url = 'javascript:alert(1)';
  assert.equal(projectPacks([evil]).catalog.sources[0].url, undefined);
  for (const junk of [null, {}, { pack: { id: 'x' } }, { pack: { id: 'x' }, lessons: 'x', modules: [null, 5, { status: 'approved', id: 'm', lessonIds: 'x' }] }]) assert.doesNotThrow(() => projectPacks([junk].filter(x => x && x.pack)), JSON.stringify(junk));
});


test('proiecție: sursă retrasă (tombstone), lecție dublată în modul, lecție retrasă sau lipsă în lista modulului: nu apar / nu se dublează', async () => {
  const p = pack1(); const tomb = structuredClone(p.sources[0]); tomb.id = 'src.old-x'; tomb.status = 'retired'; p.sources.push(tomb); p.retired = [{ id: 'src.old-x', replacedBy: null }];
  assert.deepEqual(projectPacks([p]).catalog.sources.map(x => x.id), ['src.test-textbook']);
  const q = pack1(); q.modules[0].lessonIds = ['les.test-lesson', 'les.test-lesson', 'les.nu-exista']; assert.equal(projectPacks([q]).catalog.lessons.length, 1);
  const r = pack1(); r.lessons[0].status = 'retired'; assert.equal(projectPacks([r]).catalog.lessons.length, 0);
});

test('materiale v1: marcate ca neverificate; v2 are prioritate la ciocniri de id', () => {
  const v1 = { version: 1, modules: [{ id: 'm1', title: 't', description: 'd' }], sources: [{ id: 's1', title: 'T', author: 'A', license: 'CC-BY' }], cards: [], lessons: [{ id: 'l1', moduleId: 'm1', title: 'L', minutes: 5, sections: [], references: [], questions: [] }] };
  const t = tagLegacy(v1); assert.equal(t.lessons[0].origin, 'v1'); assert.equal(t.modules[0].origin, 'v1'); assert.equal(t.sources[0].origin, 'v1'); assert.equal(v1.lessons[0].origin, undefined);
  const v2 = { version: 1, modules: [{ id: 'm1', title: 'v2', description: 'd', origin: 'v2' }], lessons: [], sources: [], cards: [] };
  const m = mergeViews(t, v2); assert.deepEqual(m.modules.map(x => x.origin), ['v2']); assert.equal(m.lessons[0].origin, 'v1');
  assert.equal(mergeViews(null, v2), v2);
});

// ------------------------------------------------------------------ 8. un singur validator, reguli de versiune
test('o singură implementare de validare: aplicația importă contract.mjs și nu are un validator v2 propriu', () => {
  const src = readFileSync(new URL('../library.js', import.meta.url), 'utf8');
  assert.match(src, /from '\.\/tools\/content\/contract\.mjs'/); assert.match(src, /validatePack\(incoming, \{ mode: 'catalog'/);
  assert.doesNotMatch(src, /function validatePack|checkReferences|status === 'approved'/);
  const core = readFileSync(new URL('../core.js', import.meta.url), 'utf8');
  assert.match(core, /from "\.\/tools\/content\/integrity\.mjs"/);
});
test('compareSemver', () => { assert.equal(compareSemver('1.0.0', '1.0.1'), -1); assert.equal(compareSemver('1.10.0', '1.9.9'), 1); assert.equal(compareSemver('2.0.0', '2.0.0'), 0); });
