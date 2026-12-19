// Spreadsheet reader (xlsx.js): real ZIP/XML bytes built in memory, CSV variants, refusals with clear messages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSpreadsheetBytes, parseCSV, parseSheetXml, SheetError, SHEET_LIMITS, colIndex, colName } from '../xlsx.js';
import { xlsx, zip } from './helpers/xlsx-fixture.js';

test('xlsx: foi, texte partajate, numere, valori logice, celule îmbinate, foi ascunse', async () => {
  const bytes = await xlsx([
    { name: 'Matrice', rows: [['Linia 1', null, 'Linia 2'], ['Nume', 'Post 10', 'Post 20'], ['Operator A & B', 3, 'x'], ['Operator C', 0.75, true]], merges: ['A1:B1'] },
    { name: 'Ascunsă', rows: [['nimic']], hidden: true },
  ]);
  const r = await readSpreadsheetBytes(bytes, 'test.xlsx');
  assert.equal(r.kind, 'xlsx');
  assert.deepEqual(r.sheets.map(s => [s.name, s.hidden]), [['Matrice', false], ['Ascunsă', true]]);
  const rows = r.sheets[0].rows;
  assert.deepEqual(rows[0], ['Linia 1', 'Linia 1', 'Linia 2'], 'celula îmbinată A1:B1 se copiază în B1');
  assert.deepEqual(rows[2], ['Operator A & B', 3, 'x']);
  assert.deepEqual(rows[3], ['Operator C', 0.75, true]);
});

test('xlsx: texte inline, rânduri lipsă și coloane sărite', async () => {
  const bytes = await xlsx([{ name: 'S', inline: true, rows: [['a', null, 'c'], [], [null, 'z']] }]);
  const rows = (await readSpreadsheetBytes(bytes)).sheets[0].rows;
  assert.deepEqual(rows[0], ['a', null, 'c']);
  assert.deepEqual(rows[1], []);
  assert.deepEqual(rows[2], [null, 'z']);
});

test('xml: entități, rich text, coduri _xHHHH_ și caractere numerice', () => {
  const shared = [];
  const xml = '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><r><t>Ion</t></r><r><t xml:space="preserve"> &amp; Ana</t></r></is></c><c r="C1" t="str"><v>a_x0020_b &#259;</v></c></row></sheetData>';
  const { rows } = parseSheetXml(xml, shared);
  assert.deepEqual(rows[0], ['Ion & Ana', null, 'a b ă']);
  assert.equal(colIndex('A'), 0); assert.equal(colIndex('Z'), 25); assert.equal(colIndex('AA'), 26); assert.equal(colName(27), 'AB');
});

test('xlsx: limita de rânduri taie foaia și o marchează', async () => {
  const rows = Array.from({ length: SHEET_LIMITS.rows + 5 }, (_, i) => ['r' + i]);
  const r = await readSpreadsheetBytes(await xlsx([{ name: 'Mare', rows }]));
  assert.equal(r.sheets[0].rows.length, SHEET_LIMITS.rows);
  assert.equal(r.sheets[0].truncated, true);
});

test('refuzuri cu mesaj clar: .xls vechi, parolă, arhivă stricată, gol, extensie falsă', async () => {
  const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
  await assert.rejects(readSpreadsheetBytes(ole, 'vechi.xls'), e => e instanceof SheetError && /\.xls/.test(e.message));
  const locked = await zip([{ name: 'xl/workbook.xml', text: '<workbook/>' }, { name: 'xl/_rels/workbook.xml.rels', text: '<Relationships/>' }], { encryptFlag: true });
  await assert.rejects(readSpreadsheetBytes(locked, 'p.xlsx'), e => e instanceof SheetError && /parolă/.test(e.message));
  const broken = (await xlsx([{ name: 'S', rows: [['a']] }])).slice(0, 60);
  await assert.rejects(readSpreadsheetBytes(broken, 'b.xlsx'), e => e instanceof SheetError);
  await assert.rejects(readSpreadsheetBytes(new Uint8Array(0)), /gol/);
  await assert.rejects(readSpreadsheetBytes(new TextEncoder().encode('Nume;Post\nA;1'), 'fals.xlsx'), /extensia/);
});

test('csv: punct și virgulă, ghilimele, CRLF, BOM, zecimale cu virgulă', async () => {
  const text = '\ufeffNume;Post 10;"Post; 20"\r\n"Popa ""Mic""";3;0,75\r\nIon;;x\r\n';
  const r = await readSpreadsheetBytes(new TextEncoder().encode(text), 'echipa.csv');
  assert.equal(r.kind, 'csv'); assert.equal(r.sheets[0].name, 'echipa');
  assert.deepEqual(r.sheets[0].rows, [['Nume', 'Post 10', 'Post; 20'], ['Popa "Mic"', 3, 0.75], ['Ion', null, 'x']]);
  assert.deepEqual(parseCSV('a,b\n1,2'), [['a', 'b'], [1, 2]]);
  assert.deepEqual(parseCSV('a\tb\n1\t2'), [['a', 'b'], [1, 2]]);
});

test('csv în codarea Windows (cp1250) se citește corect', async () => {
  // S-sedilă, t, e, f, a, n ; T-sedilă, a, r, a în windows-1250 (S-sedilă = 0xAA, T-sedilă = 0xDE): cum le scrie Excelul vechi
  const bytes = new Uint8Array([0xaa, 0x74, 0x65, 0x66, 0x61, 0x6e, 0x3b, 0xde, 0x61, 0x72, 0x61, 0x0a, 0x31, 0x3b, 0x32]);
  const r = await readSpreadsheetBytes(bytes, 'vechi.csv');
  assert.deepEqual(r.sheets[0].rows[0], ['\u015Etefan', '\u0162ara'], 'literele cu sedilă din cp1250 sunt decodate exact');
});
