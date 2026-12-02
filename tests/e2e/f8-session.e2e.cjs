// F8 browser tests: one-step installation of the library published with the app, the daily session that returns
// automatically from a lesson, skipping, training by chosen sections (one exercise per screen, result at the end, resume),
// progress per section, the complete source registry, offline. Real Chromium, IndexedDB and Service Worker; phone EMULATED
// (Pixel 7), not a real device. Run: node tests/e2e/f8-session.e2e.cjs
const path = require('node:path');
const fs = require('node:fs');
const { chromium, devices } = require('playwright');
const { startServer } = require('./server.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const CUR_CACHE = 'learningapp-shell-' + /CACHE=PREFIX\+'(v\d+)'/.exec(fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8'))[1];
const os = require('node:os');
const { pathToFileURL } = require('node:url');
let BUNDLE, BUNDLE_FILE;
const results = []; let browser, server;
const pass = n => { results.push([true, n]); console.log('PASS ' + n); };
const fail = (n, e) => { results.push([false, n]); console.log('FAIL ' + n + '\n     ' + String(e?.message || e).split('\n').join('\n     ')); };
const assert = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) { try { await fn(); pass(name); } catch (e) { fail(name, e); } }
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
  return page;
}
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(600); };
const mainText = page => page.evaluate(() => document.querySelector('main').textContent);
const progressOf = page => page.evaluate(async () => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open('learningapp.progress.v1'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const v = await new Promise(r => { const q = d.transaction('state').objectStore('state').get('current'); q.onsuccess = () => r(q.result); });
  d.close(); return v?.data;
});
async function noOverflow(page, where) { const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth })); assert(r.sw <= r.w, `${where}: overflow orizontal ${r.sw} > ${r.w}`); }
// Answers whatever exercise is shown (choice: first option; written: text + self-assessment; others: just «Verifică»).
async function answer(ex) {
  const ta = ex.locator('textarea[aria-label="Răspunsul tău"]');
  if (await ta.count()) {
    await ta.fill('Propun să decidem azi: datele arată două cauze, iar soluția costă puțin.');
    await ex.locator('button:has-text("Compară cu exemplele")').click();
    for (const s of await ex.locator('select').all()) await s.selectOption({ index: 2 });
    await ex.locator('button:has-text("Salvează autoevaluarea")').click(); await ex.page().waitForTimeout(700); return;
  }
  const first = ex.locator('.choices label').first();
  if (await first.count()) await first.click();
  for (const s of await ex.locator('select').all()) await s.selectOption({ index: 1 }).catch(() => {});
  for (const i of await ex.locator('input[type="text"]').all()) await i.fill('x').catch(() => {});
  await ex.locator('button:has-text("Verifică")').click(); await ex.page().waitForTimeout(700);
}

(async () => {
  // the library file the owner keeps (private packs are not published with the app): built from sources, like the builder does
  const BL = await import(pathToFileURL(path.join(REPO, 'tools/content/build-library.mjs')).href);
  const packs = BL.buildAll({ write: false }).results.map(r => r.pack);
  BUNDLE = { packs: packs.map(p => ({ title: p.pack.title })) };
  BUNDLE_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-f8-')), 'learningapp-biblioteca.json');
  fs.writeFileSync(BUNDLE_FILE, JSON.stringify({ format: 'learningapp.library-bundle', packs }));
  server = await startServer(REPO); browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }), URL = server.url + 'index.html';
  let page = await open(ctx, URL);

  await test('instalare dintr-un pas: cardul spune onest ce instalezi, cere numele, instalează toate volumele și duce la Astăzi', async () => {
    await page.waitForSelector('.bundle-card', { timeout: 15000 });
    const card = page.locator('.bundle-card').first(), t = await card.innerText();
    assert(/Instalează biblioteca/.test(t) && await page.evaluate(() => location.hash) === '', 'Astăzi nu e ecranul implicit sau cardul lipsește: ' + t.slice(0, 120));
    assert(/model AI/.test(t) && /fără recenzie academică independentă/.test(t) && /nu au fost citite integral/.test(t), 'cardul nu spune ce este materialul');
    assert(/nu sunt publicate pe site/.test(t), 'cardul nu explică de ce biblioteca vine din fișier');
    await card.locator('input[aria-label="Fișierul bibliotecii"]').setInputFiles(BUNDLE_FILE); await page.waitForTimeout(700);
    assert(await page.locator('.bundle-card').count() === 1, 'fără nume nu trebuie să instaleze');
    await card.locator('input[aria-label="Numele tău pentru instalare"]').fill('Proprietar Test');
    await card.locator('input[aria-label="Fișierul bibliotecii"]').setInputFiles(BUNDLE_FILE);
    await page.waitForFunction(() => location.hash === '#today' && !document.querySelector('.bundle-card'), null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    await go(page, 'library');
    const lt = await mainText(page);
    for (const p of BUNDLE.packs) assert(lt.toLocaleUpperCase('ro').includes(p.title.split(' — ')[0].toLocaleUpperCase('ro')), 'volum lipsă în bibliotecă: ' + p.title);
    assert(!(await page.locator('.bundle-card').count()), 'cardul de instalare apare după instalare');
    await noOverflow(page, 'bibliotecă');
  });

  await test('Astăzi: lecția se deschide în modul sesiune și, după „Marchează ca parcursă”, revine automat la următoarea activitate', async () => {
    await go(page, 'today'); await page.waitForTimeout(800);
    let t = await mainText(page); assert(/URMEAZĂ · LECȚIE NOUĂ/.test(t), 'prima activitate nu este o lecție: ' + t.slice(0, 300));
    await page.locator('.today-next a:has-text("Deschide lecția")').click(); await page.waitForTimeout(700);
    assert(/\/sesiune$/.test(await page.evaluate(() => location.hash)), 'lecția nu e deschisă în modul sesiune');
    assert(/SESIUNEA DE AZI/.test(await mainText(page)), 'lipsește bannerul sesiunii');
    await page.locator('a:has-text("Începe lecția")').click(); await page.waitForTimeout(600);
    assert(/\/sesiune\/pas\/0$/.test(await page.evaluate(() => location.hash)), 'modul sesiune nu se păstrează în etape');
    await go(page, (await page.evaluate(() => location.hash.slice(1))).replace(/pas\/0$/, 'pas/final'));
    await page.locator('button:has-text("Marchează ca parcursă și continuă sesiunea")').click(); await page.waitForTimeout(1200);
    assert(await page.evaluate(() => location.hash) === '#today', 'nu s-a întors la Astăzi');
    t = await mainText(page); assert(/Progres: 1 din/.test(t), 'progresul sesiunii nu a crescut');
    await noOverflow(page, 'astăzi');
  });

  await test('Astăzi: o activitate sărită trece la următoarea și poate fi reluată', async () => {
    const before = await page.locator('.today-next h2').first().innerText();
    await page.locator('.today-next button:has-text("Sari peste această activitate")').click(); await page.waitForTimeout(800);
    const after = await page.locator('.today-next h2').first().innerText().catch(() => '');
    assert(after !== before, 'activitatea nu a fost sărită');
    assert(/Sărite azi: 1/.test(await mainText(page)), 'activitatea sărită nu e afișată');
    await page.locator('button:has-text("Reia activitățile sărite")').first().click(); await page.waitForTimeout(800);
    assert(await page.locator('.today-next h2').first().innerText() === before, 'activitatea sărită nu a revenit');
  });

  await test('antrenament pe secțiuni: alegi două capitole, exercițiile vin pe rând, rezultatul apare la final', async () => {
    await go(page, 'practice/sesiune');
    assert(/Sesiune pe secțiuni/.test(await mainText(page)), 'ecranul de alegere lipsește');
    await page.locator('details.volume-pick').nth(0).evaluate(d => { d.open = true; });
    await page.locator('details.volume-pick').nth(1).evaluate(d => { d.open = true; });
    assert(await page.locator('input[value="mod.v1-c2-mecanisme"]').isDisabled(), 'un capitol blocat se poate bifa');
    await page.locator('input[value="mod.v1-c1-fundamente"]').check(); await page.locator('input[value="mod.v2-c1-fundamente"]').check();
    await page.locator('select[aria-label="Numărul de exerciții"]').selectOption('10');
    await page.locator('button:has-text("Începe sesiunea")').click(); await page.waitForTimeout(900);
    let t = await mainText(page); assert(/EXERCIȚIUL 1 DIN 10/.test(t), 'seria nu a pornit: ' + t.slice(0, 200));
    const n0 = (await progressOf(page)).attempts.length;
    await answer(page.locator('.exercise').first());
    assert((await progressOf(page)).attempts.length === n0 + 1, 'răspunsul nu s-a salvat');
    await page.locator('button:has-text("Următorul exercițiu →")').click(); await page.waitForTimeout(700);
    assert(/EXERCIȚIUL 2 DIN 10/.test(await mainText(page)), 'nu a trecut automat la exercițiul 2');
    const id2 = await page.locator('.exercise').first().getAttribute('data-item-id');
    // resume after closing the app
    await page.close(); page = await open(ctx, URL); await go(page, 'practice/serie/sectiuni');
    assert(/EXERCIȚIUL 2 DIN 10/.test(await mainText(page)) && await page.locator('.exercise').first().getAttribute('data-item-id') === id2, 'seria nu s-a reluat din același loc');
    await answer(page.locator('.exercise').first());
    await page.locator('button:has-text("Oprește și vezi rezultatul")').click(); await page.waitForTimeout(700);
    t = await mainText(page);
    assert(/SESIUNE ÎNCHEIATĂ/.test(t) && /Ai răspuns la 2 din 10 exerciții/.test(t), 'rezultatul nu numără corect: ' + t.slice(0, 300));
    assert(/Pe secțiuni/.test(t) && /Capitolul 1 · Fundamente/.test(t), 'rezultatul pe secțiuni lipsește');
    await noOverflow(page, 'rezultat serie');
  });

  await test('Antrenament: modurile vechi rulează tot câte un exercițiu pe ecran (transfer)', async () => {
    await go(page, 'practice/transfer');
    const m = /EXERCIȚIUL 1 DIN (\d+)/.exec(await mainText(page));
    assert(m && Number(m[1]) >= 5, 'seria de transfer nu a pornit');
    assert(await page.locator('.exercise').count() === 1, 'mai multe exerciții pe același ecran');
  });

  await test('Progres: progres pe secțiuni din răspunsurile salvate; registrul complet de surse în bibliotecă', async () => {
    await go(page, 'progress');
    const t = await mainText(page); assert(/Progres pe secțiuni/.test(t) && /exerciții încercate/.test(t), 'progresul pe secțiuni lipsește');
    await go(page, 'sources');
    await page.locator('details.registry').evaluate(d => { d.open = true; }); await page.waitForTimeout(1200);
    const r = await page.locator('details.registry').innerText();
    assert(/în pachet: consultat și folosit \(\d{3}\)/.test(r) && /inventariat din Drive, neconsultat \(34\)/.test(r), 'registrul nu arată toate sursele: ' + r.slice(0, 300));
  });

  await test('offline: după reîncărcare fără rețea, Astăzi și antrenamentul pe secțiuni funcționează (' + CUR_CACHE + ')', async () => {
    await page.waitForFunction(c => caches.keys().then(k => k.includes(c)), CUR_CACHE, { timeout: 15000 });
    await ctx.setOffline(true); await page.reload(); await page.waitForTimeout(1500);
    await go(page, 'today'); assert(/Sesiunea de azi/.test(await mainText(page)), 'Astăzi offline');
    await go(page, 'practice/sesiune'); assert(/Sesiune pe secțiuni/.test(await mainText(page)), 'alegerea secțiunilor offline');
    await ctx.setOffline(false);
  });

  await test('fără erori de consolă', async () => { assert(!page.errors.length, page.errors.join('\n')); });

  await browser.close(); await server.close();
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} scenarii F8 trecute`);
  process.exit(failed ? 1 : 0);
})().catch(async e => { console.error(e); try { await browser?.close(); await server?.close(); } catch {} process.exit(1); });
