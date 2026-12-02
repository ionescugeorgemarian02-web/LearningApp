// F4 browser tests (Astăzi, session, diagnostic, module unlocking, offline): real Chromium, real IndexedDB, real Service Worker.
// Phone viewport EMULATED (Pixel 7), not a real device. Synthetic content only. Run: node tests/e2e/phase4.e2e.cjs
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { chromium, devices } = require('playwright');
const { startServer } = require('./server.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const CUR_CACHE = 'learningapp-shell-' + /CACHE=PREFIX\+'(v\d+)'/.exec(fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8'))[1];
const PROGRESS_DB = 'learningapp.progress.v1';
const results = []; let browser, server, TMP;
const pass = n => { results.push([true, n]); console.log('PASS ' + n); };
const fail = (n, e) => { results.push([false, n]); console.log('FAIL ' + n + '\n     ' + String(e?.message || e).split('\n').join('\n     ')); };
const assert = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) { try { await fn(); pass(name); } catch (e) { fail(name, e); } }

async function newContext(opts = {}) { return browser.newContext({ ...devices['Pixel 7'], ...opts }); }
function track(page) {
  page.errors = [];
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());
  return page;
}
async function open(ctx, url) {
  const page = track(await ctx.newPage()); await page.goto(url);
  await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('main').textContent.includes('Se încarcă') && document.querySelector('main h1,main h2'), null, { timeout: 15000 });
  await page.waitForFunction(() => !document.querySelector('main').textContent.includes('Verificăm conținutul'), null, { timeout: 15000 }).catch(() => {});
  return page;
}
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(500); };
const mainText = page => page.evaluate(() => document.querySelector('main').textContent);
const progressOf = page => page.evaluate(async db => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open(db); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const v = await new Promise(r => { const q = d.transaction('state').objectStore('state').get('current'); q.onsuccess = () => r(q.result); });
  d.close(); return v?.data;
}, PROGRESS_DB);
const file = (name, obj) => { const f = path.join(TMP, name); fs.writeFileSync(f, typeof obj === 'string' ? obj : JSON.stringify(obj)); return f; };
async function importFile(page, f) { await go(page, 'settings'); await page.locator('input[aria-label="Import pachet v2 sau catalog v1"]').setInputFiles(f); await page.waitForTimeout(900); }
async function restore(page, f) { await go(page, 'settings'); await page.locator('input[aria-label="Restaurează dintr-un backup"]').setInputFiles(f); await page.waitForTimeout(1500); }
const today = async page => { await go(page, 'today'); await page.waitForFunction(() => !document.querySelector('main').textContent.includes('Se pregătește'), null, { timeout: 5000 }); await page.waitForTimeout(200); };
const nextCard = page => page.locator('.today-next');
async function noOverflow(page) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth, small: [...document.querySelectorAll('main .btn')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.textContent) }));
  assert(r.sw <= r.w, `overflow orizontal: ${r.sw} > ${r.w}`); assert(!r.small.length, 'butoane sub 44 px: ' + r.small);
}
// Answers the visible exercise of the «next» card (the first option is chosen by its label).
async function answerNext(page, label) {
  const ex = nextCard(page).locator('.exercise'); await ex.locator(`label:has-text("${label}")`).first().click();
  await ex.locator('button:has-text("Verifică")').click(); await page.waitForTimeout(500);
}

(async () => {
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-4-'));
  const H = await import(pathToFileURL(path.join(REPO, 'tests/helpers/library-fixtures.js')).href);
  const B = await import(pathToFileURL(path.join(REPO, 'backup.js')).href);
  const C = await import(pathToFileURL(path.join(REPO, 'core.js')).href);
  const PACK = H.packEngine();
  server = await startServer(process.env.APP_ROOT || REPO); browser = await chromium.launch();

  await test('Astăzi cu biblioteca goală: explică lipsa conținutului, fără lecții fictive', async () => {
    const ctx = await newContext(), page = await open(ctx, server.url); await today(page);
    const t = await mainText(page);
    assert(/Instalează biblioteca/.test(t) && /Fișierul bibliotecii/.test(t), 'traseul de instalare lipsește: ' + t.slice(0, 300));
    assert(!(await page.locator('.exercise').count()), 'exerciții afișate fără bibliotecă');
    assert(((await progressOf(page))?.dailyPlan ?? null) === null, 'plan salvat pentru o bibliotecă goală');
    await noOverflow(page); assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  let ctxMain, page;
  await test('Astăzi: sesiune generată din catalogul real, salvată; motiv, competență și timp estimat afișate', async () => {
    ctxMain = await newContext(); page = await open(ctxMain, server.url);
    await importFile(page, file('engine.json', PACK)); await go(page, 'home');
    assert(/Sesiunea de azi/.test(await mainText(page)) && await page.evaluate(() => location.hash) === '#today', 'ruta veche Acasă nu duce la Astăzi');
    await today(page);
    const p = await progressOf(page); assert(p.version === 3 && p.dailyPlan && p.dailyPlan.entries.length > 1, 'plan nesalvat: ' + JSON.stringify(p?.dailyPlan).slice(0, 200));
    assert(p.dailyPlan.entries[0].kind === 'lesson' && p.dailyPlan.entries[0].refId === 'les.test-lesson', 'prima activitate trebuie să fie lecția nouă');
    assert(!p.dailyPlan.entries.some(e => e.refId === 'les.test-advanced' || e.refId.startsWith('itm.adv')), 'conținutul modulului blocat a intrat în sesiune');
    const t = await mainText(page);
    for (const re of [/URMEAZĂ · LECȚIE NOUĂ/, /De ce: Lecție nouă din modulul/, /Timp estimat ~10 min/, /Progres: 0 din/, /Planul de azi/]) assert(re.test(t), 'lipsește ' + re);
    await go(page, 'progress'); assert(/Modul avansat de test: Exersează până la stăpânire: Competență de test \(Dovezi insuficiente\)/.test(await mainText(page)), 'Progres nu explică blocarea'); await today(page);
    await noOverflow(page); assert(page.errors.length === 0, 'erori: ' + page.errors);
  });

  await test('începerea sesiunii: lecția, apoi răspuns la exercițiu; încercarea se salvează cu revizia; sesiunea continuă', async () => {
    await nextCard(page).locator('a:has-text("Deschide lecția")').click(); await page.waitForTimeout(500);
    await go(page, (await page.evaluate(() => location.hash.slice(1))) + '/pas/final');
    await page.locator('button:has-text("Marchează ca parcursă")').click(); await page.waitForTimeout(500);
    await today(page);
    let t = await mainText(page); assert(/Progres: 1 din/.test(t) && /URMEAZĂ · EXERCIȚIU NOU/.test(t) && /Competență exersată: Competență de test/.test(t), 'după lecție: ' + t.slice(0, 400));
    const before = (await progressOf(page)).attempts.length;
    await answerNext(page, 'Varianta A');
    const p = await progressOf(page), a = p.attempts.at(-1);
    assert(p.attempts.length === before + 1 && a.itemId === 'itm.test-single' && a.itemRev === 1 && a.lessonId === 'les.test-lesson' && a.lessonRev === 1 && a.result === 'correct', 'încercare: ' + JSON.stringify(a));
    assert(/Corect/.test(await nextCard(page).innerText()), 'feedback lipsă după răspuns');
    await nextCard(page).locator('button:has-text("Continuă sesiunea")').click(); await page.waitForTimeout(500);
    t = await mainText(page); const nextTitle = await nextCard(page).locator('h2').first().innerText();
    assert(/Progres: 2 din/.test(t) && nextTitle !== 'Întrebare de test?', 'sesiunea nu a avansat: ' + nextTitle);
    await noOverflow(page); assert(page.errors.length === 0, 'erori: ' + page.errors);
  });

  await test('întrerupere și reluare: după redeschidere, același plan și același progres; nicio încercare dublată', async () => {
    const plan = (await progressOf(page)).dailyPlan, n = (await progressOf(page)).attempts.length;
    await page.close(); page = await open(ctxMain, server.url); await today(page);
    const p = await progressOf(page);
    assert(JSON.stringify(p.dailyPlan) === JSON.stringify(plan), 'planul s-a schimbat după reluare'); assert(p.attempts.length === n, 'încercări dublate');
    assert(/Progres: 2 din/.test(await mainText(page)), 'progresul nu s-a păstrat');
    assert(page.errors.length === 0, 'erori: ' + page.errors);
  });

  await test('diagnostic: fără feedback intermediar, încercări legate de diagnostic, reluabil, raport la final', async () => {
    await go(page, 'diagnostic/mod.test-module');
    assert(/nu deblochează module/.test(await mainText(page)), 'explicația lipsește');
    await page.locator('button:has-text("Începe diagnosticul")').click(); await page.waitForTimeout(500);
    const ex = page.locator('.exercise'); await ex.locator('label:has-text("Răspunsul greșit")').click(); await ex.locator('button:has-text("Verifică")').click(); await page.waitForTimeout(500);
    const visible = await page.evaluate(() => [...document.querySelectorAll('main .feedback')].filter(n => !n.hidden).map(n => n.innerText).join(' '));
    assert(/Răspuns înregistrat/.test(visible) && !/Corect|De revizuit|Explicație/.test(visible), 'feedback afișat în diagnostic: ' + visible);
    await page.reload(); await page.waitForTimeout(800); await go(page, 'diagnostic/mod.test-module');
    assert(/Răspunsuri înregistrate: 1 din 2/.test(await mainText(page)), 'diagnosticul nu se reia de unde a rămas');
    await page.locator('.exercise label:has-text("Răspunsul corect")').click(); await page.locator('.exercise button:has-text("Verifică")').click(); await page.waitForTimeout(400);
    await page.locator('button:has-text("Următoarea întrebare")').click(); await page.waitForTimeout(400);
    await page.locator('button:has-text("Finalizează și vezi raportul")').click(); await page.waitForTimeout(500);
    const t = await mainText(page);
    assert(/Raportul diagnosticului/.test(t) && /Răspunsuri corecte: 1 din 2/.test(t) && /Competență de test: 1 din 2 corecte \(50%\)/.test(t) && /Lecții de recuperare/.test(t) && /recomandat: cel puțin 8/.test(t), 'raport: ' + t.slice(0, 600));
    const p = await progressOf(page), d = p.diagnostics[0];
    assert(p.diagnostics.length === 1 && d.finishedAt && d.attemptIds.length === 2 && d.attemptIds.every(id => p.attempts.some(a => a.id === id && a.lessonId === null)), 'diagnostic: ' + JSON.stringify(d));
    await noOverflow(page); assert(page.errors.length === 0, 'erori: ' + page.errors);
  });

  await test('deblocarea unui modul: blocat cu explicație; după dovezi de stăpânire (restaurate din backup) se deblochează', async () => {
    await go(page, 'lesson/les.test-advanced');
    assert(/Lecția nu este încă disponibilă/.test(await mainText(page)), 'lecția din modulul blocat se deschide');
    await go(page, 'library/trk.test-track'); assert(/🔒 Lecție avansată de test/.test(await mainText(page)), 'biblioteca nu arată blocarea');
    // real evidence history: 6 valid auto-graded answers over two days (2 delayed retrievals, 1 transfer), all correct
    const at = d => new Date(Date.now() - d * 86400000).toISOString();
    const mk = (id, itemId, type, d, response) => ({ id, itemId, itemRev: 1, lessonId: 'les.test-lesson', lessonRev: 1, packId: PACK.pack.id, type, at: at(d), result: 'correct', score: 1, response });
    const cur = await progressOf(page);
    const attempts = [...cur.attempts, mk('e2e-1', 'itm.test-single', 'single-choice', 5, { selected: ['a'] }), mk('e2e-2', 'itm.test-multi', 'multi-choice', 5, { selected: ['a', 'c'] }), mk('e2e-3', 'itm.tr-1', 'single-choice', 5, { selected: ['a'] }),
      mk('e2e-4', 'itm.test-cloze', 'cloze', 5, { answers: ['Târgoviște', 'Iași'] }), mk('e2e-5', 'itm.test-single', 'single-choice', 3, { selected: ['a'] }), mk('e2e-6', 'itm.test-multi', 'multi-choice', 3, { selected: ['a', 'c'] })];
    const state = C.validateState({ ...cur, attempts, dailyPlan: null });
    await restore(page, file('evidence.json', await B.buildBackup(state)));
    await go(page, 'progress'); const pt = await mainText(page);
    assert(/Competență de test — Stăpânit/.test(pt) && /Competență avansată de test — Dovezi insuficiente/.test(pt), 'stăpânire: ' + pt.slice(0, 900));
    await go(page, 'lesson/les.test-advanced/integral'); assert(!/nu este încă disponibilă/.test(await mainText(page)) && await page.locator('.exercise').count() === 2, 'modulul nu s-a deblocat');
    await today(page); const p = await progressOf(page);
    assert(p.dailyPlan.entries.some(e => e.refId === 'les.test-advanced'), 'sesiunea nu include modulul deblocat');
    await go(page, 'progress'); assert(/🔓 Modul avansat de test: Deblocat/.test(await mainText(page)), 'explicația deblocării lipsește');
    assert(page.errors.length === 0, 'erori: ' + page.errors);
  });

  await test('offline: după prima încărcare, Astăzi și modulele F4 funcționează fără rețea', async () => {
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 10000 }).catch(() => {});
    if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) { await page.reload(); await page.waitForTimeout(1000); }
    const cached = await page.evaluate(async c => (await (await caches.open(c)).keys()).map(r => new URL(r.url).pathname), CUR_CACHE);
    for (const f of ['scheduler.js', 'mastery.js', 'session.js', 'diagnostic.js', 'today-ui.js']) assert(cached.some(p => p.endsWith('/' + f)), f + ' lipsește din cache-ul offline');
    await ctxMain.setOffline(true);
    await page.reload(); await page.waitForTimeout(1200); await today(page);
    const t = await mainText(page); assert(/Sesiunea de azi/.test(t) && /Planul de azi/.test(t), 'Astăzi nu funcționează offline: ' + t.slice(0, 300));
    await ctxMain.setOffline(false);
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctxMain.close();
  });

  await browser.close(); await server.close(); fs.rmSync(TMP, { recursive: true, force: true });
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} teste de browser trecute` + (failed ? `, ${failed} EȘUATE` : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('EROARE în rularea suitei:', e); process.exit(2); });
