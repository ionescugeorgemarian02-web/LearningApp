// F7 browser tests: owner approval of a real library pack, volumes and chapters, book guides, practice, Articulation
// Training, global search, saving ideas, offline. Real Chromium, real IndexedDB, real Service Worker. Phone viewport
// EMULATED (Pixel 7), not a real device. Uses the packs built from content/library/src. Run: node tests/e2e/f7-library.e2e.cjs
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { chromium, devices } = require('playwright');
const { startServer } = require('./server.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const CUR_CACHE = 'learningapp-shell-' + /CACHE=PREFIX\+'(v\d+)'/.exec(fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8'))[1];
const results = []; let browser, server, TMP;
const pass = n => { results.push([true, n]); console.log('PASS ' + n); };
const fail = (n, e) => { results.push([false, n]); console.log('FAIL ' + n + '\n     ' + String(e?.message || e).split('\n').join('\n     ')); };
const assert = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) { try { await fn(); pass(name); } catch (e) { fail(name, e); } }
function track(page) {
  page.errors = []; page.notes = [];
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.errors.push('console: ' + m.text()); });
  page.on('dialog', d => { page.notes.push(d.message()); d.accept(); });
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
const toast = page => page.evaluate(() => document.getElementById('toast').textContent);
const progressOf = page => page.evaluate(async () => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open('learningapp.progress.v1'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const v = await new Promise(r => { const q = d.transaction('state').objectStore('state').get('current'); q.onsuccess = () => r(q.result); });
  d.close(); return v?.data;
});
async function importFile(page, f) { await go(page, 'settings'); await page.locator('input[aria-label="Import pachet v2 sau catalog v1"]').setInputFiles(f); await page.waitForTimeout(900); }
async function approve(page, name, phrase) {
  await page.locator('input[aria-label="Numele tău"]').fill(name);
  await page.locator('input[aria-label="Fraza de confirmare"]').fill(phrase);
  await page.locator('button:has-text("Aprob și importă")').click(); await page.waitForTimeout(1500);
}
async function noOverflow(page, where) {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth }));
  assert(r.sw <= r.w, `${where}: overflow orizontal ${r.sw} > ${r.w}`);
}

(async () => {
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-f7-'));
  const BL = await import(pathToFileURL(path.join(REPO, 'tools/content/build-library.mjs')).href);
  const packs = BL.buildAll({ write: false }).results.map(r => r.pack);
  const fileOf = id => { const f = path.join(TMP, id + '.json'); fs.writeFileSync(f, JSON.stringify(packs.find(p => p.pack.id === id))); return f; };
  const V1 = fileOf('pack.vol1-invatare'), V3 = fileOf('pack.vol3-comunicare');
  server = await startServer(REPO); browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }), URL = server.url + 'index.html';
  let page = await open(ctx, URL);

  await test('pachet în lucru: rezumat onest, fraza greșită nu aprobă nimic, aprobarea corectă importă prin importatorul existent', async () => {
    await importFile(page, V1);
    const t = await mainText(page);
    assert(/Pachet în lucru: aprobarea ta pentru uz personal/.test(t), 'cardul de aprobare lipsește');
    assert(/model AI/.test(t) && /cărți necitite integral/.test(t) && /doar prin rezumat/.test(t), 'rezumatul nu spune ce a fost citit');
    await approve(page, 'Proprietar Test', 'aprob');
    assert(/scrie exact/i.test(await toast(page)), 'lipsă mesaj pentru fraza greșită');
    const before = await progressOf(page); await go(page, 'library');
    assert(!/Volumul I — Învățare/.test(await mainText(page)), 'pachetul a fost importat fără aprobare'); await go(page, 'settings');
    assert(/Pachet în lucru/.test(await mainText(page)), 'cardul de aprobare a dispărut după fraza greșită');
    await approve(page, 'Proprietar Test', 'APROB PENTRU UZ PERSONAL');
    assert(page.notes.some(n => /Pachet: Volumul I/.test(n)), 'confirmarea importului nu a apărut');
    await go(page, 'library');
    assert(/Învățare, memorie și metacogniție/.test(await mainText(page)), 'volumul nu apare în bibliotecă');
    await go(page, 'library/trk.vol1'); const lib = await mainText(page);
    assert(/Capitolul 2 · Mecanisme/.test(lib) && /Ghiduri de carte · Volumul I/.test(lib), 'capitolele lipsesc');
    await go(page, 'sources'); assert(/Cărți \(7\) și lista de achiziție/.test(await mainText(page)), 'lista de cărți lipsește');
    await noOverflow(page, 'bibliotecă');
  });

  await test('ghid de carte: banner, eticheta „aprobat de tine”, salvarea unei idei ca fișă personală (fără dubluri)', async () => {
    await go(page, 'lesson/les.v1-guide-make-it-stick');
    const t = await mainText(page);
    assert(/GHID DE CARTE/.test(t) && /Make It Stick/.test(t), 'banner ghid lipsă');
    assert(/aprobat de tine pentru uz personal/.test(t), 'eticheta de aprobare lipsă');
    assert(/nu a fost citită integral/.test(t), 'avertismentul despre lectură lipsește');
    await go(page, 'lesson/les.v1-guide-make-it-stick/pas/1');
    await page.locator('button:has-text("Salvează ideea ca fișă")').click(); await page.waitForTimeout(700);
    await page.locator('button:has-text("Salvează ideea ca fișă")').click(); await page.waitForTimeout(700);
    const p = await progressOf(page), ideas = Object.keys(p.personalCards).filter(k => k.startsWith('idea-'));
    assert(ideas.length === 1, 'ideea salvată de ' + ideas.length + ' ori');
    await noOverflow(page, 'ghid');
  });

  await test('antrenament: transfer, recapitulare pe capitol, greșelile mele (încercarea se salvează cu lecția ei)', async () => {
    await go(page, 'practice/capitol/mod.v1-c2-mecanisme');
    assert(/nu este deblocat/.test(await mainText(page)) && !(await page.locator('.exercise').count()), 'capitolul blocat nu trebuie să ofere exerciții noi');
    await go(page, 'practice/capitol/mod.v1-c1-fundamente');
    assert(/Recapitulare: Capitolul 1/.test(await mainText(page)), 'recapitularea capitolului lipsește');
    const ex = page.locator('.exercise').first(), id = await ex.getAttribute('data-item-id');
    // answer with the first option (any result is recorded)
    const first = ex.locator('.choices label').first();
    if (await first.count()) { await first.click(); await ex.locator('button:has-text("Verifică")').click(); await page.waitForTimeout(700); }
    const p = await progressOf(page), a = p.attempts.find(x => x.itemId === id);
    assert(a, 'încercarea nu s-a salvat'); assert(a.lessonId && a.lessonRev === 1, 'încercarea nu e legată de lecție');
    if (a.result === 'incorrect') { await go(page, 'practice/greseli'); assert((await page.locator(`.exercise[data-item-id="${id}"]`).count()) === 1, 'greșeala nu apare în „Greșelile mele”'); }
    await go(page, 'practice/transfer');
    const m = /EXERCIȚIUL 1 DIN (\d+)/.exec(await mainText(page)); assert(m && Number(m[1]) >= 5, 'prea puține exerciții de transfer');
    await noOverflow(page, 'antrenament');
  });

  await test('Articulation Training: exercițiul zilei scris, autoevaluare, istoric cu prima variantă', async () => {
    await importFile(page, V3);
    await approve(page, 'Proprietar Test', 'APROB PENTRU UZ PERSONAL');
    await go(page, 'articulation');
    let t = await mainText(page);
    assert(/EXERCIȚIUL ZILEI/i.test(t) && /nu evaluează vocea, pronunția/.test(t) && /Elocvență/.test(t), 'pagina nu se prezintă onest');
    assert(/Traseul în cinci etape/.test(t) && /Claritate/.test(t) && !/Articulation Training/.test(await page.locator('h1').innerText()), 'traseul nu apare');
    const ex = page.locator('.exercise').first();
    await ex.locator('textarea[aria-label="Răspunsul tău"]').fill('Prima mea variantă: propun ideea principală la început.');
    await ex.locator('button:has-text("Compară cu exemplele")').click();
    for (const s of await ex.locator('select').all()) await s.selectOption({ index: 2 });
    await ex.locator('button:has-text("Salvează autoevaluarea")').click(); await page.waitForTimeout(900);
    await go(page, 'library'); await go(page, 'articulation');
    t = await mainText(page);
    assert(/Prima mea variantă: propun ideea principală la început\./.test(t), 'istoricul nu arată varianta scrisă');
    await noOverflow(page, 'articulation');
  });

  await test('vocabular activ și căutare globală (fără diacritice)', async () => {
    await go(page, 'practice/vocabular');
    assert(/a prioritiza/.test(await mainText(page)), 'vocabularul lipsește');
    await go(page, 'search/' + encodeURIComponent('sedinta'));
    const t = await mainText(page);
    assert(/rezultate/.test(t) && !/Niciun rezultat/.test(t), 'căutarea fără diacritice nu găsește');
    await go(page, 'search/' + encodeURIComponent('Make It Stick'));
    assert(/Ghid de carte/.test(await mainText(page)), 'căutarea nu găsește ghidul');
  });

  await test('Astăzi compune o sesiune din conținutul real aprobat', async () => {
    await go(page, 'today'); await page.waitForTimeout(800);
    const t = await mainText(page);
    assert(!/nu există conținut/i.test(t), 'Astăzi nu vede conținutul');
    assert(/Următoarea activitate|Sesiunea de azi|Plan/.test(t), 'sesiunea nu apare');
  });

  await test('offline: după reîncărcare fără rețea, biblioteca, ghidurile și Articulation funcționează din cache (' + CUR_CACHE + ')', async () => {
    await page.waitForFunction(c => caches.keys().then(k => k.includes(c)), CUR_CACHE, { timeout: 15000 });
    const cached = await page.evaluate(async c => { const cache = await caches.open(c); return Promise.all(['./learn.js', './learn-ui.js', './owner-review.js'].map(async f => !!(await cache.match(new URL(f, location.href).href)))); }, CUR_CACHE);
    assert(cached.every(Boolean), 'modulele noi nu sunt în cache: ' + cached);
    await ctx.setOffline(true);
    await page.reload(); await page.waitForTimeout(1500);
    await go(page, 'library'); assert(/VOLUMUL III/i.test(await mainText(page)), 'biblioteca offline nu funcționează');
    await go(page, 'articulation'); assert(/EXERCIȚIUL ZILEI/i.test(await mainText(page)), 'Elocvența offline nu funcționează');
    await ctx.setOffline(false);
  });

  await test('fără erori de consolă', async () => { assert(!page.errors.length, page.errors.join('\n')); });

  await browser.close(); await server.close();
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} scenarii F7 trecute`);
  process.exit(failed ? 1 : 0);
})().catch(async e => { console.error(e); try { await browser?.close(); await server?.close(); } catch {} process.exit(1); });
