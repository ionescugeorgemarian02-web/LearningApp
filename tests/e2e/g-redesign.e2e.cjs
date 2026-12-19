// G browser tests (updated in stage H to four destinations: Astăzi, Învață, Echipa, Progres): routing, guided lessons, one access policy, evaluations in Progress, phone and
// desktop layouts. Real Chromium, IndexedDB and Service Worker; the phone is EMULATED (Pixel 7), not a real device.
// Run: node tests/e2e/g-redesign.e2e.cjs
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { chromium, devices } = require('playwright');
const { startServer } = require('./server.cjs');

const REPO = path.resolve(__dirname, '..', '..');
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
  await page.waitForFunction(() => document.querySelector('main h1,main h2') && !document.querySelector('main').textContent.includes('Se încarcă'), null, { timeout: 15000 });
  return page;
}
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(500); };
const hash = page => page.evaluate(() => location.hash);
const mainText = page => page.evaluate(() => document.querySelector('main').textContent);
const current = (page, nav) => page.evaluate(id => document.querySelector(`#${id} [aria-current=page]`)?.textContent ?? null, nav);
const progressOf = page => page.evaluate(async () => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open('learningapp.progress.v1'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const v = await new Promise(r => { const q = d.transaction('state').objectStore('state').get('current'); q.onsuccess = () => r(q.result); });
  d.close(); return v?.data;
});
async function noOverflow(page, where) { const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth })); assert(r.sw <= r.w, `${where}: overflow orizontal ${r.sw} > ${r.w}`); }

(async () => {
  const BL = await import(pathToFileURL(path.join(REPO, 'tools/content/build-library.mjs')).href);
  const packs = BL.buildAll({ write: false }).results.map(r => r.pack);
  const FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-g-')), 'learningapp-biblioteca.json');
  fs.writeFileSync(FILE, JSON.stringify({ format: 'learningapp.library-bundle', packs }));
  server = await startServer(REPO); browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }), URL = server.url + 'index.html';
  let page = await open(ctx, URL);

  await test('Astăzi se deschide implicit; meniul are exact patru destinații cu etichete; Setările sunt în bara de sus', async () => {
    assert(/^Astăzi/.test((await page.locator('main .heading .eyebrow').first().innerText()).trim().replace(/ASTĂZI/, 'Astăzi')) && await current(page, 'mobile-nav') === 'Astăzi', 'ecranul implicit nu este Astăzi');
    const labels = await page.locator('#mobile-nav .nav-item').allInnerTexts();
    assert(JSON.stringify(labels.map(s => s.trim())) === JSON.stringify(['Astăzi', 'Învață', 'Echipa', 'Progres']), 'meniu: ' + labels);
    assert(await current(page, 'mobile-nav') === 'Astăzi', 'meniul activ');
    const heights = await page.locator('#mobile-nav .nav-item').evaluateAll(n => n.map(x => x.getBoundingClientRect().height));
    assert(heights.every(h => h >= 44), 'ținte tactile sub 44 px: ' + heights);
    const fs = await page.locator('#mobile-nav .nav-item span').first().evaluate(n => parseFloat(getComputedStyle(n).fontSize));
    assert(fs >= 12, 'eticheta barei sub 12 px: ' + fs);
    await page.locator('#settings-link').click(); await page.waitForTimeout(500);
    assert(await hash(page) === '#settings' && /Setări/.test(await page.locator('main h1').innerText()), 'Setările nu se deschid din bara de sus');
    assert(await current(page, 'mobile-nav') === null, 'Setările nu trebuie să evidențieze o destinație');
    await page.locator('input[aria-label="Numele tău pentru instalare"]').fill('Proprietar Test');
    await page.locator('input[aria-label="Fișierul bibliotecii"]').setInputFiles(FILE);
    await page.waitForFunction(() => location.hash === '#today' && document.querySelector('.today-next'), null, { timeout: 40000 });
  });

  await test('rutele vechi sunt aliasuri; rutele secundare evidențiază destinația lor; logo-ul duce la Astăzi; înapoi/înainte', async () => {
    for (const [from, to] of [['home', '#today'], ['train', '#practice'], ['articulation', '#elocventa']]) { await go(page, from); assert(await hash(page) === to, from + ' → ' + await hash(page)); }
    for (const [r, nav] of [['lesson/les.v1-memory-limits', 'Învață'], ['lesson/les.v1-memory-limits/sesiune', 'Astăzi'], ['practice/fise', 'Învață'], ['cards', 'Învață'], ['focus', 'Învață'], ['journal', 'Progres'], ['progress/evaluari', 'Progres'], ['elocventa/vocabular', 'Învață'], ['sources', 'Învață'], ['saved', 'Învață'], ['search/memorie', 'Învață'], ['library', 'Învață'], ['practice', 'Învață'], ['elocventa', 'Învață'], ['invata', 'Învață'], ['echipa', 'Echipa'], ['echipa/import', 'Echipa'], ['ceva-inexistent', 'Astăzi']]) {
      await go(page, r); assert(await current(page, 'mobile-nav') === nav, r + ' evidențiază ' + await current(page, 'mobile-nav'));
    }
    await go(page, 'library'); await go(page, 'library/trk.vol1');
    await page.goBack(); await page.waitForTimeout(500); assert(await hash(page) === '#library', 'înapoi');
    await page.goForward(); await page.waitForTimeout(500); assert(await hash(page) === '#library/trk.vol1', 'înainte');
    await page.locator('.mobile-brand').click(); await page.waitForTimeout(400); assert(await hash(page) === '#today', 'logo');
    for (const r of ['today', 'library', 'library/trk.vol1', 'practice', 'elocventa', 'progress', 'progress/evaluari', 'progress/istoric', 'sources', 'saved', 'settings', 'practice/sesiune']) { await go(page, r); await noOverflow(page, r); }
  });

  await test('lecția ghidată: deschidere, o etapă pe ecran, înapoi fără pierderi, reluare după închidere, finalizare o singură dată', async () => {
    const L = 'les.v1-memory-limits';
    await go(page, 'lesson/' + L);
    let t = await mainText(page);
    assert(/Ce vei putea face/.test(t) && /etape/.test(t) && /Neîncepută/.test(t), 'ecranul de deschidere: ' + t.slice(0, 300));
    assert(!(await page.locator('.exercise').count()), 'deschiderea nu trebuie să arate exerciții');
    await page.locator('a:has-text("Începe lecția")').click(); await page.waitForTimeout(500);
    assert(/Etapa 1 din/.test(await mainText(page)), 'prima etapă');
    const fsz = await page.locator('.lesson-text').first().evaluate(n => parseFloat(getComputedStyle(n).fontSize)); assert(fsz >= 16, 'textul lecției sub 16 px: ' + fsz);
    let guard = 0;
    while (!(await page.locator('.exercise').count()) && guard++ < 10) { await page.locator('.step-nav button:has-text("Continuă →")').click(); await page.waitForTimeout(400); }
    const ex = page.locator('.exercise').first(), itemId = await ex.getAttribute('data-item-id'), stepHash = await hash(page);
    await ex.locator('.choices label').first().click(); await ex.locator('button:has-text("Verifică")').click(); await page.waitForTimeout(600);
    assert(await ex.locator('.feedback p').count() > 0, 'feedback lipsă');
    const n1 = (await progressOf(page)).attempts.filter(a => a.itemId === itemId).length; assert(n1 === 1, 'încercarea nu s-a salvat o dată');
    await ex.locator('button:has-text("Continuă →")').click(); await page.waitForTimeout(500);
    assert(await hash(page) !== stepHash, 'nu a trecut la etapa următoare');
    await page.locator('.step-nav button:has-text("← Înapoi")').click(); await page.waitForTimeout(500);
    assert(await hash(page) === stepHash && /Ai răspuns deja/.test(await mainText(page)), 'înapoi pierde răspunsul');
    assert((await progressOf(page)).attempts.filter(a => a.itemId === itemId).length === 1, 'navigarea a dublat încercarea');
    // interrupt and resume
    await page.close(); page = await open(ctx, URL); await go(page, 'lesson/' + L);
    t = await mainText(page); assert(/Continuă lecția/.test(t) && /În curs: etapa/.test(t), 'reluarea nu arată unde ai rămas: ' + t.slice(0, 300));
    await page.locator('a:has-text("Continuă lecția")').click(); await page.waitForTimeout(500);
    assert(await hash(page) === stepHash, 'reluarea nu duce la etapa reținută: ' + await hash(page));
    await go(page, 'lesson/' + L + '/pas/final');
    assert(/Ai ajuns la finalul lecției/.test(await mainText(page)), 'finalul lecției');
    await page.locator('button:has-text("Marchează ca parcursă")').click(); await page.waitForTimeout(700);
    t = await mainText(page); assert(/Lecție parcursă/.test(t) && /Următoarea lecție/.test(t) && /Înapoi la bibliotecă/.test(t), 'acțiunile de final: ' + t.slice(0, 400));
    assert(!(await page.locator('button:has-text("Marchează ca parcursă")').count()), 'butonul de finalizare rămâne activ');
    assert((await progressOf(page)).completed.filter(c => c.id === L).length === 1, 'lecția înregistrată de mai multe ori');
    await go(page, 'lesson/' + L); assert(/✓ Lecție parcursă/.test(await mainText(page)), 'starea parcursă nu apare la deschidere');
  });

  await test('regula unică de acces: lecție, diagnostic și selector blocate pentru un capitol încă nedeblocat', async () => {
    await go(page, 'lesson/les.v1-retrieval'); assert(/nu este încă disponibilă/.test(await mainText(page)) && !(await page.locator('.exercise').count()), 'lecția din capitolul blocat se deschide');
    await go(page, 'lesson/les.v1-retrieval/pas/3'); assert(!(await page.locator('.exercise').count()), 'o etapă a lecției blocate se deschide direct');
    await go(page, 'diagnostic/mod.v1-c2-mecanisme'); assert(/Diagnosticul nu este disponibil încă/.test(await mainText(page)) && !(await page.locator('button:has-text("Începe diagnosticul")').count()), 'diagnosticul unui capitol blocat pornește');
    await go(page, 'library/trk.vol1'); const t = await mainText(page);
    assert(/🔒 Blocat/.test(t), 'volumul nu arată capitolele blocate');
    assert(!(await page.locator('a[href="#practice/capitol/mod.v1-c2-mecanisme"]').count()), 'recapitularea capitolului blocat este oferită');
    await go(page, 'practice/sesiune'); assert(await page.locator('input[value="mod.v1-c2-mecanisme"]').isDisabled(), 'selectorul permite capitolul blocat');
  });

  await test('diagnostic: fără feedback până la final; rezultatul apare în Progres → Evaluări', async () => {
    await go(page, 'diagnostic/mod.v1-c1-fundamente');
    await page.locator('button:has-text("Începe diagnosticul")').click(); await page.waitForTimeout(500);
    for (let i = 0; i < 12 && await page.locator('.exercise').count(); i++) {
      const ex = page.locator('.exercise').first(); await ex.locator('.choices label').first().click(); await ex.locator('button:has-text("Verifică")').click(); await page.waitForTimeout(400);
      const fb = await ex.evaluate(n => [...n.querySelectorAll('.feedback')].filter(x => !x.hidden && x.offsetParent !== null).map(x => x.innerText).join(' '));
      assert(!/Corect\.|De revizuit/.test(fb) && /Răspuns înregistrat/.test(fb), 'diagnosticul arată feedback înainte de final: ' + fb);
      await ex.locator('button:has-text("Următoarea întrebare")').click(); await page.waitForTimeout(400);
    }
    await page.locator('button:has-text("Finalizează și vezi raportul")').click(); await page.waitForTimeout(600);
    await go(page, 'progress/evaluari'); const t = await mainText(page);
    assert(/Capitolul 1 · Fundamente/.test(t) && /Răspunsuri corecte: \d+ din \d+/.test(t), 'Evaluări nu arată diagnosticul: ' + t.slice(0, 400));
  });

  await test('Antrenament: patru grupuri, fiecare funcție o singură dată; Elocvența are vocabularul; Progres are filele', async () => {
    await go(page, 'practice'); const t = await mainText(page);
    for (const g of ['A · PE CAPITOLE', 'B · PERSONALIZAT', 'C · PRACTICĂ PROFESIONALĂ', 'D · RECAPITULARE']) assert(t.includes(g), 'grup lipsă ' + g);
    const hrefs = await page.locator('main a').evaluateAll(n => n.map(a => a.getAttribute('href')));
    const dup = hrefs.filter((h, i) => hrefs.indexOf(h) !== i); assert(!dup.length, 'funcții duplicate pe ecran: ' + dup);
    await go(page, 'elocventa/vocabular'); assert(/Vocabular activ/.test(await mainText(page)) && await page.locator('main .card h3').count() >= 10, 'vocabular');
    await go(page, 'progress'); const p = await mainText(page);
    assert(/Rezumat/.test(p) && /Evaluări/.test(p) && /Istoric/.test(p) && /Jurnal/.test(p) && /Progres pe secțiuni/.test(p) && /Stăpânirea competențelor/.test(p), 'Progres');
    assert(!/Zile consecutive/.test(p), 'serie gamificată afișată');
  });

  await test('desktop (1280 px): bara laterală cu aceleași patru destinații, fără depășire orizontală', async () => {
    const d = await browser.newContext({ viewport: { width: 1280, height: 860 } }), dp = await open(d, URL);
    const labels = await dp.locator('#desktop-nav .nav-item').allInnerTexts();
    assert(labels.length === 4 && labels[0].trim() === 'Astăzi' && labels[2].trim() === 'Echipa', 'bara laterală: ' + labels);
    assert(await dp.locator('#mobile-nav').evaluate(n => getComputedStyle(n).display) === 'none', 'bara mobilă apare pe desktop');
    for (const r of ['today', 'library', 'practice', 'elocventa', 'progress', 'settings']) { await go(dp, r); await noOverflow(dp, 'desktop ' + r); }
    assert(!dp.errors.length, dp.errors.join('\n')); await d.close();
  });

  await test('fără erori de consolă', async () => { assert(!page.errors.length, page.errors.join('\n')); });

  await browser.close(); await server.close();
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} scenarii G trecute`);
  process.exit(failed ? 1 : 0);
})().catch(async e => { console.error(e); try { await browser?.close(); await server?.close(); } catch {} process.exit(1); });
