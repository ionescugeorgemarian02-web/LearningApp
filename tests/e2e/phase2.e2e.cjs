// Phase 2 browser tests (real Chromium, real IndexedDB, real Service Worker; phone viewport EMULATED, not a real device).
// Run: node tests/e2e/phase2.e2e.cjs      Requires Playwright (not a repository dependency).
// The "update from the previous version" test extracts the pre-Phase-2 app from git (commit OLD_REV).
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { chromium, devices } = require('playwright');
const { startServer } = require('./server.cjs');

const REPO = path.resolve(__dirname, '..', '..');
const CUR_CACHE = 'learningapp-shell-' + /CACHE=PREFIX\+'(v\d+)'/.exec(fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8'))[1];   // current shell cache name
const OLD_REV = process.env.OLD_REV || 'addf5ee'; // last commit before Phase 2 (merge of PR #11)
const PROGRESS_DB = 'learningapp.progress.v1';
const LEGACY_KEY = 'learningapp.state.v1';

const results = []; let browser, server;
const pass = (n) => { results.push([true, n]); console.log('PASS ' + n); };
const fail = (n, e) => { results.push([false, n]); console.log('FAIL ' + n + '\n     ' + String(e?.message || e).split('\n').join('\n     ')); };
const assert = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) { try { await fn(); pass(name); } catch (e) { fail(name, e); } }

// ---------- helpers
async function newContext(opts = {}) { return browser.newContext({ ...devices['Pixel 7'], ...opts }); }
function track(page) {
  const errors = []; page.errors = errors;
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  page.dialogPlan = [];
  page.on('dialog', async d => { const next = page.dialogPlan.shift() ?? { accept: true, text: '' }; page.lastDialog = d.message(); await (next.accept ? d.accept(next.text) : d.dismiss()); });
  return page;
}
async function open(ctx, url) {
  const page = track(await ctx.newPage()); await page.goto(url);
  await page.waitForFunction(() => document.querySelector('main') && !document.querySelector('main').textContent.includes('Se încarcă datele') && document.querySelector('main h1,main h2'), null, { timeout: 15000 });
  return page;
}
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(350); };
const toast = page => page.evaluate(() => document.querySelector('#toast').textContent);
const mainText = page => page.evaluate(() => document.querySelector('main').textContent);
const idbDump = (page, db = PROGRESS_DB) => page.evaluate(async db => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open(db); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const out = {};
  for (const s of Array.from(d.objectStoreNames)) {
    const tx = d.transaction(s); const st = tx.objectStore(s);
    const keys = await new Promise(r => { const q = st.getAllKeys(); q.onsuccess = () => r(q.result); });
    const vals = await new Promise(r => { const q = st.getAll(); q.onsuccess = () => r(q.result); });
    out[s] = Object.fromEntries(keys.map((k, i) => [k, vals[i]]));
  }
  d.close(); return out;
}, db);
const idbPut = (page, store, key, value, db = PROGRESS_DB) => page.evaluate(async ([db, store, key, value]) => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open(db); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  await new Promise((res, rej) => { const tx = d.transaction(store, 'readwrite'); tx.objectStore(store).put(value, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  d.close();
}, [db, store, key, value]);
async function addJournal(page, text) {
  await go(page, 'journal'); await page.fill('#journal-input', text);
  await page.click('button:has-text("Salvează reflecția")'); await page.waitForTimeout(500);
}
const journalCount = async page => { await go(page, 'journal'); return page.locator('.journal-text').count(); };
const journalTexts = async page => { await go(page, 'journal'); return page.locator('.journal-text').allTextContents(); };
async function download(page, clickFn) { const [dl] = await Promise.all([page.waitForEvent('download'), clickFn()]); return fs.readFileSync(await dl.path(), 'utf8'); }
async function backupModule() { return import(pathToFileURL(path.join(REPO, 'backup.js')).href); }

(async () => {
  server = await startServer(process.env.APP_ROOT || REPO); browser = await chromium.launch();

  await test('instalare nouă: setare salvată și păstrată după închiderea și redeschiderea aplicației (IndexedDB real)', async () => {
    const ctx = await newContext(); let page = await open(ctx, server.url);
    await go(page, 'settings'); await page.click('button.theme-choice:has-text("Obsidian")'); await page.waitForTimeout(400);
    assert(await page.evaluate(() => document.documentElement.dataset.theme) === 'obsidian', 'tema nu s-a aplicat');
    const dump = await idbDump(page); const cur = dump.state.current;
    assert(cur && cur.format === 'learningapp.progress' && cur.revision === 1 && cur.data.theme === 'obsidian', 'înregistrare IndexedDB invalidă: ' + JSON.stringify(cur)?.slice(0, 200));
    assert(await page.evaluate(k => localStorage.getItem(k), LEGACY_KEY) === null, 'progresul nu mai trebuie scris în localStorage');
    await page.close(); page = await open(ctx, server.url);
    assert(await page.evaluate(() => document.documentElement.dataset.theme) === 'obsidian', 'tema nu a persistat după redeschidere');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('reflecție salvată se păstrează după redeschidere; salvări rapide succesive nu pierd nimic', async () => {
    const ctx = await newContext(); let page = await open(ctx, server.url);
    await addJournal(page, 'prima'); await addJournal(page, 'a doua'); await addJournal(page, 'a treia');
    await page.close(); page = await open(ctx, server.url);
    const t = await journalTexts(page); assert(t.length === 3 && t.includes('prima') && t.includes('a treia'), 'reflecții: ' + t);
    await page.close(); await ctx.close();
  });

  await test('IndexedDB real: tranzacție multi-pas atomică; excepție la mijloc = rollback complet', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    const r = await page.evaluate(async () => {
      const m = await import('/idb.js'); const name = 'e2e-atomic-' + Date.now();
      const b = m.createIdbBackend({ name, version: 1, stores: ['state', 'snapshots', 'quarantine', 'meta'] });
      await b.transact('rw', async t => { await t.put('state', 'a', 1); const v = await t.get('state', 'a'); await t.put('state', 'b', v + 1); await t.put('meta', 'k', 'v'); });
      const first = await b.transact('r', async t => ({ a: await t.get('state', 'a'), b: await t.get('state', 'b'), keys: await t.keys('state'), missing: await t.get('state', 'zzz') }));
      let thrown = null;
      try { await b.transact('rw', async t => { await t.put('state', 'c', 1); await t.put('state', 'a', 999); throw new Error('boom'); }); } catch (e) { thrown = e.message; }
      const after = await b.transact('r', async t => ({ a: await t.get('state', 'a'), c: await t.get('state', 'c') }));
      await b.close(); indexedDB.deleteDatabase(name);
      return { first, thrown, after, available: b.available };
    });
    assert(r.available && r.first.a === 1 && r.first.b === 2 && r.first.missing === undefined && r.first.keys.join() === 'a,b', 'tranzacție multi-pas: ' + JSON.stringify(r.first));
    assert(r.thrown === 'boom' && r.after.a === 1 && r.after.c === undefined, 'rollback incomplet: ' + JSON.stringify(r.after));
    await ctx.close();
  });

  await test('IndexedDB corupt: ecran de recuperare, salvarea blocată, export brut identic octet cu octet, restaurare din copia anterioară', async () => {
    const ctx = await newContext(); let page = await open(ctx, server.url);
    await addJournal(page, 'primul'); await addJournal(page, 'al doilea');
    const CORRUPT = '{"format":"learningapp.progress","revision":9,"data":{"journal":[{"id":"x","text":"MARKER-IDB';
    await idbPut(page, 'state', 'current', CORRUPT); await page.close();
    page = await open(ctx, server.url);
    assert((await mainText(page)).includes('Datele tale sunt protejate'), 'lipsește ecranul de recuperare');
    await go(page, 'settings'); assert(await page.locator('button.theme-choice').count() === 0, 'setările nu trebuie să permită salvarea în recuperare');
    const raw = await download(page, () => page.click('button:has-text("Exportă datele brute")'));
    assert(raw === CORRUPT, 'exportul brut diferă de original: ' + raw.slice(0, 80));
    assert((await idbDump(page)).state.current === CORRUPT, 'originalul din `current` a fost modificat');
    assert((await mainText(page)).includes('Ultima copie valabilă'), 'lipsește sursa de recuperare');
    await page.click('button:has-text("Restaurează această copie")'); await page.waitForTimeout(700);
    assert((await toast(page)).includes('Date restaurate'), 'toast: ' + await toast(page));
    const t = await journalTexts(page); assert(t.length === 1 && t[0] === 'primul', 'după restaurare: ' + t);
    const d = await idbDump(page); assert(Object.keys(d.quarantine).length === 1 && JSON.stringify(d.quarantine).includes('MARKER-IDB'), 'carantina trebuie să păstreze originalul');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('localStorage corupt (D1): resetare doar după confirmare tastată; originalul rămâne izolat și exportabil; cheia veche neatinsă', async () => {
    const ctx = await newContext(); let page = await open(ctx, server.url);
    const BAD = '{"version":1,"theme":"midnight","goal":30,"journal":[{"id":"j1","at":"2026-01-01T00:00:00.000Z","text":"MARKER-LS"}],"sessions":[],"completed":[],"reviews":[{"id":"x","due":"2026';
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [LEGACY_KEY, BAD]); await page.close();
    page = await open(ctx, server.url);
    assert((await mainText(page)).includes('Datele tale sunt protejate'), 'lipsește recuperarea');
    page.dialogPlan.push({ accept: true, text: 'altceva' }); await page.click('button:has-text("Începe de la zero")'); await page.waitForTimeout(400);
    assert((await mainText(page)).includes('Datele tale sunt protejate'), 'resetare fără confirmarea corectă');
    page.dialogPlan.push({ accept: false }); await page.click('button:has-text("Începe de la zero")'); await page.waitForTimeout(300);
    assert((await mainText(page)).includes('Datele tale sunt protejate'), 'resetare după refuz');
    page.dialogPlan.push({ accept: true, text: 'resetare' }); await page.click('button:has-text("Începe de la zero")'); await page.waitForTimeout(800);
    assert((await mainText(page)).includes('Construiește-ți competențele'), 'aplicația nu a pornit după resetare: ' + (await mainText(page)).slice(0, 120));
    assert(await page.evaluate(k => localStorage.getItem(k), LEGACY_KEY) === BAD, 'cheia veche a fost modificată');
    await go(page, 'settings'); await page.waitForTimeout(600);
    assert((await mainText(page)).includes('MARKER') === false && (await mainText(page)).includes('Date izolate'), 'secțiunea Date izolate lipsește');
    const raw = await download(page, () => page.click('button:has-text("Exportă"):not(:has-text("backup")):not(:has-text("catalog"))'));
    assert(raw === BAD, 'exportul datelor izolate diferă de original');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('backup: export valid (sumă de control), restaurare cu confirmare, anulare prin copia automată', async () => {
    const { parseBackupText } = await backupModule();
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await addJournal(page, 'in backup');
    await go(page, 'settings'); await page.waitForTimeout(400);
    const text = await download(page, () => page.click('button:has-text("Exportă backup")'));
    const parsed = await parseBackupText(text); assert(parsed.kind === 'backup' && parsed.summary.journal === 1, 'backup invalid');
    await addJournal(page, 'după backup'); assert(await journalCount(page) === 2, 'setup');
    await go(page, 'settings');
    await page.setInputFiles('input[aria-label="Restaurează dintr-un backup"]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await page.waitForTimeout(900);
    assert(/Backup valid/.test(page.lastDialog || ''), 'lipsește confirmarea: ' + page.lastDialog);
    assert(await journalCount(page) === 1, 'restaurarea nu a revenit la 1 reflecție');
    await go(page, 'settings'); await page.waitForTimeout(600);
    page.dialogPlan.push({ accept: true }); await page.locator('button:has-text("Restaurează")').first().click(); await page.waitForTimeout(800);
    assert(await journalCount(page) === 2, 'anularea restaurării (copie automată) nu a readus cele 2 reflecții');
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('importuri invalide (trunchiat, modificat, alt format, non-UTF-8, gol): respinse cu mesaj în română, datele existente intacte', async () => {
    const { buildBackup } = await backupModule();
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await addJournal(page, 'existent'); const before = JSON.stringify((await idbDump(page)).state.current);
    const good = JSON.stringify(await buildBackup({ version: 1, theme: 'aurora', goal: 45, journal: [], sessions: [], completed: [], reviews: [] }));
    const tampered = JSON.parse(good); tampered.data.goal = 60;
    const cases = [
      ['trunchiat', Buffer.from(good.slice(0, good.length - 30)), /nu este JSON valid|deteriorat/],
      ['sumă modificată', Buffer.from(JSON.stringify(tampered)), /Suma de control/],
      ['alt format', Buffer.from('{"alt":"ceva"}'), /nu este un backup/],
      ['non-UTF-8', Buffer.from([0xff, 0xfe, 0x7b, 0x7d]), /UTF-8/],
      ['gol', Buffer.alloc(0), /gol/],
    ];
    for (const [name, buffer, re] of cases) {
      await go(page, 'settings'); await page.waitForTimeout(300);
      await page.setInputFiles('input[aria-label="Restaurează dintr-un backup"]', { name: 'x.json', mimeType: 'application/json', buffer }); await page.waitForTimeout(500);
      const t = await toast(page); assert(re.test(t), `${name}: mesaj neașteptat «${t}»`);
      assert(!/[A-Za-z]{4,} [a-z]+ [a-z]+ (is|was|not|cannot)/.test(t), `${name}: mesaj în engleză «${t}»`);
      assert(JSON.stringify((await idbDump(page)).state.current) === before, `${name}: datele existente s-au modificat`);
    }
    assert(await journalCount(page) === 1, 'reflecția existentă s-a pierdut'); assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('import catalog invalid: respins, catalogul existent rămâne', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    const cat = JSON.stringify({ version: 1, modules: [{ id: 'm1', title: 'Modul', description: 'D' }], sources: [{ id: 's1', title: 'T', author: 'A', license: 'CC-BY' }],
      lessons: [{ id: 'l1', moduleId: 'm1', title: 'Lecție', minutes: 5, sections: [{ heading: 'H', text: 'T' }], references: [{ sourceId: 's1', locator: 'p1' }], questions: [] }], cards: [] });
    await go(page, 'settings'); page.dialogPlan.push({ accept: true });
    await page.setInputFiles('input[aria-label="Import pachet v2 sau catalog v1"]', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(cat) }); await page.waitForTimeout(700);
    assert((await toast(page)).includes("Catalog v1 importat"), 'import valid: ' + await toast(page));
    const bad = cat.replace('"moduleId":"m1"', '"moduleId":"inexistent"');
    await page.setInputFiles('input[aria-label="Import pachet v2 sau catalog v1"]', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(bad) }); await page.waitForTimeout(600);
    assert(/Lecție invalidă/.test(await toast(page)), 'respingere: ' + await toast(page));
    const lib = await idbDump(page, 'learningapp.library.v1'); assert(lib.packs.active.modules[0].title === 'Modul', 'catalogul existent s-a modificat');
    await page.setInputFiles('input[aria-label="Import pachet v2 sau catalog v1"]', { name: 'c.json', mimeType: 'application/json', buffer: Buffer.from('{"version":1,') }); await page.waitForTimeout(500);
    assert(/nu este JSON valid/.test(await toast(page)), 'JSON trunchiat: ' + await toast(page));
    await ctx.close();
  });

  await test('două file simultan: actualizare concurentă reaplicată, nicio reflecție pierdută', async () => {
    const ctx = await newContext(); const a = await open(ctx, server.url); const b = await open(ctx, server.url);
    await addJournal(a, 'din fila A'); await addJournal(b, 'din fila B'); // b has a stale revision
    assert((await toast(b)).includes('Reflecție salvată'), 'fila B: ' + await toast(b));
    const c = await open(ctx, server.url); const t = await journalTexts(c);
    assert(t.length === 2 && t.includes('din fila A') && t.includes('din fila B'), 'reflecții: ' + t);
    assert(a.errors.length + b.errors.length + c.errors.length === 0, 'erori'); await ctx.close();
  });

  await test('persistență: stare afișată cinstit, cererea funcționează, fără promisiuni de garanție', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await go(page, 'settings'); await page.waitForTimeout(700);
    const t = await mainText(page); assert(/Stocare persistentă: (activă|neactivată)|nu oferă informații/.test(t), 'lipsește starea persistenței');
    assert(!/garantat|garantează/.test(t.replace('nu este o garanție', '')), 'text care pare o garanție');
    assert(/nu protejează împotriva pierderii sau resetării dispozitivului/.test(t), 'lipsește avertismentul despre pierderea dispozitivului');
    const btn = page.locator('button:has-text("Solicită stocare persistentă")');
    if (await btn.count()) { await btn.click(); await page.waitForTimeout(500); assert(/persistentă|Browserul nu a acordat/.test(await toast(page)), 'toast: ' + await toast(page)); }
    assert(page.errors.length === 0, 'erori: ' + page.errors); await ctx.close();
  });

  await test('offline: aplicația repornește fără rețea și salvează în IndexedDB', async () => {
    const ctx = await newContext(); let page = await open(ctx, server.url);
    await page.evaluate(() => navigator.serviceWorker.ready); await page.reload(); await page.waitForTimeout(800);
    await ctx.setOffline(true); await page.reload(); await page.waitForFunction(() => document.querySelector('main h1'));
    await addJournal(page, 'scrisă offline'); assert((await journalTexts(page)).includes('scrisă offline'), 'nu s-a salvat offline');
    await page.close(); page = await open(ctx, server.url); assert((await journalTexts(page)).includes('scrisă offline'), 'nu a persistat offline');
    await ctx.setOffline(false); await ctx.close();
  });

  await test('actualizare de la versiunea veche: progresul creat de ea este migrat intact, apoi offline funcționează cu versiunea nouă', async () => {
    const oldDir = fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-old-'));
    execSync(`git archive ${OLD_REV} | tar -x -C ${oldDir}`, { cwd: REPO, shell: '/bin/bash' });
    assert(fs.readFileSync(path.join(oldDir, 'sw.js'), 'utf8').includes("'v2'"), 'versiunea veche neașteptată');
    let srv = await startServer(oldDir); const port = srv.port; const origin = srv.url;
    const ctx = await newContext(); let p1 = await open(ctx, origin);
    await p1.evaluate(() => navigator.serviceWorker.ready); await p1.reload(); await p1.waitForTimeout(800);
    await go(p1, 'journal'); await p1.fill('#journal-input', 'REFLECTIE-DIN-VERSIUNEA-VECHE'); await p1.click('button:has-text("Salvează reflecția")'); await p1.waitForTimeout(400);
    await go(p1, 'settings'); await p1.click('button.theme-choice:has-text("Aurora")'); await p1.waitForTimeout(300);
    const legacyRaw = await p1.evaluate(k => localStorage.getItem(k), LEGACY_KEY);
    assert(legacyRaw && legacyRaw.includes('REFLECTIE-DIN-VERSIUNEA-VECHE'), 'versiunea veche nu a salvat în localStorage');
    assert((await p1.evaluate(() => caches.keys())).includes('learningapp-shell-v2'), 'cache v2 lipsește');
    await p1.close(); await srv.close();

    srv = await startServer(REPO, port); // same origin, NEW code
    const p2 = await open(ctx, origin);
    assert((await journalTexts(p2)).includes('REFLECTIE-DIN-VERSIUNEA-VECHE'), 'progresul vechi nu a fost migrat');
    assert(await p2.evaluate(() => document.documentElement.dataset.theme) === 'aurora', 'tema veche nu a fost migrată');
    assert(await p2.evaluate(k => localStorage.getItem(k), LEGACY_KEY) === legacyRaw, 'copia veche din localStorage a fost modificată');
    const cur = (await idbDump(p2)).state.current; assert(cur.reason === 'migrare-din-stocarea-veche' && cur.revision === 1, 'migrare: ' + cur.reason);
    await p2.waitForTimeout(1500); await p2.close(); await new Promise(r => setTimeout(r, 2500));

    const p3 = await open(ctx, origin); let keys = [];
    for (let i = 0; i < 20; i++) { keys = await p3.evaluate(() => caches.keys()); if (keys.includes(CUR_CACHE) && !keys.includes('learningapp-shell-v2')) break; await p3.waitForTimeout(500); }
    assert(keys.includes(CUR_CACHE) && !keys.includes('learningapp-shell-v2'), 'noul Service Worker nu s-a activat: ' + keys);
    const cached = await p3.evaluate(async c => (await (await caches.open(c)).keys()).map(r => new URL(r.url).pathname), CUR_CACHE);
    for (const f of ['/store.js', '/backup.js', '/idb.js', '/safety-ui.js', '/app.js']) assert(cached.includes(f), 'lipsește din cache: ' + f);
    await p3.reload(); await p3.waitForTimeout(600);
    await ctx.setOffline(true); await p3.reload(); await p3.waitForFunction(() => document.querySelector('main h1'), null, { timeout: 15000 });
    assert((await journalTexts(p3)).includes('REFLECTIE-DIN-VERSIUNEA-VECHE'), 'offline: progresul lipsește');
    await addJournal(p3, 'scrisă offline după actualizare'); assert((await journalTexts(p3)).length === 2, 'offline: salvarea a eșuat');
    assert(p3.errors.length === 0, 'erori: ' + p3.errors);
    await ctx.setOffline(false); await ctx.close(); await srv.close(); fs.rmSync(oldDir, { recursive: true, force: true });
  });

  await test('D3: localStorage plin (limită ~5 MB) nu mai blochează salvarea progresului', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    await page.evaluate(() => { try { for (let n = 0; ; n++) localStorage.setItem('fill' + n, 'x'.repeat(100 * 1024)); } catch {} try { for (let m = 0; ; m++) localStorage.setItem('small' + m, 'y'.repeat(100)); } catch {} });
    await addJournal(page, 'z'.repeat(9000));
    assert((await toast(page)).includes('Reflecție salvată'), 'salvarea a eșuat cu localStorage plin: ' + await toast(page));
    assert(await journalCount(page) === 1, 'reflecția lipsește'); await ctx.close();
  });

  await test('progres mare (~5 MB de reflecții) se salvează atomic în IndexedDB și se redeschide intact', async () => {
    const ctx = await newContext(); const page = await open(ctx, server.url);
    const r = await page.evaluate(async () => {
      const { ProgressStore } = await import('/store.js'); const { createIdbBackend, PROGRESS_DB } = await import('/idb.js');
      const name = 'e2e-big-' + Date.now(); const mk = () => new ProgressStore(createIdbBackend({ ...PROGRESS_DB, name }), {});
      const s = mk(); await s.open(); const big = 'ă'.repeat(8000); const t0 = performance.now();
      for (let i = 0; i < 6; i++) await s.update(st => ({ ...st, journal: [...Array.from({ length: 100 }, (_, j) => ({ id: `e${i}-${j}`, at: '2026-01-01T00:00:00.000Z', text: big })), ...st.journal] }));
      const saveMs = Math.round(performance.now() - t0); const s2 = mk(); const o = await s2.open();
      indexedDB.deleteDatabase(name); return { count: o.state.journal.length, status: o.status, rev: s2.revision, saveMs };
    });
    assert(r.status === 'ok' && r.count === 600 && r.rev === 6, 'redeschidere: ' + JSON.stringify(r));
    console.log(`     (informativ) 6 salvări până la ~4,8 MB de text: ${r.saveMs} ms pe desktop; pe telefon va fi mai lent`);
    await ctx.close();
  });

  await browser.close(); await server.close();
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} teste de browser trecute` + (failed ? `, ${failed} EȘUATE` : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('EROARE în rularea suitei:', e); process.exit(2); });
