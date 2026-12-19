// H browser tests: the «Echipa» tool and the simplified app (four destinations, the «Învață» hub, the work-module focus,
// the team card on «Astăzi»). Real Chromium, IndexedDB and Service Worker; the phone is EMULATED (Pixel 7), not a real
// device. Every name and workstation here is fictional ("Operator A", "Linia 1 · Post 10").
// Run: node tests/e2e/h-team.e2e.cjs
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
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(450); };
const hash = page => page.evaluate(() => location.hash);
const mainText = page => page.evaluate(() => document.querySelector('main').textContent);
const current = (page, nav) => page.evaluate(id => document.querySelector(`#${id} [aria-current=page]`)?.textContent?.trim() ?? null, nav);
async function noOverflow(page, where) { const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth })); assert(r.sw <= r.w, `${where}: overflow orizontal ${r.sw} > ${r.w}`); }
const teamOf = page => page.evaluate(async () => {
  const d = await new Promise((res, rej) => { const r = indexedDB.open('learningapp.team.v1'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  if (!d.objectStoreNames.contains('team')) { d.close(); return null; }
  const v = await new Promise(r => { const q = d.transaction('team').objectStore('team').get('current'); q.onsuccess = () => r(q.result); });
  d.close(); return v?.data ?? v ?? null;
});
const click = async (page, text, scope = 'main') => { await page.locator(scope).getByRole('button', { name: text, exact: true }).first().click(); await page.waitForTimeout(450); };
const follow = async (page, text) => { await page.locator('main').getByRole('link', { name: text }).first().click(); await page.waitForTimeout(450); };

(async () => {
  const { xlsx } = await import(pathToFileURL(path.join(REPO, 'tests/helpers/xlsx-fixture.js')).href);
  const BL = await import(pathToFileURL(path.join(REPO, 'tools/content/build-library.mjs')).href);
  const packs = BL.buildAll({ write: false }).results.map(r => r.pack);
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'learningapp-h-'));
  const LIB = path.join(DIR, 'learningapp-biblioteca.json');
  fs.writeFileSync(LIB, JSON.stringify({ format: 'learningapp.library-bundle', packs }));

  // A fictional qualification matrix: a line row above the workstation row, a numbering column, a crew column, a summary
  // column and a legend row under the people (all of them must be ignored or used correctly by the importer).
  const P = ['Operator A', 'Operator B', 'Operator C', 'Operator D', 'Operator E', 'Operator F', 'Operator G', 'Operator H'];
  const L = [['O', 'U', 'L', '', 'U'], ['U', 'O', '', 'L', 'U'], ['U', 'U', 'U', '', ''], ['', 'L', 'O', 'U', ''], ['L', '', 'U', 'O', 'I'], ['U', '', '', 'U', 'O'], ['', 'I', 'L', '', 'U'], ['U', 'U', '', '', 'L']];
  const MATRIX = Buffer.from(await xlsx([{ name: 'Matrice', rows: [
    ['Matricea de calificări — exemplu inventat'],
    [null, null, null, 'Linia 1', null, null, 'Linia 2', null, null],
    ['Nr.', 'Nume', 'Schimb', 'Post 10', 'Post 20', 'Control', 'Post 10', 'Post 20', 'Total'],
    ...P.map((n, i) => [i + 1, n, i < 4 ? 'Sch 1' : 'Sch 2', ...L[i], L[i].filter(Boolean).length]),
    [null, 'Legendă: I = în instruire; L = cu sprijin; U = autonom; O = poate instrui'],
  ], merges: ['D2:F2', 'G2:I2'] }]));
  // A fictional timesheet for December 2026: day numbers on the header row, shift codes in the cells, a leave code.
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const code = (pi, d) => (d + pi) % 7 === 0 ? 'CO' : (d + pi) % 5 === 0 ? '' : pi < 4 ? '1' : '2';
  const ROSTER = Buffer.from(await xlsx([{ name: 'Decembrie 2026', rows: [
    ['Pontaj decembrie 2026 — exemplu inventat'],
    ['Nume', ...days],
    ...P.map((n, pi) => [n, ...days.map(d => code(pi, d))]),
    ['Operator Z', ...days.map(() => '1')],
  ] }]));

  server = await startServer(REPO); browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] }), URL = server.url + 'index.html';
  const page = await open(ctx, URL);

  await test('meniul are patru destinații (Astăzi, Învață, Echipa, Progres); Setările rămân în bara de sus', async () => {
    const labels = (await page.locator('#mobile-nav .nav-item').allInnerTexts()).map(s => s.trim());
    assert(JSON.stringify(labels) === JSON.stringify(['Astăzi', 'Învață', 'Echipa', 'Progres']), 'meniu: ' + labels);
    const heights = await page.locator('#mobile-nav .nav-item').evaluateAll(n => n.map(x => x.getBoundingClientRect().height));
    assert(heights.every(h => h >= 44), 'ținte tactile sub 44 px: ' + heights);
    assert(await page.locator('#settings-link').count() === 1, 'lipsește legătura spre Setări');
    await page.locator('input[aria-label="Numele tău pentru instalare"]').fill('Proprietar Test');
    await page.locator('input[aria-label="Fișierul bibliotecii"]').setInputFiles(LIB);
    await page.waitForFunction(() => location.hash === '#today' && document.querySelector('.today-next'), null, { timeout: 40000 });
  });

  await test('Astăzi: cardul „Tura mea” invită la încărcarea echipei; legătura duce la Echipa', async () => {
    await go(page, 'today');
    const card = page.locator('main .today-team');
    assert(await card.count() === 1, 'cardul echipei lipsește de pe Astăzi');
    assert(/Înlocuiri rapide din calificări/.test(await card.innerText()), 'cardul gol: ' + await card.innerText());
    await card.getByRole('link', { name: 'Deschide Echipa' }).click(); await page.waitForTimeout(450);
    assert(await hash(page) === '#echipa' && await current(page, 'mobile-nav') === 'Echipa', 'nu s-a deschis Echipa');
    const t = await mainText(page);
    assert(/Încarcă echipa/.test(t) && /Importă din Excel/.test(t) && /Încearcă un exemplu inventat/.test(t), 'ecranul gol: ' + t.slice(0, 300));
    await noOverflow(page, 'echipa gol');
  });

  await test('exemplul inventat: repartizarea propusă, riscurile, listele; datele stau în baza separată', async () => {
    await click(page, 'Încearcă un exemplu inventat');
    const t = await mainText(page);
    assert(/Repartizarea propusă/.test(t) && /Riscuri de acoperire/.test(t) && /Polivalența echipei/.test(t), 'acasă: ' + t.slice(0, 400));
    assert(await page.locator('main .team-plan .team-row').count() >= 6, 'repartizarea are prea puține rânduri');
    const team = await teamOf(page);
    assert(team && team.people.length === 10 && team.stations.length === 6, 'echipa salvată: ' + JSON.stringify(team)?.slice(0, 200));
    const prog = await page.evaluate(() => localStorage.getItem('learningapp.prefs.v1') || '');
    assert(!/Operator A/.test(prog), 'numele colegilor au ajuns în preferințe');
    await noOverflow(page, 'echipa acasă');
  });

  await test('prezența: debifez un om, salvez; repartizarea se reface fără el', async () => {
    await follow(page, 'Cine e azi');
    assert(/Bifează cine e în tură/.test(await mainText(page)), 'ecranul de prezență');
    const before = await page.locator('main input[type=checkbox]:checked').count();
    assert(before >= 6, 'prea puțini bifați: ' + before);
    const first = page.locator('main input[type=checkbox]:checked').first(); const id = await first.getAttribute('id');
    await first.uncheck();
    assert(new RegExp('Bifați: ' + (before - 1)).test(await mainText(page)), 'numărătoarea nu s-a actualizat');
    await click(page, 'Salvează prezența');
    assert(await hash(page) === '#echipa', 'după salvare nu revine la Echipa: ' + await hash(page));
    const team = await teamOf(page), key = Object.keys(team.days)[0];
    assert(key && !team.days[key].present.includes(id.slice(3)) && team.days[key].present.length === before - 1, 'prezența salvată: ' + JSON.stringify(team.days));
    await noOverflow(page, 'prezență');
  });

  await test('Am un blocaj → lipsește cineva: vede mutările, aplică, revine la Echipa', async () => {
    await go(page, 'echipa/blocaj');
    const t = await mainText(page);
    assert(/Lipsește sau pleacă cineva/.test(t) && /Un post nu are om/.test(t) && /Un post se oprește azi/.test(t), 'blocaj: ' + t.slice(0, 300));
    const link = page.locator('main a[href^="#echipa/blocaj/om/"]').first();
    const pid = (await link.getAttribute('href')).split('/').pop();
    await link.click(); await page.waitForTimeout(450);
    const w = await mainText(page);
    assert(/Ce se schimbă/.test(w) && /Fără Operator/.test(w), 'ecranul fără om: ' + w.slice(0, 300));
    await page.locator('main').getByRole('button', { name: /^Aplică: / }).click(); await page.waitForTimeout(450);
    assert(await hash(page) === '#echipa', 'după aplicare: ' + await hash(page));
    const team = await teamOf(page), key = Object.keys(team.days)[0];
    assert(!team.days[key].present.includes(pid), 'omul lipsă încă apare prezent');
    assert(!Object.prototype.hasOwnProperty.call(team.days[key].placed, pid), 'omul lipsă încă are post');
    await noOverflow(page, 'blocaj');
  });

  // fixed presence by checkbox: present people decide which workstation stays without a person (demo team, team.js)
  async function presentOnly(ids) {
    await go(page, 'echipa/prezenta');
    await click(page, 'Debifează tot');
    for (const id of ids) await page.locator('#pr-' + id).check();
    assert(new RegExp('Bifați: ' + ids.length).test(await mainText(page)), 'bifarea');
    await click(page, 'Salvează prezența');
    assert(await hash(page) === '#echipa', 'după salvarea prezenței: ' + await hash(page));
  }

  await test('un post fără om pe care nu-l știe nimeni din tură: arată cine îl știe din alte ture și regula de odihnă', async () => {
    await presentOnly(['p6', 'p7', 'p8', 'p9', 'p10']);
    assert(/Linia 1 · Post 20: lipsește un om/.test(await mainText(page)), 'acasă nu arată postul neacoperit: ' + (await mainText(page)).slice(0, 500));
    await go(page, 'echipa/blocaj');
    const unc = page.locator('main a[href="#echipa/blocaj/post/s2"]');
    assert(await unc.count() === 1, 'postul neacoperit lipsește din blocaj');
    await unc.click(); await page.waitForTimeout(450);
    const t = await mainText(page);
    assert(/Cine poate veni/.test(t) && /Nimeni din tura de azi nu știe acest post/.test(t), 'opțiuni: ' + t.slice(0, 400));
    const other = await page.locator('main .card', { hasText: 'Știu postul, dar nu sunt în tura de azi' }).innerText();
    assert(/Operator B · poate instrui/.test(other) && /Operator A/.test(other) && /Operator C/.test(other), 'alte ture: ' + other);
    assert(/timpul de odihnă/.test(other), 'lipsește atenționarea despre timpul de odihnă');
    await noOverflow(page, 'opțiuni post');
  });

  await test('un post fără om rezolvat printr-o mutare: oamenii deja așezați rămân pe loc; textul mutării și aplicarea ei', async () => {
    // the placement applied at the previous blockage stays fixed (p7 on Control, p9, p6), so the priority-1 station is the
    // one left without a person and the app proposes moving Operator G from the lower-priority Control
    await presentOnly(['p3', 'p5', 'p6', 'p7', 'p9']);
    assert(/Linia 1 · Post 10: lipsește un om/.test(await mainText(page)), 'acasă: ' + (await mainText(page)).slice(0, 500));
    await go(page, 'echipa/blocaj/post/s1');
    const t = await mainText(page);
    assert(/Operator G — de pe Linia 1 · Control; Linia 1 · Control rămâne fără om \(post cu prioritate mai mică\)/.test(t), 'mutarea propusă: ' + t.slice(0, 500));
    await click(page, 'Mută');
    assert(await hash(page) === '#echipa', 'după mutare: ' + await hash(page));
    const team = await teamOf(page), key = Object.keys(team.days)[0];
    assert(team.days[key].placed.p7 === 's1' && team.days[key].placed.p3 === 's2', 'mutarea nu s-a salvat: ' + JSON.stringify(team.days[key]));
    assert(/Linia 1 · Control: lipsește un om/.test(await mainText(page)), 'după mutare, postul rămas gol nu e semnalat');
  });

  await test('un post se oprește azi și pornește din nou', async () => {
    await go(page, 'echipa/blocaj');
    await page.locator('main').getByRole('button', { name: 'Oprește azi' }).first().click(); await page.waitForTimeout(450);
    assert(/oprit azi/.test(await mainText(page)), 'postul nu apare oprit');
    let team = await teamOf(page); const key = Object.keys(team.days)[0];
    assert(team.days[key].off.length === 1, 'oprirea nu s-a salvat');
    await page.locator('main').getByRole('button', { name: 'Pornește' }).first().click(); await page.waitForTimeout(450);
    team = await teamOf(page);
    assert(team.days[key].off.length === 0, 'pornirea nu s-a salvat');
  });

  await test('pagina omului și a postului: niveluri, necesar, prioritar; instruirea', async () => {
    await go(page, 'echipa');
    assert(!(await page.locator('main a[href^="#echipa/om/"]').first().isVisible()), 'lista oamenilor trebuie să fie pliată');
    await page.locator('main details summary', { hasText: 'Oamenii' }).click();
    await page.locator('main a[href^="#echipa/om/"]').first().click(); await page.waitForTimeout(450);
    assert(/Ce știe/.test(await mainText(page)), 'pagina omului');
    await page.locator('main details summary', { hasText: 'Schimbă nivelurile' }).click();
    const sel = page.locator('main select#lv-0'); await sel.selectOption('2'); await page.waitForTimeout(450);
    let team = await teamOf(page); const pid = (await hash(page)).split('/').pop();
    assert(team.levels[pid]?.[team.stations[0].id] === 2, 'nivelul nu s-a salvat: ' + JSON.stringify(team.levels[pid]));
    await go(page, 'echipa/post/' + team.stations[1].id);
    const need = team.stations[1].need;
    assert(/Cine știe postul/.test(await mainText(page)) && /Setările postului/.test(await mainText(page)), 'pagina postului');
    await click(page, '+');
    team = await teamOf(page); assert(team.stations[1].need === need + 1, 'necesarul nu a crescut');
    await click(page, '−');
    team = await teamOf(page); assert(team.stations[1].need === need, 'necesarul nu a scăzut');
    const was = team.stations[1].critical;
    await page.locator('main #st-critical').click(); await page.waitForTimeout(450);
    team = await teamOf(page); assert(team.stations[1].critical === !was, 'prioritarul nu s-a salvat');
    await go(page, 'echipa/instruire');
    const t = await mainText(page);
    assert(/Ce instruire urmează/.test(t) && /Propuneri/.test(t), 'instruire: ' + t.slice(0, 300));
    await page.locator('main select#team-target').selectOption('2'); await page.waitForTimeout(450);
    team = await teamOf(page); assert(team.settings.target === 2, 'ținta nu s-a salvat');
    await noOverflow(page, 'instruire');
  });

  await test('import din Excel: matricea (linia din rândul de deasupra devine prefix, legenda și totalul sunt ignorate)', async () => {
    await go(page, 'echipa/import');
    await page.locator('#team-file').setInputFiles({ name: 'matrice-exemplu.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: MATRIX });
    await page.waitForFunction(() => /Matricea de calificări/.test(document.querySelector('main').textContent) && document.querySelector('main #col-3'), null, { timeout: 10000 });
    const t = await mainText(page);
    assert(/Posturi găsite \(5\)/.test(t), 'posturi găsite: ' + t.slice(0, 600));
    for (const s of ['Linia 1 · Post 10', 'Linia 1 · Post 20', 'Linia 1 · Control', 'Linia 2 · Post 10', 'Linia 2 · Post 20']) assert(t.includes(s), 'post lipsă ' + s);
    assert(!/Total/.test(t.split('Posturi găsite')[1].split('Ce înseamnă')[0]), 'coloana Total apare ca post');
    assert(/8 persoane/.test(t) && !/Legendă/.test(t.split('persoane:')[1].split('Posturi')[0]), 'oamenii: ' + t.slice(0, 400));
    await click(page, 'Importă matricea');
    assert(await hash(page) === '#echipa', 'după import: ' + await hash(page));
    const team = await teamOf(page);
    assert(team.people.length === 8 && team.stations.length === 5, 'echipa importată: ' + team.people.length + ' / ' + team.stations.length);
    const a = team.people.find(p => p.name === 'Operator A'), s1 = team.stations.find(s => s.name === 'Linia 1 · Post 10');
    assert(a && s1 && team.levels[a.id][s1.id] === 4 && a.crew === 'Sch 1', 'nivelul lui Operator A: ' + JSON.stringify(team.levels[a?.id]));
    assert(team.sources.matrix.file === 'matrice-exemplu.xlsx', 'sursa matricei');
  });

  await test('import din Excel: pontajul (luna din numele foii; omul care nu e în matrice nu se adaugă)', async () => {
    await go(page, 'echipa/import');
    await page.locator('#team-file').setInputFiles({ name: 'pontaj.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: ROSTER });
    await page.waitForFunction(() => /Pontajul/.test(document.querySelector('main').textContent) && /Ce înseamnă codurile/.test(document.querySelector('main').textContent), null, { timeout: 10000 });
    const t = await mainText(page);
    assert(/31 zile/.test(t) && /9 persoane/.test(t), 'pontajul detectat: ' + t.slice(0, 500));
    await click(page, 'Importă pontajul');
    assert(await hash(page) === '#echipa', 'după import: ' + await hash(page));
    const team = await teamOf(page);
    assert(team.people.length === 8, 'pontajul a adăugat oameni: ' + team.people.length);
    const dec = Object.keys(team.roster).sort();
    assert(dec.length === 31 && dec[0] === '2026-12-01' && dec[30] === '2026-12-31', 'zilele: ' + dec[0] + ' … ' + dec[dec.length - 1]);
    const a = team.people.find(p => p.name === 'Operator A');
    // day 6: (6 + 0) % 7 → not leave, 6 % 5 → not empty → shift 1; day 7: leave → off; day 5: empty → off
    assert(team.roster['2026-12-06'][a.id] === '1' && team.roster['2026-12-07'][a.id] === 'off' && team.roster['2026-12-05'][a.id] === 'off', 'codurile lui Operator A: ' + JSON.stringify([team.roster['2026-12-05'][a.id], team.roster['2026-12-06'][a.id], team.roster['2026-12-07'][a.id]]));
    assert(!JSON.stringify(team.roster).includes('CO'), 'motivul absenței a fost păstrat');
  });

  await test('după import: tura din pontaj pe o zi aleasă; cardul de pe Astăzi arată tura', async () => {
    await go(page, 'echipa');
    await page.locator('#team-date').fill('2026-12-06'); await page.locator('#team-date').dispatchEvent('change'); await page.waitForTimeout(450);
    const opts = await page.locator('#team-shift option').allInnerTexts();
    assert(opts.some(o => /Schimbul 1/.test(o)) && opts.some(o => /Schimbul 2/.test(o)), 'opțiunile de tură: ' + opts);
    await page.locator('#team-shift').selectOption({ label: opts.find(o => /Schimbul 1/.test(o)) }); await page.waitForTimeout(450);
    const t = await mainText(page);
    assert(/din pontaj/.test(t), 'prezența nu vine din pontaj: ' + t.slice(0, 400));
    // on 6 December, people 0-3 work shift 1 unless (6 + i) % 7 == 0 or (6 + i) % 5 == 0: i = 1 (7 % 7) and i = 4 is shift 2; i = 3? (9) no → present: 0, 2, 3
    assert(/Prezenți: 3/.test(t), 'prezenții din pontaj: ' + t.match(/Prezenți: \d+/));
    await go(page, 'today');
    const card = await page.locator('main .today-team').innerText();
    assert(/Prezenți: \d+/.test(card) && /Am un blocaj/.test(card), 'cardul de pe Astăzi: ' + card);
  });

  await test('Învață: hubul cu „Modulul meu de lucru”; alegerea modulului se păstrează; rutele evidențiază Învață', async () => {
    await go(page, 'invata');
    assert(await current(page, 'mobile-nav') === 'Învață', 'Învață nu e evidențiat');
    const t = await mainText(page);
    assert(/MODULUL MEU DE LUCRU/i.test(t) && /Bibliotecă/.test(t) && /Antrenament/.test(t) && /Elocvență/.test(t), 'hub: ' + t.slice(0, 400));
    const sel = page.locator('#focus-track'); const values = await sel.locator('option').evaluateAll(o => o.map(x => x.value));
    assert(values.length >= 2, 'alegerea modulului are prea puține opțiuni: ' + values);
    await sel.selectOption(values[1]); await page.waitForTimeout(450);
    const prefs = JSON.parse(await page.evaluate(() => localStorage.getItem('learningapp.prefs.v1') || '{}'));
    assert(prefs.focusTrack === values[1], 'modulul ales nu s-a păstrat: ' + JSON.stringify(prefs));
    for (const [r, nav] of [['library', 'Învață'], ['practice', 'Învață'], ['elocventa/vocabular', 'Învață'], ['search/memorie', 'Învață'], ['echipa/blocaj', 'Echipa'], ['echipa/import', 'Echipa'], ['journal', 'Progres'], ['today', 'Astăzi']]) {
      await go(page, r); assert(await current(page, 'mobile-nav') === nav, r + ' evidențiază ' + await current(page, 'mobile-nav'));
    }
    await go(page, 'settings'); assert(await current(page, 'mobile-nav') === null, 'Setările evidențiază o destinație');
    assert(/Datele echipei \(calificări, pontaj\) nu intră în backup/.test(await mainText(page)), 'Setările nu spun că datele echipei nu intră în backup');
  });

  await test('datele echipei: salvarea într-un fișier, anularea, ștergerea', async () => {
    await go(page, 'echipa');
    await page.locator('main details summary', { hasText: 'Datele echipei' }).click();
    const [dl] = await Promise.all([page.waitForEvent('download'), click(page, 'Salvează echipa într-un fișier')]);
    const saved = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    assert(saved.format === 'learningapp.team' && saved.people.length === 8, 'fișierul salvat');
    await click(page, 'Șterge datele echipei');
    assert(/Încarcă echipa/.test(await mainText(page)) && await teamOf(page) === null, 'ștergerea');
    const file = path.join(DIR, 'echipa.json'); fs.writeFileSync(file, JSON.stringify(saved));
    await go(page, 'echipa/import');
    await page.locator('#team-file').setInputFiles(file); await page.waitForTimeout(800);
    assert(await hash(page) === '#echipa' && (await teamOf(page))?.people.length === 8, 'refacerea din fișier');
    const target = (await teamOf(page)).settings.target;
    await go(page, 'echipa/instruire'); await page.locator('main select#team-target').selectOption(String(target === 5 ? 4 : 5)); await page.waitForTimeout(450);
    assert((await teamOf(page)).settings.target !== target, 'ținta nu s-a schimbat');
    await go(page, 'echipa'); await page.locator('main details summary', { hasText: 'Datele echipei' }).click();
    await click(page, 'Anulează ultima modificare');
    assert((await teamOf(page)).settings.target === target, 'anularea nu a revenit la versiunea anterioară');
  });

  await test('fișiere greșite: mesaj clar, fără erori (xls vechi, text fără tabel)', async () => {
    await go(page, 'echipa/import');
    await page.locator('#team-file').setInputFiles({ name: 'vechi.xls', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]) });
    await page.waitForTimeout(700);
    const n1 = await page.locator('#toast').innerText();
    assert(/Excel vechi \(\.xls\)/.test(n1), 'mesajul pentru .xls: ' + n1);
    await page.locator('#team-file').setInputFiles({ name: 'note.csv', mimeType: 'text/csv', buffer: Buffer.from('a;b\n1;2\n') });
    await page.waitForTimeout(700);
    assert(/Nu am recunoscut tabelul/.test(await mainText(page)), 'un CSV fără tabel nu e semnalat');
  });

  await test('offline: după reîncărcare fără rețea, Echipa și Învață funcționează', async () => {
    await page.waitForFunction(() => navigator.serviceWorker?.controller, null, { timeout: 15000 });
    await ctx.setOffline(true); await page.reload(); await page.waitForTimeout(1500);
    await go(page, 'echipa'); assert(/Repartizarea propusă/.test(await mainText(page)), 'Echipa offline: ' + (await mainText(page)).slice(0, 200));
    await go(page, 'echipa/blocaj'); assert(/Am un blocaj/.test(await mainText(page)), 'blocaj offline');
    await go(page, 'invata'); assert(/MODULUL MEU DE LUCRU/i.test(await mainText(page)), 'Învață offline');
    await ctx.setOffline(false);
  });

  await test('desktop (1280 px): bara laterală cu aceleași patru destinații, fără depășire orizontală', async () => {
    const d = await browser.newContext({ viewport: { width: 1280, height: 860 } }), dp = await open(d, URL);
    const labels = (await dp.locator('#desktop-nav .nav-item').allInnerTexts()).map(s => s.trim());
    assert(JSON.stringify(labels) === JSON.stringify(['Astăzi', 'Învață', 'Echipa', 'Progres']), 'bara laterală: ' + labels);
    for (const r of ['today', 'invata', 'echipa', 'echipa/import', 'progress']) { await go(dp, r); await noOverflow(dp, 'desktop ' + r); }
    assert(!dp.errors.length, dp.errors.join('\n')); await d.close();
  });

  await test('fără erori de consolă', async () => { assert(!page.errors.length, page.errors.join('\n')); });

  await browser.close(); await server.close();
  const failed = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - failed}/${results.length} scenarii H trecute`);
  process.exit(failed ? 1 : 0);
})().catch(async e => { console.error(e); try { await browser?.close(); await server?.close(); } catch {} process.exit(1); });
