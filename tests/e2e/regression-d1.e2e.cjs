// Regression test for audit defect D1 (docs/CURRENT_APP_AUDIT.md):
// corrupt progress must never be silently destroyed.
//
// Storage-agnostic oracle: after the app loads corrupt progress and the user changes a setting,
// the ORIGINAL bytes must still exist somewhere in this origin's storage (localStorage or any
// IndexedDB store). Before the fix this test FAILS (the key is overwritten); after it, it passes.
//
// Run: node tests/e2e/regression-d1.e2e.cjs   (needs Playwright; not a repository dependency)
const path = require('node:path');
const { chromium } = require('playwright');
const { startServer } = require('./server.cjs');

const ROOT = process.env.APP_ROOT || path.resolve(__dirname, '..', '..');
const MARKER = 'REFLECTIE-IMPORTANTA-MARKER-7f3a9';
const LEGACY_KEY = 'learningapp.state.v1';
// A truncated write: valid prefix of a real progress document, cut mid-way.
const CORRUPT = '{"version":1,"theme":"midnight","goal":30,"journal":[{"id":"j1","at":"2026-01-01T00:00:00.000Z","text":"' + MARKER + '"}],"sessions":[],"completed":[],"reviews":[{"id":"x","due":"2026-01';

async function storageContains(page, needle) {
  return page.evaluate(async needle => {
    const hits = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if ((localStorage.getItem(k) || '').includes(needle)) hits.push('localStorage:' + k);
    }
    const dbs = (await indexedDB.databases?.()) || [];
    for (const { name } of dbs) {
      const db = await new Promise((res, rej) => { const r = indexedDB.open(name); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      for (const store of Array.from(db.objectStoreNames)) {
        const rows = await new Promise((res, rej) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
        if (JSON.stringify(rows).includes(needle)) hits.push(`indexedDB:${name}/${store}`);
      }
      db.close();
    }
    return hits;
  }, needle);
}

(async () => {
  const server = await startServer(ROOT);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let failed = false;
  const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed = true; };
  try {
    await page.goto(server.url); await page.waitForSelector('h1');
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [LEGACY_KEY, CORRUPT]);
    await page.reload(); await page.waitForSelector('h1'); await page.waitForTimeout(500);

    // The user simply changes the theme (an innocuous action) — this triggers an automatic save.
    await page.goto(server.url + '#settings'); await page.waitForTimeout(300);
    const themeBtn = page.locator('button.theme-choice', { hasText: 'Obsidian' });
    if (await themeBtn.count()) { await themeBtn.click().catch(() => {}); await page.waitForTimeout(500); }

    const hits = await storageContains(page, MARKER);
    check(hits.length > 0, `datele originale (marker) mai există în stocare după schimbarea temei: ${JSON.stringify(hits)}`);
    const raw = await page.evaluate(k => localStorage.getItem(k), LEGACY_KEY);
    check(raw === null || raw === CORRUPT || hits.some(h => h.startsWith('indexedDB')),
      'cheia veche nu a fost înlocuită cu o stare goală fără copie păstrată');
    check(errors.length === 0, 'fără erori JavaScript necapturate: ' + JSON.stringify(errors));
  } finally { await browser.close(); await server.close(); }
  if (failed) { console.log('\nD1: pierdere de date REPRODUSĂ (sau regresie).'); process.exit(1); }
  console.log('\nD1: datele corupte sunt păstrate.');
})().catch(e => { console.error('EROARE în rularea testului:', e); process.exit(2); });
