// Phase 3B browser tests: real Chromium, real IndexedDB, real Service Worker (phone viewport EMULATED, not a real device).
// Synthetic content only. Run: node tests/e2e/phase3b.e2e.cjs      (Playwright is not a repository dependency)
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { chromium, devices } = require('playwright');
const { startServer } = require('./server.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const CUR_CACHE = 'learningapp-shell-' + /CACHE=PREFIX\+'(v\d+)'/.exec(fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8'))[1];   // current shell cache name
const F2_REV = process.env.F2_REV || '7cea3ef';        // tip of the F2 branch (cache v3), the version this build replaces
const PROGRESS_DB = 'learningapp.progress.v1', LIBRARY_DB = 'learningapp.library.v1';
const results = []; let browser, server, TMP;
const pass = n => { results.push([true, n]); console.log('PASS ' + n); };
const fail = (n, e) => { results.push([false, n]); console.log('FAIL ' + n + '\n     ' + String(e?.message || e).split('\n').join('\n     ')); };
const assert = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) { try { await fn(); pass(name); } catch (e) { fail(name, e); } }

async function newContext(opts = {}) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], ...opts });
  await ctx.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', e => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  return ctx;
}
function track(page) {
  page.errors = [];
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.errors.push('console: ' + m.text()); });
  page.dialogs = []; page.dialogPlan = [];
  page.on('dialog', async d => { const next = page.dialogPlan.shift() ?? { accept: true }; page.dialogs.push(d.message()); await (next.accept ? d.accept() : d.dismiss()); });
  return page;
}
async function open(ctx, url) {
  const page = track(await ctx.newPage()); await page.goto(url);
  await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('main').textContent.includes('Se încarcă') && document.querySelector('main h1,main h2'), null, { timeout: 15000 });
  await page.waitForFunction(() => !document.querySelector('main').textContent.includes('Verificăm conținutul'), null, { timeout: 15000 }).catch(() => {});
  return page;
}
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(400); };
const toast = page => page.evaluate(() => document.querySelector('#toast').textContent);
const mainText = page => page.evaluate(() => document.querySelector('main').textContent);
const idbDump = (page, db = PROGRESS_DB) => page.evaluate(async db => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open(db); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const out = {};
  for (const s of Array.from(d.objectStoreNames)) {
    const st = d.transaction(s).objectStore(s);
    const keys = await new Promise(r => { const q = st.getAllKeys(); q.onsuccess = () => r(q.result); });
    const vals = await new Promise(r => { const q = st.getAll(); q.onsuccess = () => r(q.result); });
    out[s] = Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
  }
  d.close(); return out;
}, db);
const seedPacks = (page, entries) => page.evaluate(async ([db, entries]) => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open(db, 1); r.onupgradeneeded = () => r.result.createObjectStore('packs'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  await new Promise((res, rej) => { const tx = d.transaction('packs', 'readwrite'); for (const [k, v] of entries) tx.objectStore('packs').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  d.close();
}, [LIBRARY_DB, entries]);
const libDump = async page => (await idbDump(page, LIBRARY_DB)).packs;
const file = (name, obj) => { const f = path.join(TMP, name); fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj)); return f; };
async function importFile(page, f) {
  await go(page, 'settings');
  await page.locator('input[aria-label="Import pachet v2 sau catalog v1"]').setInputFiles(f); await page.waitForTimeout(900);
}
const clickBtn = async (page, text) => { await page.locator(`button:has-text("${text}")`).first().click(); await page.waitForTimeout(500); };
async function download(page, text) { const [dl] = await Promise.all([page.waitForEvent('download'), page.locator(`button:has-text("${text}")`).first().click()]); return fs.readFileSync(await dl.path(), 'utf8'); }
async function completeLesson(page, id) {
  await go(page, 'lesson/' + id + '/integral');
  await page.locator('button:has-text("Marchează ca parcursă")').click(); await page.waitForTimeout(500);
}
const progressOf = async page => (await idbDump(page)).state.current.data;
const settingsText = async page => { await go(page, 'settings'); return mainText(page); };

(async () => {
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-3b-'));
  const H = await import(pathToFileURL(path.join(REPO, 'tests/helpers/library-fixtures.js')).href);
  const A = await import(pathToFileURL(path.join(REPO, 'tests/helpers/approve.js')).href);
  const fx = JSON.parse(fs.readFileSync(path.join(REPO, 'tests/fixtures/published-gh-pages.json'), 'utf8')).keys;
  const P1 = H.pack1(), P2 = H.pack2Updated(), P3 = H.pack3Replaced();
  server = await startServer(process.env.APP_ROOT || REPO); browser = await chromium.launch();

  await test('CSP: meta prezent, fără încălcări în utilizarea normală, scripturile și handlerele injectate sunt blocate', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    const csp = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content);
    assert(csp && /default-src 'self'/.test(csp) && !/unsafe/.test(csp), 'CSP lipsă sau slabă: ' + csp);
    for (const r of ['home', 'library', 'train', 'progress', 'settings', 'journal']) await go(page, r);
    await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__pwn=1'; document.body.append(s); const i = document.createElement('img'); i.src = '/nu-exista.png'; i.setAttribute('onerror', 'window.__pwn2=1'); document.body.append(i); });
    await page.waitForTimeout(500);
    assert(await page.evaluate(() => window.__pwn === undefined && window.__pwn2 === undefined), 'cod injectat executat');
    const v = await page.evaluate(() => window.__csp);
    assert(v.some(x => /script-src/.test(x)), 'încercarea de injecție nu a fost blocată de CSP: ' + JSON.stringify(v));
    const normal = await open(await newContext(), server.url); for (const r of ['home', 'library', 'settings']) await go(normal, r);
    assert((await normal.evaluate(() => window.__csp)).length === 0, 'încălcări CSP în utilizare normală: ' + await normal.evaluate(() => window.__csp));
    assert(page.errors.every(e => /Content Security Policy/.test(e)) && normal.errors.length === 0, 'erori: ' + page.errors + normal.errors); await ctx.close();
  });

  await test('import pachet v2 conform: stocat integral în IndexedDB, lecția se parcurge, progresul și biblioteca supraviețuiesc redeschiderii', async () => {
    const ctx = await newContext(); let page = await open(ctx, server.url);
    await importFile(page, file('p1.json', P1));
    assert(/Import reușit/.test(await mainText(page)), 'import: ' + (await mainText(page)).slice(0, 400));
    assert(page.dialogs.at(-1).includes('versiunea 1.0.0'), 'confirmare lipsă: ' + page.dialogs.at(-1));
    const rec = (await libDump(page))['v2:library']; assert(rec.packs.length === 1 && rec.revision === 1, 'record: ' + rec?.revision);
    assert(JSON.stringify(rec.packs[0].pack) === JSON.stringify(P1), 'pachetul stocat diferă de cel importat (pierdere de informație)');
    await go(page, 'library'); assert((await mainText(page)).includes('Lecție de test'), 'lecția nu apare în bibliotecă');
    await completeLesson(page, 'les.test-lesson');
    assert((await progressOf(page)).completed.some(x => x.id === 'les.test-lesson'), 'progresul nu s-a salvat');
    await page.close(); page = await open(ctx, server.url); await go(page, 'library/trk.test-track');
    assert((await mainText(page)).includes('✓ Lecție de test'), 'după redeschidere lecția nu e bifată');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('respingeri: authoring, pachet cu referință inexistentă, v1 cu http://, text cu BiDi, fișier invalid: biblioteca și progresul rămân identice', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await importFile(page, file('p1.json', P1)); await completeLesson(page, 'les.test-lesson');
    const before = JSON.stringify([await libDump(page), await idbDump(page)]);
    const bad = (m) => { const p = H.pack1(); p.pack.version = '1.0.1'; m(p); return p; };
    const cases = [
      ['authoring', A.baseFixture(), /authoring/],
      ['referință inexistentă', bad(p => { p.lessons[0].moduleId = 'mod.nu-exista'; }), /moduleId/],
      ['tip invalid', bad(p => { p.items[0].type = 'quiz-magic'; }), /type/],
      ['URL http', bad(p => { p.sources[0].url = 'http://example.org/x'; }), /https/],
      ['BiDi', bad(p => { p.lessons[0].segments[0].body = 'a‮b'; }), /nepermis/],
      ['recenzie expirată', bad(p => { p.claims[0].text += ' modificat'; p.claims[0].rev = 2; }), /recenzi|amprent|revizie/i],
      ['catalog v1 cu http', { version: 1, modules: [{ id: 'm', title: 't', description: 'd' }], sources: [{ id: 's', title: 't', author: 'a', license: 'l', url: 'http://x.ro' }], lessons: [], cards: [] }, /https|Protocol/],
      ['nu este pachet', { ceva: 1 }, /nu este un pachet/],
      ['JSON trunchiat', '{"format":"learningapp.pack","schemaVersion":2,', /JSON/],
    ];
    for (const [name, obj, re] of cases) {
      await importFile(page, file('bad.json', obj));
      const t = await mainText(page) + ' ' + await toast(page);
      assert(re.test(t), `${name}: mesaj neașteptat: ${t.slice(0, 300)}`);
      assert(JSON.stringify([await libDump(page), await idbDump(page)]) === before, `${name}: stocarea s-a modificat`);
    }
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('import întrerupt (cotă depășită în tranzacție): mesaj în română, biblioteca existentă și progresul neatinse; apoi importul reușește', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await importFile(page, file('p1.json', P1)); await completeLesson(page, 'les.test-lesson');
    const before = JSON.stringify([await libDump(page), await idbDump(page)]);
    await page.evaluate(() => { const orig = IDBObjectStore.prototype.put; window.__origPut = orig; IDBObjectStore.prototype.put = function (v, k) { if (k === 'v2:library') throw new DOMException('simulat', 'QuotaExceededError'); return orig.call(this, v, k); }; });
    await importFile(page, file('p2.json', P2));
    const t = await mainText(page) + await toast(page);
    assert(/Spațiul de stocare este plin/.test(t), 'mesaj: ' + t.slice(0, 300));
    assert(JSON.stringify([await libDump(page), await idbDump(page)]) === before, 'stocarea s-a modificat după eșec');
    await page.evaluate(() => { IDBObjectStore.prototype.put = window.__origPut; });
    await importFile(page, file('p2.json', P2)); assert(/Import reușit/.test(await mainText(page)), 'reîncercarea a eșuat: ' + (await mainText(page)).slice(0, 300));
    await ctx.close();
  });

  await test('actualizare 1.0.0 → 1.1.0 păstrează progresul; revenirea la copia anterioară funcționează și poate fi anulată', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await importFile(page, file('p1.json', P1)); await completeLesson(page, 'les.test-lesson');
    await importFile(page, file('p2.json', P2));
    assert(/actualizate 1/.test(await mainText(page)), 'raport: ' + (await mainText(page)).slice(0, 300));
    assert(page.dialogs.at(-1).includes('înlocuiește 1.0.0'), 'confirmare: ' + page.dialogs.at(-1));
    await go(page, 'lesson/les.test-lesson/integral'); assert((await mainText(page)).includes('revizuit'), 'lecția nu e cea actualizată');
    assert((await progressOf(page)).completed.length === 1, 'progresul s-a schimbat');
    await go(page, 'settings'); assert((await mainText(page)).includes('versiunea 1.1.0'), 'versiunea 1.1.0 lipsă');
    await clickBtn(page, 'Revino la copia anterioară'); await go(page, 'settings');
    assert((await mainText(page)).includes('versiunea 1.0.0'), 'rollback eșuat'); await go(page, 'lesson/les.test-lesson/integral'); assert(!(await mainText(page)).includes('revizuit'), 'conținutul nu a revenit');
    await go(page, 'settings'); await clickBtn(page, 'Revino la copia anterioară'); await go(page, 'settings'); assert((await mainText(page)).includes('versiunea 1.1.0'), 'anularea rollback-ului a eșuat');
    assert((await progressOf(page)).completed.length === 1, 'progresul s-a schimbat la rollback');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('lecție retrasă și înlocuită: progresul vechi apare pe înlocuitor, iar progresul stocat rămâne nemodificat', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await importFile(page, file('p1.json', P1)); await completeLesson(page, 'les.test-lesson');
    const rawBefore = JSON.stringify((await progressOf(page)).completed);
    await importFile(page, file('p3.json', P3));
    assert(/retrase 1/.test(await mainText(page)) && page.dialogs.at(-1).includes('se transferă'), 'raport: ' + page.dialogs.at(-1));
    await go(page, 'library/trk.test-track'); const t = await mainText(page);
    assert(t.includes('✓ Lecție de test, versiunea nouă'), 'progresul nu s-a transferat: ' + t.slice(0, 300));
    assert(JSON.stringify((await progressOf(page)).completed) === rawBefore, 'progresul stocat a fost rescris');
    await go(page, 'lesson/les.test-lesson-2/integral'); assert(await page.locator('button:has-text("Parcursă")').isDisabled(), 'lecția înlocuitoare nu apare ca parcursă');
    await go(page, 'lesson/les.test-lesson/integral'); assert(/indisponibilă/.test(await mainText(page)), 'lecția retrasă încă accesibilă');
    await ctx.close();
  });

  await test('offline complet: pachetul se validează și se importă fără rețea; aplicația repornește offline cu biblioteca', async () => {
    const ctx = await newContext(); let page = await open(ctx, server.url);
    await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForTimeout(1000);
    const cached = await page.evaluate(async c => (await (await caches.open(c)).keys()).map(r => new URL(r.url).pathname), CUR_CACHE);
    for (const f of ['/library.js', '/catalog-view.js', '/progress-alias.js', '/published.js', '/full-backup.js', '/tools/content/contract.mjs', '/tools/content/integrity.mjs']) assert(cached.includes(f), 'lipsește din cache: ' + f);
    await ctx.setOffline(true);
    await page.reload(); await page.waitForFunction(() => document.querySelector('main h1'), null, { timeout: 15000 });
    await importFile(page, file('p1.json', P1)); assert(/Import reușit/.test(await mainText(page)), 'import offline: ' + (await mainText(page)).slice(0, 300));
    await importFile(page, file('bad.json', { ...P1, pack: { ...P1.pack, channel: 'authoring' } })); assert(/authoring/.test(await mainText(page)), 'respingere offline');
    await page.close(); page = await open(ctx, server.url); await go(page, 'library'); assert((await mainText(page)).includes('Lecție de test'), 'biblioteca lipsește offline');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.setOffline(false); await ctx.close();
  });

  await test('backup complet: export, dispozitiv nou (context gol), restaurare → biblioteca și progresul revin; backup F2 (doar progres) rămâne compatibil', async () => {
    const a = await newContext(), pa = await open(a, server.url);
    await importFile(pa, file('p1.json', P1)); await completeLesson(pa, 'les.test-lesson');
    await importFile(pa, file('v1.json', { version: 1, modules: [{ id: 'm1', title: 'Modul vechi', description: 'D' }], sources: [{ id: 's1', title: 'T', author: 'A', license: 'CC-BY' }], cards: [],
      lessons: [{ id: 'lv1', moduleId: 'm1', title: 'Lecție veche', minutes: 5, sections: [{ heading: 'H', text: 'Text' }], references: [{ sourceId: 's1', locator: 'p. 1' }], questions: [] }] }));
    await go(pa, 'settings'); const full = await download(pa, 'Exportă backup complet'), f2 = await download(pa, 'Exportă backup doar cu progresul');
    const df = JSON.parse(full), d2 = JSON.parse(f2);
    assert(df.backupVersion === 2 && df.library.v2.packs.length === 1 && df.library.v1.lessons.length === 1, 'backup complet incomplet');
    assert(d2.backupVersion === 1 && d2.contents === 'progress' && !d2.library, 'backupul F2 nu mai este progress-only');
    const b = await newContext(), pb = await open(b, server.url); await go(pb, 'library'); assert(!(await mainText(pb)).includes('Lecție de test'), 'dispozitivul nou nu e gol');
    await go(pb, 'settings'); await pb.locator('input[aria-label="Restaurează dintr-un backup"]').setInputFiles(file('full.json', full)); await pb.waitForTimeout(1200);
    assert(pb.dialogs.at(-1).includes('Biblioteca din backup') && pb.dialogs.at(-1).includes('1 pachete v2'), 'confirmare: ' + pb.dialogs.at(-1));
    await go(pb, 'library/trk.test-track'); let t = await mainText(pb); await go(pb, 'library'); t += await mainText(pb);
    assert(t.includes('✓ Lecție de test') && t.includes('Lecție veche'), 'restaurare incompletă: ' + t.slice(0, 300));
    assert(JSON.stringify((await libDump(pb))['v2:library'].packs[0].pack) === JSON.stringify(P1), 'pachetul restaurat diferă');
    const c = await newContext(), pc = await open(c, server.url); await go(pc, 'settings');
    await pc.locator('input[aria-label="Restaurează dintr-un backup"]').setInputFiles(file('f2.json', f2)); await pc.waitForTimeout(1000);
    assert((await progressOf(pc)).completed.length === 1 && !pc.dialogs.at(-1).includes('Biblioteca din backup'), 'backup F2 nu s-a restaurat ca progres');
    for (const p of [pa, pb, pc]) assert(p.errors.length === 0, 'erori: ' + p.errors); await a.close(); await b.close(); await c.close();
  });

  await test('versiunea publicată (gh-pages): progresul din learningapp.library.v1/packs/state apare în aplicație, originalul rămâne neatins', async () => {
    const ctx = await newContext(); const seed = track(await ctx.newPage()); await seed.goto(server.url + 'manifest.webmanifest');
    await seedPacks(seed, Object.entries(fx)); const before = JSON.stringify(await libDump(seed)); await seed.close();
    const page = await open(ctx, server.url);
    const tst = await toast(page); assert(/Progresul a fost mutat/.test(tst) && /note personale/.test(tst), 'notificare: ' + tst);
    await go(page, 'journal'); assert((await mainText(page)).includes('Reflecție din versiunea publicată.'), 'jurnalul publicat lipsește');
    const d = await progressOf(page); assert(d.completed.length === 1 && d.sessions.length === 2 && d.goal === 15 && d.theme === 'aurora', 'date: ' + JSON.stringify(d).slice(0, 200));
    assert(await page.evaluate(() => document.documentElement.dataset.theme) === 'aurora', 'tema');
    const lib = await libDump(page); const b0 = JSON.parse(before); for (const k of ['state', 'learning', 'active']) assert(JSON.stringify(lib[k]) === JSON.stringify(b0[k]), 'înregistrarea publicată «' + k + '» a fost modificată');
    await go(page, 'library'); assert((await mainText(page)).includes('Lecție veche'), 'catalogul v1 publicat nu apare');
    await go(page, 'lesson/lectie-1'); assert(/nu are statut academic verificat/.test(await mainText(page)), 'lipsește avertismentul v1');
    await page.close(); const again = await open(ctx, server.url); assert((await toast(again)) === '', 'migrarea se repetă la redeschidere');
    assert(again.errors.length === 0, 'erori: ' + again.errors); await ctx.close();
  });

  await test('actualizare de la F2 (cache v3): progresul F2 este intact, noul SW (v4) preia controlul, apoi importul și restaurarea merg offline', async () => {
    const oldDir = fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-f2-'));
    execSync(`git archive ${F2_REV} | tar -x -C ${oldDir}`, { cwd: REPO, shell: '/bin/bash' });
    assert(fs.readFileSync(path.join(oldDir, 'sw.js'), 'utf8').includes("'v3'"), 'versiunea F2 neașteptată');
    let srv = await startServer(oldDir); const port = srv.port, origin = srv.url;
    const ctx = await newContext(); let p1 = await open(ctx, origin);
    await p1.evaluate(() => navigator.serviceWorker.ready); await p1.reload(); await p1.waitForTimeout(800);
    await go(p1, 'journal'); await p1.fill('#journal-input', 'REFLECTIE-F2'); await p1.click('button:has-text("Salvează reflecția")'); await p1.waitForTimeout(500);
    await go(p1, 'settings'); await p1.click('button.theme-choice:has-text("Obsidian")'); await p1.waitForTimeout(400);
    const f2Env = (await idbDump(p1)).state.current; await p1.close(); await srv.close();
    srv = await startServer(REPO, port);
    const p2 = await open(ctx, origin); await go(p2, 'journal'); assert((await mainText(p2)).includes('REFLECTIE-F2'), 'progresul F2 lipsește');
    { const now = (await idbDump(p2)).state.current.data; assert(now.version === 3, 'migrarea la versiunea curentă lipsește'); for (const k of ['theme', 'goal', 'journal', 'sessions', 'completed', 'reviews']) assert(JSON.stringify(now[k]) === JSON.stringify(f2Env.data[k]), 'progresul F2 modificat de actualizare: ' + k); }
    await p2.waitForTimeout(1500); await p2.close(); await new Promise(r => setTimeout(r, 2500));
    const p3 = await open(ctx, origin); let keys = [];
    for (let i = 0; i < 20; i++) { keys = await p3.evaluate(() => caches.keys()); if (keys.includes(CUR_CACHE) && !keys.includes('learningapp-shell-v3')) break; await p3.waitForTimeout(500); }
    assert(keys.includes(CUR_CACHE) && !keys.includes('learningapp-shell-v3'), 'noul SW nu este activ: ' + keys);
    await p3.reload(); await p3.waitForTimeout(600); await ctx.setOffline(true); await p3.reload(); await p3.waitForFunction(() => document.querySelector('main h1'), null, { timeout: 15000 });
    await importFile(p3, file('p1.json', P1)); assert(/Import reușit/.test(await mainText(p3)), 'import offline după actualizare: ' + (await mainText(p3)).slice(0, 300));
    await go(p3, 'journal'); assert((await mainText(p3)).includes('REFLECTIE-F2'), 'progresul F2 lipsește offline');
    assert(p3.errors.length === 0, 'erori: ' + p3.errors);
    await ctx.setOffline(false); await ctx.close(); await srv.close(); fs.rmSync(oldDir, { recursive: true, force: true });
  });

  await browser.close(); await server.close(); fs.rmSync(TMP, { recursive: true, force: true });
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} teste de browser trecute` + (failed ? `, ${failed} EȘUATE` : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('EROARE în rularea suitei:', e); process.exit(2); });
