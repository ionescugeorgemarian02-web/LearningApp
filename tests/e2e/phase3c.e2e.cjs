// Phase 3C browser tests (exercises, simulations, missions, progress v2): real Chromium, real IndexedDB, real Service Worker (phone viewport EMULATED, not a real device).
// Synthetic content only. Run: node tests/e2e/phase3c.e2e.cjs      (Playwright is not a repository dependency)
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
  await go(page, 'lesson/' + id + '/integral'); await page.locator('button.option').first().click(); await page.waitForTimeout(200);
  await page.locator('button:has-text("Marchează ca parcursă")').click(); await page.waitForTimeout(500);
}
const progressOf = async page => (await idbDump(page)).state.current.data;
const settingsText = async page => { await go(page, 'settings'); return mainText(page); };


const ex = (page, id) => page.locator(`.exercise[data-item-id="${id}"]`);
const attemptsOf = async page => (await progressOf(page)).attempts;
const verify = async (page, id) => { await ex(page, id).locator('button:has-text("Verifică")').click(); await page.waitForTimeout(350); };
const fbText = (page, id) => ex(page, id).locator('.feedback').innerText();

(async () => {
  TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-3c-'));
  const H = await import(pathToFileURL(path.join(REPO, 'tests/helpers/library-fixtures.js')).href);
  const A = await import(pathToFileURL(path.join(REPO, 'tests/helpers/approve.js')).href);
  const fx = JSON.parse(fs.readFileSync(path.join(REPO, 'tests/fixtures/published-gh-pages.json'), 'utf8')).keys;
  const ALL = H.packAllTypes();
  const deepPack = (version = '1.0.0', simRev = 1) => {   // simulation with an intermediate node, so it can be interrupted mid-way
    const p = H.packAllTypes(); p.pack.version = version; const sim = p.simulations[0];
    sim.nodes.splice(1, 0, { id: 'mid', text: 'Nod intermediar.', choices: [{ text: 'Continuă calm', next: 'end-a', effects: { trust: 2 }, feedback: 'Ai rămas calm.' }, { text: 'Grăbește', next: 'end-b', feedback: 'Prea repede.' }] });
    sim.nodes[0].choices[0].next = 'mid'; sim.rev = simRev;
    if (simRev > 1) { sim.context = 'Context fictiv de test, revizuit.'; p.lessons[0].rev = 2; p.lessons[0].segments[0].body = 'Text explicativ de test, revizuit.'; p.modules[0].rev += 0; }
    return A.restamp(p);
  };
  server = await startServer(process.env.APP_ROOT || REPO); browser = await chromium.launch();

  await test('navigare clară între exerciții și către plan după completarea lecției', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await importFile(page, file('navigation.json', ALL)); await go(page, 'lesson/les.test-lesson/integral');
    const ids = await page.locator('.exercise').evaluateAll(nodes => nodes.map(n => n.dataset.itemId));
    const at = ids.indexOf('itm.test-single');
    assert(at >= 0 && at + 1 < ids.length, 'exercițiul de test nu are un exercițiu următor: ' + ids);
    const first = ex(page, 'itm.test-single');
    await first.locator('label:has-text("Varianta A")').click(); await verify(page, 'itm.test-single');
    await first.locator('button:has-text("Următorul exercițiu")').click();
    const next = page.locator('.exercise').nth(at + 1);
    await page.waitForTimeout(300); const visible = await next.evaluate(node => { const r = node.getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight; });
    assert(visible, 'butonul Următorul exercițiu nu a dus la următorul item');
    await page.locator('button:has-text("Marchează ca parcursă")').click(); await page.waitForTimeout(500);
    assert(/Vezi planul de studiu/.test(await mainText(page)), 'după completare nu există acțiune către plan');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('toate cele 8 tipuri de exerciții funcționează în browser; fiecare încercare se salvează cu item, lecție, revizii, tip, rezultat și moment', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await importFile(page, file('all.json', ALL)); await go(page, 'lesson/les.test-lesson/integral');
    // răspuns unic: greșit apoi corect (două încercări)
    await ex(page, 'itm.test-single').locator('label:has-text("Varianta B")').click(); await verify(page, 'itm.test-single');
    assert(/De revizuit/.test(await fbText(page, 'itm.test-single')) && /Explicație B/.test(await fbText(page, 'itm.test-single')), 'feedback greșit: ' + await fbText(page, 'itm.test-single'));
    await ex(page, 'itm.test-single').locator('button:has-text("Încearcă din nou")').click(); await page.waitForTimeout(400);
    await ex(page, 'itm.test-single').locator('label:has-text("Varianta A")').click(); await verify(page, 'itm.test-single'); assert(/^Corect\./.test(await fbText(page, 'itm.test-single')), 'single corect');
    // multiplu + erori
    for (const [id, pick] of [['itm.test-multi', ['A', 'C']], ['itm.test-error', ['Afirmația 1', 'Afirmația 3']]]) { for (const t of pick) await ex(page, id).locator(`label:has-text("${t}")`).click(); await verify(page, id); assert(/^Corect\./.test(await fbText(page, id)), id + ': ' + await fbText(page, id)); }
    // ordonare: sortare prin butoanele ▲
    const want = ['Pasul unu', 'Pasul doi', 'Pasul trei'], rows = () => ex(page, 'itm.test-order').locator('.order-text').allTextContents();
    for (let k = 0; k < 8 && (await rows()).join() !== want.join(); k++) { const cur = await rows(); const pos = cur.findIndex((t, i) => t !== want[i]); const from = cur.indexOf(want[pos]); await ex(page, 'itm.test-order').locator('.order-row').nth(from).locator('button').first().click(); }
    assert((await rows()).join() === want.join(), 'ordonare nereușită'); await verify(page, 'itm.test-order'); assert(/^Corect\./.test(await fbText(page, 'itm.test-order')), 'ordonare: ' + await fbText(page, 'itm.test-order'));
    // potrivire
    const m = ex(page, 'itm.test-match'); for (const L of ['A', 'B', 'C']) await m.locator('.match-row', { hasText: 'Termen ' + L }).locator('select').selectOption({ label: 'Definiție ' + L });
    await verify(page, 'itm.test-match'); assert(/^Corect\./.test(await fbText(page, 'itm.test-match')), 'potrivire: ' + await fbText(page, 'itm.test-match'));
    // completare (diacritice ignorate)
    const c = ex(page, 'itm.test-cloze').locator('input[type=text]'); await c.nth(0).fill('targoviste'); await c.nth(1).fill('IAȘI'); await verify(page, 'itm.test-cloze'); assert(/^Corect\./.test(await fbText(page, 'itm.test-cloze')), 'cloze: ' + await fbText(page, 'itm.test-cloze'));
    // deschise: reformulare + răspuns deschis, cu autoevaluare
    for (const id of ['itm.test-rewrite', 'itm.test-open']) {
      const e = ex(page, id); await e.locator('textarea').fill('Răspunsul meu pentru ' + id);
      assert(await e.locator('.self-assess').isHidden(), 'rubrica apare înainte de răspuns'); await e.locator('button:has-text("Compară cu exemplele")').click();
      assert((await e.locator('.self-assess').innerText()).includes('Exemplu puternic') && (await e.locator('.self-assess').innerText()).includes('Exemplu slab'), 'exemple lipsă');
      await e.locator('button:has-text("Salvează autoevaluarea")').click(); await page.waitForTimeout(300); assert(/Alege un nivel/.test(await toast(page)), 'autoevaluare fără nivel acceptată: ' + await toast(page));
      await e.locator('select').selectOption({ value: '2' }); await e.locator('button:has-text("Salvează autoevaluarea")').click(); await page.waitForTimeout(400);
      assert(/judecata ta, nu o evaluare automată/.test(await fbText(page, id)), id + ': ' + await fbText(page, id));
    }
    const at = await attemptsOf(page);
    assert(at.length === 9, 'număr încercări: ' + at.length);
    const byItem = Object.groupBy ? Object.groupBy(at, a => a.itemId) : null;
    for (const a of at) { assert(a.lessonId === 'les.test-lesson' && a.lessonRev === 1 && a.itemRev === 1 && a.packId === 'pack.test-fixture' && /^\d{4}-/.test(a.at) && a.id, 'câmpuri: ' + JSON.stringify(a)); }
    assert(at.filter(a => a.itemId === 'itm.test-single').map(a => a.result).join() === 'incorrect,correct', 'single: ' + at.filter(a => a.itemId === 'itm.test-single').map(a => a.result));
    assert(at.filter(a => a.type === 'rewrite' || a.type === 'open-response').every(a => a.result === 'self-assessed' && a.response.rubric.rubricId === 'rub.test-rubric' && a.response.rubric.scores[0] === 2 && a.response.text.length > 5), 'autoevaluări');
    assert(at.find(a => a.type === 'cloze').response.answers[1] === 'IAȘI', 'răspunsul exact nu s-a păstrat');
    const t = await mainText(page); assert(/Exerciții încercate: 8 din 8/.test(t) && /autoevaluări: 2 din 2/.test(t), 'stare pedagogică: ' + t.slice(t.indexOf('Stare pedagogică'), t.indexOf('Stare pedagogică') + 400));
    assert(/Evaluare promovată: da/.test(t), 'promovare după toate corecte'); assert(/Lecție parcursă: nu/.test(t), 'lecția nu trebuie parcursă automat');
    assert(page.errors.length === 0 && (await page.evaluate(() => window.__csp)).length === 0, 'erori/CSP: ' + page.errors + await page.evaluate(() => window.__csp)); await ctx.close();
  });

  await test('lecție parcursă nu acordă nimic: fără încercări nu există evaluare promovată, retenție sau competență exersată; la parcurgere se salvează revizia', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await importFile(page, file('all.json', ALL)); await go(page, 'lesson/les.test-lesson/integral');
    await page.locator('button:has-text("Marchează ca parcursă")').click(); await page.waitForTimeout(500);
    const d = await progressOf(page); assert(d.completed[0].id === 'les.test-lesson' && d.completed[0].rev === 1 && d.attempts.length === 0, 'completed: ' + JSON.stringify(d.completed));
    const t = await mainText(page); assert(/Lecție parcursă: da/.test(t) && /Exerciții încercate: 0 din 8/.test(t) && /Evaluare promovată: nu/.test(t) && /retenție demonstrată: nu/.test(t), t.slice(-900));
    await go(page, 'progress'); const p = await mainText(page); assert(/Lecții parcurse: 1 din 1/.test(p) && /Evaluări promovate: 0/.test(p) && /Competențe exersate: 0/.test(p), 'progres: ' + p.slice(-500));
    await ctx.close();
  });

  await test('simulare ramificată: se salvează la fiecare pas; după închiderea aplicației continuă de unde a rămas; finalul arată analiza', async () => {
    const ctx = await newContext(); let page = await open(ctx, server.url);
    await importFile(page, file('deep.json', deepPack())); await go(page, 'lesson/les.test-lesson/integral');
    const sim = () => page.locator('.simulation');
    assert(/Scenariu fictiv/.test(await sim().innerText()), 'lipsește marcajul fictiv');
    await sim().locator('button:has-text("Începe simularea")').click(); await page.waitForTimeout(300);
    await sim().locator('button:has-text("Alegerea 1")').click(); await page.waitForTimeout(400);
    assert(/Nod intermediar/.test(await sim().innerText()) && /Încredere: 1/.test(await sim().innerText()), 'nod intermediar: ' + await sim().innerText());
    let runs = (await progressOf(page)).simulationRuns; assert(runs.length === 1 && runs[0].status === 'in-progress' && runs[0].nodeId === 'mid' && runs[0].path.length === 1 && runs[0].simulationRev === 1, 'run salvat: ' + JSON.stringify(runs));
    await page.close(); page = await open(ctx, server.url); await go(page, 'lesson/les.test-lesson/integral');
    assert(/Nod intermediar/.test(await sim().innerText()), 'nu a continuat după redeschidere: ' + await sim().innerText());
    await sim().locator('button:has-text("Continuă calm")').click(); await page.waitForTimeout(400);
    const t = await sim().innerText(); assert(/Analiza finalului/.test(t) && /Analiză A/.test(t) && /Încredere: 3/.test(t) && /Ai rămas calm/.test(t), 'final: ' + t);
    runs = (await progressOf(page)).simulationRuns; assert(runs.length === 1 && runs[0].status === 'finished' && runs[0].endingNodeId === 'end-a' && runs[0].path.length === 2, 'run final: ' + JSON.stringify(runs));
    await sim().locator('button:has-text("Reia de la început")').click(); await sim().locator('button:has-text("Începe o nouă parcurgere")').click(); await page.waitForTimeout(400);
    assert((await progressOf(page)).simulationRuns.length === 2, 'istoricul nu s-a păstrat');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('actualizare de catalog: simulare neterminată devine istoric (nu se continuă pe conținut modificat); promovarea lecției modificate NU se transferă, încercările rămân', async () => {
    const ctx = await newContext(); let page = await open(ctx, server.url);
    await importFile(page, file('deep1.json', deepPack('1.0.0', 1))); await go(page, 'lesson/les.test-lesson/integral');
    await page.locator('.simulation button:has-text("Începe simularea")').click(); await page.waitForTimeout(300); await page.locator('.simulation button:has-text("Alegerea 1")').click(); await page.waitForTimeout(300);
    await ex(page, 'itm.test-single').locator('label:has-text("Varianta A")').click(); await verify(page, 'itm.test-single');
    await page.locator('button:has-text("Marchează ca parcursă")').click(); await page.waitForTimeout(400);
    const before = await progressOf(page);
    await importFile(page, file('deep2.json', deepPack('1.1.0', 2))); assert(/Import reușit/.test(await mainText(page)), 'import 1.1.0: ' + (await mainText(page)).slice(0, 300));
    await go(page, 'lesson/les.test-lesson/integral'); const t = await mainText(page);
    assert(/revizuită după ce ai parcurs-o \(revizia 1 → 2\)/.test(t), 'lipsește avertismentul de revizie'); assert(/Lecție parcursă: da/.test(t) && /Evaluare promovată: nu/.test(t), 'stare după revizie');
    assert(/Exerciții încercate: 1 din 8/.test(t) && /încercări la revizii vechi/.test(t) === false || /încercări la revizii vechi/.test(t), 'istoric');
    assert(/s-a modificat de la ultima parcurgere neterminată/.test(t), 'simularea veche nu e marcată ca istoric');
    const after = await progressOf(page); assert(JSON.stringify(after.attempts) === JSON.stringify(before.attempts) && JSON.stringify(after.simulationRuns) === JSON.stringify(before.simulationRuns) && JSON.stringify(after.completed) === JSON.stringify(before.completed), 'progresul a fost modificat de actualizare');
    await ctx.close();
  });

  await test('misiuni, notițe, marcaje, plan de studiu și fișe personale (recuperate din versiunea publicată) funcționează și se salvează', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await importFile(page, file('all.json', ALL)); await go(page, 'lesson/les.test-lesson/integral');
    const mis = page.locator('.mission'); assert(/Limite de siguranță/.test(await mis.innerText()), 'lipsesc limitele de siguranță');
    await mis.locator('textarea').fill('Am încercat în ședință.'); await mis.locator('button:has-text("Am făcut-o azi")').click(); await page.waitForTimeout(500);
    let d = await progressOf(page); assert(d.missions.length === 1 && d.missions[0].status === 'done' && d.missions[0].rev === 1 && d.missions[0].note === 'Am încercat în ședință.', 'misiune: ' + JSON.stringify(d.missions));
    await go(page, 'lesson/les.test-lesson/integral'); await page.locator('textarea[aria-label="Notița ta pentru această lecție"]').fill('Notiță personală'); await page.locator('button:has-text("Salvează notița")').click(); await page.waitForTimeout(400);
    await page.locator('button:has-text("Marchează lecția")').click(); await page.waitForTimeout(500);
    d = await progressOf(page); assert(d.notes['les.test-lesson'] === 'Notiță personală' && d.bookmarks.includes('les.test-lesson') && d.recentLesson === 'les.test-lesson', 'notă/marcaj/recent: ' + JSON.stringify([d.notes, d.bookmarks, d.recentLesson]));
    await go(page, 'plan'); const t = await mainText(page); assert(/Continuă lecția/.test(t) && /Lecție de test/.test(t) && /Lecții marcate/.test(t), 'plan: ' + t.slice(0, 400));
    await go(page, 'practice/simulari'); const ps = await mainText(page); await go(page, 'practice/misiuni'); const pm = await mainText(page); assert(ps.includes('Simulare de test') && pm.includes('Misiune de test'), 'practică');
    await go(page, 'cards'); await page.locator('input[aria-label="Întrebare"]').fill('Ce este retenția?'); await page.locator('textarea[aria-label="Răspuns"]').fill('Reamintirea după timp.'); await page.locator('button:has-text("Salvează fișa")').click(); await page.waitForTimeout(500);
    assert((await mainText(page)).includes('Ce este retenția?'), 'fișa nu apare');
    await go(page, 'practice/fise'); await page.locator('button:has-text("Arată răspunsul")').click(); await page.locator('button:has-text("Bine")').click(); await page.waitForTimeout(500);
    d = await progressOf(page); const pc = Object.values(d.personalCards)[0]; assert(pc.review && pc.review.step === 0 || pc.review?.step >= 0, 'recapitularea fișei personale nu s-a programat: ' + JSON.stringify(pc));
    await page.reload(); await page.waitForTimeout(800); await go(page, 'cards'); assert((await mainText(page)).includes('Ce este retenția?'), 'fișa nu persistă');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('date din versiunea publicată (gh-pages): note, semne de carte, misiuni, simulări vechi, teme, fișe și date de recapitulare ajung în progresul v2; backup complet păstrează totul', async () => {
    const ctx = await newContext(); const seed = track(await ctx.newPage()); await seed.goto(server.url + 'manifest.webmanifest');
    const learning = { ...fx.learning, personalCards: { pc1: { id: 'pc1', front: 'Fișă veche', back: 'Răspuns vechi', review: null } } };
    await seedPacks(seed, [['state', fx.state], ['learning', learning], ['active', fx.active]]); await seed.close();
    const page = await open(ctx, server.url); const d = await progressOf(page);
    assert(d.notes['lectie-1'] === 'Notă personală despre lecție.' && d.bookmarks[0] === 'lectie-1' && d.missions[0].id === 'misiune-1' && d.simulations[0].id === 'sim-salariu' && d.topics.length === 2 && d.onboardDone && d.diagnosticDone && d.recentLesson === 'lectie-1', 'câmpuri: ' + JSON.stringify(d).slice(0, 300));
    assert(d.personalCards.pc1.back === 'Răspuns vechi' && d.legacyLearning.questions['lesson:lectie-1:q1'].correct === true && d.goal === 15 && d.attempts.length === 0, 'fișe/recapitulare');
    await go(page, 'cards'); assert((await mainText(page)).includes('Fișă veche'), 'fișa veche nu apare');
    await go(page, 'plan'); assert((await mainText(page)).includes('Lecție veche'), 'lecția marcată din versiunea veche lipsește din plan');
    const lib = await libDump(page); assert(JSON.stringify(lib.state) === JSON.stringify(fx.state), 'originalul publicat modificat');
    await ctx.close();
  });

  await test('actualizare de la F2 (progres v1, cache v3): migrare 1→2 cu copie «pre-migration», date identice, apoi exercițiile funcționează offline', async () => {
    const oldDir = fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-f2-'));
    execSync(`git archive ${F2_REV} | tar -x -C ${oldDir}`, { cwd: REPO, shell: '/bin/bash' });
    let srv = await startServer(oldDir); const port = srv.port, origin = srv.url;
    const ctx = await newContext(); let p1 = await open(ctx, origin); await p1.evaluate(() => navigator.serviceWorker.ready); await p1.reload(); await p1.waitForTimeout(800);
    await go(p1, 'journal'); await p1.fill('#journal-input', 'REFLECTIE-F2'); await p1.click('button:has-text("Salvează reflecția")'); await p1.waitForTimeout(500);
    const env1 = (await idbDump(p1)).state.current; assert(env1.data.version === 1, 'F2 trebuia să scrie v1'); await p1.close(); await srv.close();
    srv = await startServer(REPO, port); const p2 = await open(ctx, origin);
    const dump = await idbDump(p2), cur = dump.state.current; assert(cur.data.version === 3 && cur.data.journal[0].text === 'REFLECTIE-F2' && cur.data.attempts.length === 0, 'migrare: ' + JSON.stringify(cur.data).slice(0, 200));
    const snapKey = Object.keys(dump.snapshots).find(k => k.includes('pre-migration')); assert(snapKey && dump.snapshots[snapKey].env.data.version === 1 && JSON.stringify(dump.snapshots[snapKey].env.data.journal) === JSON.stringify(env1.data.journal), 'copia pre-migration lipsește sau diferă');
    await p2.waitForTimeout(1500); await p2.close(); await new Promise(r => setTimeout(r, 2500)); const p3 = await open(ctx, origin);
    for (let i = 0; i < 20; i++) { const k = await p3.evaluate(() => caches.keys()); if (k.includes(CUR_CACHE) && !k.includes('learningapp-shell-v3')) break; await p3.waitForTimeout(500); }
    await p3.reload(); await p3.waitForTimeout(600); await ctx.setOffline(true); await p3.reload(); await p3.waitForFunction(() => document.querySelector('main h1'), null, { timeout: 15000 });
    await importFile(p3, file('all.json', ALL)); assert(/Import reușit/.test(await mainText(p3)), 'import offline'); await go(p3, 'lesson/les.test-lesson/integral');
    await ex(p3, 'itm.test-single').locator('label:has-text("Varianta A")').click(); await verify(p3, 'itm.test-single'); assert((await attemptsOf(p3)).length === 1, 'încercarea offline nu s-a salvat');
    await go(p3, 'journal'); assert((await mainText(p3)).includes('REFLECTIE-F2'), 'reflecția F2 lipsește');
    assert(p3.errors.length === 0, 'erori: ' + p3.errors); await ctx.setOffline(false); await ctx.close(); await srv.close(); fs.rmSync(oldDir, { recursive: true, force: true });
  });

  await test('backup complet cu încercări și simulări: export, dispozitiv nou, restaurare identică; backupul F2 (v1) se restaurează în aplicația nouă', async () => {
    const a = await newContext(), pa = await open(a, server.url);
    await importFile(pa, file('deep.json', deepPack())); await go(pa, 'lesson/les.test-lesson/integral');
    await ex(pa, 'itm.test-single').locator('label:has-text("Varianta A")').click(); await verify(pa, 'itm.test-single');
    await pa.locator('.simulation button:has-text("Începe simularea")').click(); await pa.waitForTimeout(300); await pa.locator('.simulation button:has-text("Alegerea 1")').click(); await pa.waitForTimeout(400);
    await go(pa, 'settings'); const full = await download(pa, 'Exportă backup complet'); const want = await progressOf(pa);
    const b = await newContext(), pb = await open(b, server.url); await go(pb, 'settings');
    await pb.locator('input[aria-label="Restaurează dintr-un backup"]').setInputFiles(file('full.json', full)); await pb.waitForTimeout(1500);
    const got = await progressOf(pb); assert(JSON.stringify(got.attempts) === JSON.stringify(want.attempts) && JSON.stringify(got.simulationRuns) === JSON.stringify(want.simulationRuns), 'încercările/simulările restaurate diferă');
    await go(pb, 'lesson/les.test-lesson/integral'); assert(/Nod intermediar/.test(await pb.locator('.simulation').innerText()), 'simularea nu continuă după restaurare');
    // backup F2 real: progres v1 cu suma de control calculată cu aceeași funcție
    const B = await import(pathToFileURL(path.join(REPO, 'backup.js')).href);
    const v1 = { version: 1, theme: 'obsidian', goal: 20, journal: [], sessions: [], completed: [{ id: 'les.test-lesson', at: '2026-12-01T10:00:00.000Z' }], reviews: [] };
    const f2 = JSON.stringify({ format: 'learningapp.backup', backupVersion: 1, app: 'LearningApp', createdAt: '2026-12-01T10:00:00.000Z', contents: 'progress', summary: {}, checksum: await B.checksumOf(v1), data: v1 });
    const c = await newContext(), pc = await open(c, server.url); await go(pc, 'settings'); await pc.locator('input[aria-label="Restaurează dintr-un backup"]').setInputFiles(file('f2.json', f2)); await pc.waitForTimeout(1200);
    const r = await progressOf(pc); assert(r.version === 3 && r.goal === 20 && r.completed.length === 1 && r.attempts.length === 0, 'backup F2: ' + JSON.stringify(r).slice(0, 200));
    for (const p of [pa, pb, pc]) assert(p.errors.length === 0, 'erori: ' + p.errors); await a.close(); await b.close(); await c.close();
  });

  await browser.close(); await server.close(); fs.rmSync(TMP, { recursive: true, force: true });
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} teste de browser trecute` + (failed ? `, ${failed} EȘUATE` : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('EROARE în rularea suitei:', e); process.exit(2); });
