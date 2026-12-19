// Team tool (team.js, team-store.js): matrix and timesheet detection on realistic fictional files, placement optimality,
// replacements, coverage, training suggestions, validation and local storage. All names are invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSpreadsheetBytes } from '../xlsx.js';
import {
  guessLevels, guessCode, detectMatrix, detectRoster, detectBook, rosterDates, applyMatrix, applyRoster, emptyTeam, normalizeTeam,
  expected, dayState, withDay, shiftOptions, hungarian, allocate, planFor, placementOf, withoutPerson, optionsFor, applyOption,
  coverage, trainingPlan, demoTeam, levelOf, setLevel, updateStation, moveStation, addPerson, addStation, removePerson, removeStation,
  sameName, TeamError, levelToken, rosterToken, clean,
} from '../team.js';
import { TeamStore } from '../team-store.js';
import { MemoryBackend } from './helpers/memory-backend.js';
import { xlsx } from './helpers/xlsx-fixture.js';

// A qualification matrix as plants often keep it: title, a line row over the workstations, a numbering column, a crew
// column, a summary column, a legend at the bottom and one person written twice.
const MATRIX_ROWS = [
  ['Matrice de polivalență — secția exemplu'],
  [],
  [null, null, null, 'Linia 1', 'Linia 1', 'Linia 2', 'Linia 2', null],
  ['Nr. crt', 'Nume și prenume', 'Schimb', 'Post 10', 'Post 20', 'Post 10', 'Ambalare', 'Total'],
  [1, 'Operator Alfa', 'Sch 1', 'O', 'U', null, null, 2],
  [2, 'Tehnician Bravo', 'Sch 1', 'U', 'L', 'I', null, 2],
  [3, 'Sudor Delta', 'Sch 2', null, 'U', 'U', 'U', 3],
  [4, 'Reglor Ecou (1234)', 'Sch 2', 'I', null, 'O', 'U', 2],
  [5, 'Operator Foxtrot', 'Sch 3', 'U', 'U', 'U', 'L', 3],
  [6, 'Operator Alfa', 'Sch 1', 'O', 'U', null, null, 2],
  [],
  ['Legendă: I = în instruire, L = cu sprijin, U = autonom, O = poate instrui'],
];

async function matrixSheets() { return (await readSpreadsheetBytes(await xlsx([{ name: 'Polivalență', rows: MATRIX_ROWS }]), 'matrice.xlsx')).sheets; }
const ILUO = new Map([['I', 1], ['L', 2], ['U', 3], ['O', 4]]);

async function baseTeam() {
  const sheets = await matrixSheets(), found = detectMatrix(sheets);
  return applyMatrix(emptyTeam(), found, sheets, ILUO, { file: 'matrice.xlsx' }).team;
}
const pid = (team, name) => team.people.find(p => p.name.startsWith(name)).id;
const sid = (team, name) => team.stations.find(s => s.name === name).id;

test('niveluri: ILUO, cifre 0–4, fracții, procente, simboluri și bife', () => {
  const g = toks => guessLevels(new Map(toks.map(t => [t, 1])));
  assert.deepEqual([...g(['I', 'L', 'U', 'O'])], [['I', 1], ['L', 2], ['U', 3], ['O', 4]]);
  assert.deepEqual([...g(['0', '1', '2', '3', '4'])].map(x => x[1]), [0, 1, 2, 3, 4]);
  assert.deepEqual([...g(['0.25', '0.5', '0.75', '1'])].map(x => x[1]), [1, 2, 3, 4], 'fracțiile: 1 = 100%');
  assert.deepEqual([...g(['25', '50', '75', '100'])].map(x => x[1]), [1, 2, 3, 4]);
  assert.deepEqual([...g(['75%', '●', '◑', 'X', '-'])].map(x => x[1]), [3, 4, 2, 3, 0]);
  assert.equal(g(['O']).get('O'), null, '„O” singur e ambiguu: întreabă utilizatorul');
  assert.equal(g(['A']).get('A'), null);
  assert.equal(levelToken(0.75), '0.75'); assert.equal(levelToken(' u '), 'U');
});

test('matricea: găsește oamenii, posturile cu linia, schimbul; ignoră numărul curent, totalul, legenda și dublura', async () => {
  const f = detectMatrix(await matrixSheets());
  assert.ok(f, 'matricea nu a fost găsită');
  assert.equal(f.headerRow, 3);
  assert.deepEqual(f.stations.map(s => s.name), ['Linia 1 · Post 10', 'Linia 1 · Post 20', 'Linia 2 · Post 10', 'Linia 2 · Ambalare']);
  assert.deepEqual(f.people.map(p => p.name), ['Operator Alfa', 'Tehnician Bravo', 'Sudor Delta', 'Reglor Ecou (1234)', 'Operator Foxtrot']);
  assert.equal(f.duplicates, 1);
  assert.deepEqual(f.people.map(p => p.crew), ['Sch 1', 'Sch 1', 'Sch 2', 'Sch 2', 'Sch 3']);
  assert.deepEqual([...f.tokens.keys()].sort(), ['I', 'L', 'O', 'U']);
});

test('matricea: rândul liniei îmbinat deasupra antetului și coloana de schimb nu păcălesc detecția', async () => {
  // "Linia 1" merged over three columns looks like a header with repeated names, and the crew codes look like names
  const P = ['Operator A', 'Operator B', 'Operator C', 'Operator D', 'Operator E', 'Operator F'];
  const rows = [
    ['Matricea de calificări'],
    [null, null, null, 'Linia 1', null, null, 'Linia 2', null, null],
    ['Nr.', 'Nume', 'Schimb', 'Post 10', 'Post 20', 'Control', 'Post 10', 'Post 20', 'Total'],
    ...P.map((n, i) => [i + 1, n, i < 3 ? 'Sch 1' : 'Sch 2', 'U', i % 2 ? 'L' : 'O', '', 'U', 'I', 3]),
  ];
  const sheets = (await readSpreadsheetBytes(await xlsx([{ name: 'Matrice', rows, merges: ['D2:F2', 'G2:I2'] }]), 'm.xlsx')).sheets;
  const f = detectMatrix(sheets);
  assert.equal(f.headerRow, 2, 'antetul este rândul cu posturile, nu rândul liniei');
  assert.deepEqual(f.people.map(p => p.name), P);
  assert.deepEqual(f.people.map(p => p.crew), ['Sch 1', 'Sch 1', 'Sch 1', 'Sch 2', 'Sch 2', 'Sch 2']);
  assert.deepEqual(f.stations.map(s => s.name), ['Linia 1 · Post 10', 'Linia 1 · Post 20', 'Linia 1 · Control', 'Linia 2 · Post 10', 'Linia 2 · Post 20']);
  assert.equal(detectBook(sheets, 'm.xlsx').kind, 'matrix');
});

test('fișierul: pontajul nu e luat drept matrice; un registru cu ambele foi le găsește pe amândouă', async () => {
  const roster = (await readSpreadsheetBytes(await xlsx([{ name: 'Decembrie', rows: timesheetRows() }]), 'pontaj.xlsx')).sheets;
  const b = detectBook(roster, 'pontaj.xlsx');
  assert.equal(b.kind, 'roster', 'zilele lunii nu sunt posturi');
  assert.ok(!b.matrix || b.matrix.dayLike, 'o „matrice” găsită în pontaj trebuie marcată ca zile');
  // codes 1/2 only (they look like levels 1–2) and a title without the month: still a timesheet
  const days = Array.from({ length: 30 }, (_, i) => i + 1);
  const codes = [['Nume', ...days], ...['Operator A', 'Operator B', 'Operator C', 'Operator D'].map((n, i) => [n, ...days.map(d => (d + i) % 4 ? String(1 + (i % 2)) : '')])];
  const b2 = detectBook((await readSpreadsheetBytes(await xlsx([{ name: 'Foaie1', rows: codes }]), 'p.xlsx')).sheets, 'p.xlsx');
  assert.equal(b2.kind, 'roster');
  const both = (await readSpreadsheetBytes(await xlsx([{ name: 'Decembrie', rows: timesheetRows() }, { name: 'Polivalență', rows: MATRIX_ROWS }]), 'tot.xlsx')).sheets;
  const b3 = detectBook(both, 'tot.xlsx');
  assert.equal(b3.matrix.sheetName, 'Polivalență', 'matricea adevărată din a doua foaie');
  assert.equal(b3.roster.sheetName, 'Decembrie');
  assert.equal(b3.matrix.dayLike, false);
});

test('importul matricei: niveluri, setările posturilor păstrate la reimport, raport', async () => {
  const sheets = await matrixSheets(), f = detectMatrix(sheets);
  assert.throws(() => applyMatrix(emptyTeam(), f, sheets, new Map([['I', 1]])), TeamError, 'un cod nelămurit oprește importul');
  const { team, report } = applyMatrix(emptyTeam(), f, sheets, ILUO, { file: 'matrice.xlsx' });
  assert.equal(report.people, 5); assert.equal(report.stations, 4); assert.equal(report.newPeople, 5);
  assert.equal(levelOf(team, pid(team, 'Operator Alfa'), sid(team, 'Linia 1 · Post 10')), 4);
  assert.equal(levelOf(team, pid(team, 'Tehnician Bravo'), sid(team, 'Linia 2 · Post 10')), 1);
  const s20 = sid(team, 'Linia 1 · Post 20');
  const edited = updateStation(team, s20, { need: 2, critical: true });
  const again = applyMatrix(edited, f, sheets, ILUO, { file: 'matrice.xlsx' });
  const st = again.team.stations.find(s => s.id === s20);
  assert.equal(st.need, 2); assert.equal(st.critical, true, 'setările postului rămân la reimport');
  assert.equal(again.report.newPeople, 0); assert.equal(again.report.removedPeople, 0);
  const only3 = applyMatrix(team, f, sheets, ILUO, { stationCols: new Set([f.stations[0].col, f.stations[1].col]) });
  assert.equal(only3.team.stations.length, 2, 'coloanele debifate nu devin posturi');
});

test('nume: aceeași persoană în fișiere diferite', () => {
  assert.ok(sameName('POPESCU ION', 'Ion Popescu'));
  assert.ok(sameName('Popescu I.', 'Ion Popescu'));
  assert.ok(sameName('Ștefănescu Ana', 'Stefanescu ANA'));
  assert.ok(!sameName('Popescu I.', 'Ana Popescu'));
  assert.ok(!sameName('Popescu Ion', 'Popescu Ion Marian'));
  // the cedilla letters of old Windows files become the comma letters; matching ignores diacritics anyway
  assert.equal(clean('\u015Etef\u0103nescu \u0163\u0103ran'), '\u0218tef\u0103nescu \u021B\u0103ran');
  assert.ok(sameName('\u015Etef\u0103nescu Ana', 'Ștefănescu Ana'));
});

// A monthly timesheet: title with the month, day numbers 1..31, a weekday row, initials instead of first names.
function timesheetRows() {
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const row = (name, f) => [name, ...days.map(f)];
  return [
    ['Pontaj decembrie 2026'],
    ['Nume', ...days],
    [null, ...days.map(d => ['Ma', 'Mi', 'J', 'V', 'S', 'D', 'L'][(d - 1) % 7])],
    row('Alfa O.', d => d === 19 ? 'S1' : d % 7 === 5 ? null : 8),
    row('Bravo T.', d => d === 19 ? 'CO' : 8),
    row('Delta S.', d => d === 19 ? 'S2' : 12),
    row('Ecou R.', d => d === 19 ? 'S2' : 'CM'),
    row('Foxtrot O.', d => d === 19 ? 'S3' : 8),
    row('Golf Z.', () => 8),
  ];
}

test('pontajul: zilele, luna din titlu, codurile, potrivirea pe inițiale; fără motivul absenței', async () => {
  const team = await baseTeam();
  const sheets = (await readSpreadsheetBytes(await xlsx([{ name: 'Decembrie', rows: timesheetRows() }]), 'pontaj.xlsx')).sheets;
  const f = detectRoster(sheets, 'pontaj.xlsx');
  assert.ok(f, 'pontajul nu a fost găsit');
  assert.equal(f.days.length, 31); assert.equal(f.month, 12); assert.equal(f.year, 2026);
  assert.equal(f.people.length, 6);
  const codes = new Map([...f.tokens.keys()].map(k => [k, guessCode(k)]));
  assert.deepEqual(Object.fromEntries(codes), { 8: 'w', S1: '1', CO: 'off', 12: 'w', S2: '2', CM: 'off', S3: '3' });
  assert.throws(() => applyRoster(team, f, sheets, new Map([['8', 'w']]), { month: 12, year: 2026 }), TeamError);
  const { team: t2, report } = applyRoster(team, f, sheets, codes, { month: 12, year: 2026, file: 'pontaj.xlsx' });
  assert.equal(report.matched, 5); assert.equal(report.unmatched, 1, 'persoana din pontaj fără calificări nu se adaugă');
  assert.equal(t2.people.length, 5);
  assert.equal(report.from, '2026-12-01'); assert.equal(report.to, '2026-12-31');
  const d19 = t2.roster['2026-12-19'];
  assert.equal(d19[pid(t2, 'Operator Alfa')], '1'); assert.equal(d19[pid(t2, 'Tehnician Bravo')], 'off'); assert.equal(d19[pid(t2, 'Operator Foxtrot')], '3');
  assert.equal(t2.roster['2026-12-05'][pid(t2, 'Operator Alfa')], 'off', 'celula goală = nu lucrează');
  assert.ok(!JSON.stringify(t2.roster).includes('CM'), 'motivul absenței (codul) nu se păstrează la persoană, doar «nu lucrează»');
  assert.throws(() => applyRoster(emptyTeam(), f, sheets, codes, { month: 12, year: 2026 }), /matricea/);
});

test('pontaj cu date Excel în antet și luni care se schimbă', () => {
  const serial = d => Math.round((Date.UTC(2026, 11, d) - Date.UTC(1899, 11, 30)) / 864e5);
  const rows = [['Nume', ...[25, 26, 27, 28, 29, 30, 31].map(serial)], ['Persoana Unu', 8, 8, null, 8, 'S2', 8, 8], ['Persoana Doi', 8, null, 8, 8, 8, 8, 8]];
  const f = detectRoster([{ name: 'S', rows }]);
  assert.ok(f); assert.equal(f.days.length, 7);
  assert.deepEqual(rosterDates(f), ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31']);
  const g = { days: [{ day: 30 }, { day: 31 }, { day: 1 }, { day: 2 }] };
  assert.deepEqual(rosterDates(g, 12, 2026), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.equal(guessCode('III'), '3'); assert.equal(guessCode('Sch 2'.toUpperCase()), '2'); assert.equal(guessCode('N'), null); assert.equal(guessCode('0'), 'off');
  assert.equal(rosterToken(7.5), '7.5');
});

test('cine e azi: pontaj pe schimburi, echipe fără pontaj, toată echipa', async () => {
  const team = await baseTeam();
  const sheets = (await readSpreadsheetBytes(await xlsx([{ name: 'Decembrie', rows: timesheetRows() }]))).sheets;
  const f = detectRoster(sheets), codes = new Map([...f.tokens.keys()].map(k => [k, guessCode(k)]));
  const t2 = applyRoster(team, f, sheets, codes, { month: 12, year: 2026 }).team;
  const e2 = expected(t2, '2026-12-19', '2');
  assert.deepEqual(e2.scheduled.map(id => t2.people.find(p => p.id === id).name).sort(), ['Reglor Ecou (1234)', 'Sudor Delta']);
  assert.equal(e2.source, 'roster');
  assert.ok(shiftOptions(t2, '2026-12-19').some(o => o.key === '3'));
  const noRoster = expected(team, '2026-12-19', '1');
  assert.equal(noRoster.source, 'crew'); assert.equal(noRoster.scheduled.length, 2, 'fără pontaj contează echipa (Sch 1)');
  assert.equal(expected(team, '2026-12-19', 'all').scheduled.length, 5);
  const day = dayState(team, '2026-12-19', '1');
  assert.equal(day.saved, false);
  const t3 = withDay(team, '2026-12-19', '1', { present: [pid(team, 'Operator Alfa')] });
  assert.deepEqual(dayState(t3, '2026-12-19', '1').present, [pid(team, 'Operator Alfa')]);
});

test('algoritmul maghiar dă costul minim (comparat cu căutarea completă)', () => {
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const perms = n => n === 0 ? [[]] : perms(n - 1).flatMap(p => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)]));
  for (let trial = 0; trial < 150; trial++) {
    const n = 1 + Math.floor(rnd() * 6), c = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.floor(rnd() * 50)));
    const best = Math.min(...perms(n).map(p => p.reduce((s, j, i) => s + c[i][j], 0)));
    const got = hungarian(c), cols = new Set(got);
    assert.equal(cols.size, n, 'fiecare coloană o singură dată');
    assert.equal(got.reduce((s, j, i) => s + c[i][j], 0), best);
  }
});

test('repartizarea: autonomi întâi, cei în instruire niciodată singuri, postul critic acoperit primul, polivalenții rămân rezervă', () => {
  const t = demoTeam(), all = t.people.map(p => p.id);
  const plan = allocate(t, { present: all });
  assert.equal(plan.uncovered.length, 0);
  for (const x of plan.slots) assert.ok(levelOf(t, x.personId, x.stationId) >= 3, 'cu 10 oameni, toate posturile au oameni autonomi');
  assert.equal(plan.free.length, 4);
  // three people only: the critical station (Linia 1 · Post 20) must be covered
  const few = allocate(t, { present: ['p3', 'p9', 'p6'] });
  assert.ok(few.slots.some(x => x.stationId === 's2' && x.personId), 'postul critic rămâne acoperit');
  assert.ok(!few.slots.some(x => x.personId === 'p9' && x.stationId === 's2'), 'cineva în instruire (nivel 1) nu e pus singur');
  // with support only when nobody autonomous is left, and flagged
  const sup = allocate(t, { present: ['p8'] });
  const s5 = sup.slots.find(x => x.personId === 'p8');
  assert.ok(s5); assert.ok(sup.support.includes('p8') || levelOf(t, 'p8', s5.stationId) >= 3);
  const two = allocate(updateStation(t, 's1', { need: 2 }), { present: all });
  assert.equal(two.slots.filter(x => x.stationId === 's1').length, 2);
  const offPlan = allocate(t, { present: all, off: ['s6'] });
  assert.ok(!offPlan.slots.some(x => x.stationId === 's6'), 'postul oprit azi nu primește oameni');
});

test('blocaj: lipsește cineva → cele mai puține mutări; post descoperit → opțiuni ordonate; aplicarea fixează alegerea', () => {
  const t = demoTeam(), date = '2026-12-19';
  const day = { present: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'], placed: {}, off: [] };
  const before = placementOf(planFor(t, day));
  const r = withoutPerson(t, day, 'p2');
  assert.ok(!r.present.includes('p2'));
  assert.ok(r.changes.length <= 3, 'mutări puține: ' + JSON.stringify(r.changes));
  assert.ok(r.plan.slots.some(x => x.stationId === 's2' && x.personId), 'postul critic rămas fără om e acoperit din nou');
  for (const c of r.changes) assert.notEqual(c.personId, 'p2');
  assert.equal(r.lostStation, before.p2);
  // uncovered station: options
  const small = { present: ['p1', 'p4', 'p6'], placed: {}, off: [] };
  const plan = planFor(t, small), unc = plan.uncovered.map(u => u.stationId);
  assert.ok(unc.length > 0);
  const opts = optionsFor(t, small, 's2');
  assert.ok(opts.length > 0);
  const kinds = opts.map(o => o.kind), rank = { free: 0, chain: 1, support: 3, 'other-shift': 5 };
  for (let i = 1; i < kinds.length; i++) assert.ok((rank[kinds[i - 1]] ?? 2) <= (rank[kinds[i]] ?? 2) + 1, 'ordine: ' + kinds);
  assert.ok(opts.some(o => o.kind === 'other-shift'), 'arată și cine știe postul din afara turei');
  const chain = opts.find(o => o.kind === 'chain');
  if (chain) {
    const t2 = applyOption(t, date, 'all', small, 's2', chain);
    const d2 = dayState(t2, date, 'all');
    assert.equal(d2.placed[chain.personId], 's2');
    assert.equal(placementOf(planFor(t2, d2))[chain.personId], 's2', 'alegerea șefului rămâne în plan');
  }
});

test('acoperirea și instruirea: riscuri pe post, propuneri pentru cei mai aproape de autonomie, vecini de linie', () => {
  const t = demoTeam(), cov = coverage(t);
  assert.equal(cov.target, 3);
  const r = id => cov.stations.find(x => x.stationId === id);
  assert.equal(r('s3').risk, 'mare', 'Linia 1 · Control are un singur om autonom');
  assert.equal(r('s1').risk, 'ok');
  assert.ok(['mare', 'mediu', 'critic'].includes(r('s3').risk));
  assert.ok(cov.index > 0 && cov.index < 1);
  const plan = trainingPlan(t);
  assert.ok(plan.length > 0);
  const perPerson = new Map(); for (const s of plan) perPerson.set(s.personId, (perPerson.get(s.personId) || 0) + 1);
  assert.ok([...perPerson.values()].every(n => n <= 2), 'cel mult două instruiri pe persoană');
  const forS3 = plan.filter(s => s.stationId === 's3');
  if (forS3.length) assert.equal(forS3[0].from, 2, 'întâi cine lucrează deja cu sprijin pe post');
  assert.ok(plan.some(s => s.from === 0 && /vecin/.test(s.why)) || plan.every(s => s.from > 0));
});

test('editări: niveluri, posturi, oameni, ordinea priorității', () => {
  let t = demoTeam();
  t = setLevel(t, 'p9', 's2', 3); assert.equal(levelOf(t, 'p9', 's2'), 3);
  t = setLevel(t, 'p9', 's2', 0); assert.equal(levelOf(t, 'p9', 's2'), 0);
  t = moveStation(t, 's2', -1); assert.equal(t.stations[0].id, 's2');
  t = addPerson(t, 'Operator Nou'); assert.ok(t.people.some(p => p.name === 'Operator Nou'));
  assert.throws(() => addPerson(t, 'operator nou'), TeamError);
  t = addStation(t, 'Linia 3 · Post 10'); const s7 = t.stations.find(s => s.name === 'Linia 3 · Post 10').id;
  t = withDay(t, '2026-12-19', 'all', { present: ['p1'], placed: { p1: s7 } });
  t = removeStation(t, s7); assert.ok(!Object.values(t.days['2026-12-19|all'].placed).includes(s7));
  t = removePerson(t, 'p1'); assert.ok(!t.days['2026-12-19|all'].present.includes('p1')); assert.ok(!t.levels.p1);
});

test('validare: format, identificatori necunoscuți, caractere ascunse, limite', () => {
  assert.throws(() => normalizeTeam({ format: 'altceva' }), TeamError);
  assert.throws(() => normalizeTeam({ format: 'learningapp.team', version: 9 }), TeamError);
  const raw = demoTeam();
  raw.people[0].name = 'Operator\u202E A\u0000';
  raw.levels.p1.s99 = 3; raw.levels.p2.s1 = 7; raw.levels.p77 = { s1: 3 };
  raw.roster = { '2026-12-19': { p1: '1', p77: 'w', p2: 'CM' }, 'nu-e-data': {} };
  raw.days = { '2026-12-19|2': { present: ['p1', 'p1', 'p77'], placed: { p1: 's1', p2: 's99' }, off: ['s1', 's99'] }, 'x|y': {} };
  raw.stations[0].need = 50; raw.settings.target = 0;
  const t = normalizeTeam(raw);
  assert.equal(t.people[0].name, 'Operator A');
  assert.ok(!('s99' in t.levels.p1)); assert.ok(!('s1' in t.levels.p2)); assert.ok(!t.levels.p77);
  assert.deepEqual(t.roster, { '2026-12-19': { p1: '1' } });
  assert.deepEqual(t.days['2026-12-19|2'], { present: ['p1'], placed: { p1: 's1' }, off: ['s1'] });
  assert.equal(t.stations[0].need, 9); assert.equal(t.settings.target, 3, 'o țintă invalidă revine la 3');
  const many = emptyTeam(); for (let i = 0; i < 120; i++) many.roster[`2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`] = {};
  assert.equal(Object.keys(normalizeTeam(many).roster).length, 93, 'se păstrează doar zilele recente');
});

test('stocarea locală: salvare, citire, anulare, ștergere; datele stricate sunt puse deoparte', async () => {
  const be = new MemoryBackend(), store = new TeamStore(be);
  assert.equal(await store.read(), null);
  const t = demoTeam();
  await store.save(t);
  assert.equal((await store.read()).people.length, 10);
  assert.equal(await store.hasPrevious(), false);
  await store.save(setLevel(t, 'p1', 's1', 0));
  assert.equal(await store.hasPrevious(), true);
  assert.equal(levelOf(await store.undo(), 'p1', 's1'), 4);
  await assert.rejects(store.save({ format: 'x' }), TeamError);
  be.setRaw('team', 'current', { format: 'learningapp.team', version: 99 });
  await assert.rejects(store.read(), /pus deoparte/);
  assert.ok(be.raw('team', 'quarantine'), 'copia stricată e păstrată');
  await store.clear();
  assert.equal(await store.read(), null); assert.equal(be.raw('team', 'quarantine'), undefined, 'ștergerea elimină tot');
});

test('exemplul este inventat (fără nume reale)', () => {
  const t = demoTeam();
  assert.ok(t.people.every(p => /^Operator [A-J]$/.test(p.name)));
  assert.match(t.sources.matrix.file, /inventat/);
});
