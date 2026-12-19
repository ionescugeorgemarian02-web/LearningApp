// Reads spreadsheets the user picks on the phone (.xlsx / .xlsm / .csv), entirely on the device: no network, no library.
// Only cell values are read: formulas, macros, styles and links are never evaluated. Size limits protect the phone from
// very large or hostile files (a "zip bomb" is stopped while it is being decompressed).
// Browser and Node ≥ 18 (DecompressionStream, Blob, Response, TextDecoder are built in), so the same code is unit-tested.

export const SHEET_LIMITS = Object.freeze({ fileBytes: 20 * 1024 * 1024, entryBytes: 60 * 1024 * 1024, rows: 5000, cols: 400, cells: 1500000 });

export class SheetError extends Error { constructor(message) { super(message); this.name = 'SheetError'; } }

// ---------------------------------------------------------------- zip
function zipEntries(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new SheetError('Fișierul nu este un registru Excel .xlsx valid (poate fi deteriorat).');
  const n = dv.getUint16(eocd + 10, true), dec = new TextDecoder('utf-8'), files = new Map();
  let p = dv.getUint32(eocd + 16, true);
  for (let k = 0; k < n; k++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) throw new SheetError('Arhiva .xlsx este deteriorată.');
    const flags = dv.getUint16(p + 8, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    files.set(name, { flags, method: dv.getUint16(p + 10, true), csize: dv.getUint32(p + 20, true), usize: dv.getUint32(p + 24, true), off: dv.getUint32(p + 42, true) });
    p += 46 + nlen + xlen + clen;
  }
  return files;
}

async function inflateRaw(data, max) {
  if (typeof DecompressionStream === 'undefined') throw new SheetError('Browserul acesta nu poate deschide fișiere .xlsx. Salvează foaia ca CSV (în Excel: Salvare ca → CSV) și importă fișierul CSV.');
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const chunks = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) { try { await reader.cancel(); } catch { /* ignore */ } throw new SheetError('Fișierul este prea mare după dezarhivare. Păstrează în el doar foaia de care ai nevoie.'); }
    chunks.push(value);
  }
  const out = new Uint8Array(total); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

async function entryText(u8, files, name) {
  const e = files.get(name);
  if (!e) return null;
  if (e.flags & 1) throw new SheetError('Fișierul este protejat cu parolă. Salvează o copie fără parolă și importă copia.');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (e.off + 30 > u8.length || dv.getUint32(e.off, true) !== 0x04034b50) throw new SheetError('Arhiva .xlsx este deteriorată.');
  const start = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true);
  if (start + e.csize > u8.length) throw new SheetError('Arhiva .xlsx este incompletă (descărcare întreruptă?).');
  const data = u8.subarray(start, start + e.csize);
  let out;
  if (e.method === 0) out = data;
  else if (e.method === 8) out = await inflateRaw(data, SHEET_LIMITS.entryBytes);
  else throw new SheetError('Arhiva .xlsx folosește o compresie necunoscută.');
  return new TextDecoder('utf-8').decode(out);
}

// ---------------------------------------------------------------- xml helpers
export function xmlDecode(s) {
  return String(s).replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (m, g) => {
    if (g === 'lt') return '<'; if (g === 'gt') return '>'; if (g === 'amp') return '&'; if (g === 'quot') return '"'; if (g === 'apos') return "'";
    const cp = g[1] === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
  }).replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
}
const attr = (s, name) => { const m = new RegExp('(?:^|\\s)' + name + '="([^"]*)"').exec(s); return m ? xmlDecode(m[1]) : null; };
export function colIndex(letters) { let n = 0; for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }
export function colName(i) { let s = '', n = i + 1; while (n > 0) { const k = (n - 1) % 26; s = String.fromCharCode(65 + k) + s; n = (n - 1 - k) / 26; } return s; }
const runs = inner => { let s = ''; const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g; let m; while ((m = re.exec(inner))) s += m[1]; return xmlDecode(s); };

function parseShared(xml) {
  const out = [];
  if (!xml) return out;
  const re = /<si>([\s\S]*?)<\/si>|<si\/>/g; let m;
  while ((m = re.exec(xml))) out.push(m[1] === undefined ? '' : runs(m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')));
  return out;
}

// One worksheet → array of rows (0-based), each an array of string | number | boolean | null. Merged ranges carry the
// top-left value into every cell of the range (headers are often merged).
export function parseSheetXml(xml, shared, budget = { cells: SHEET_LIMITS.cells }) {
  const rows = []; let truncated = false;
  const rr = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g; let mr, rowNo = -1;
  while ((mr = rr.exec(xml))) {
    const ra = attr(mr[1], 'r'); rowNo = ra ? parseInt(ra, 10) - 1 : rowNo + 1;
    if (!mr[2]) continue;
    if (rowNo >= SHEET_LIMITS.rows) { truncated = true; break; }
    const rc = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let mc, colNo = -1;
    while ((mc = rc.exec(mr[2]))) {
      const a = mc[1], ref = attr(a, 'r');
      if (ref) { const mm = /^([A-Z]+)/.exec(ref); colNo = mm ? colIndex(mm[1]) : colNo + 1; } else colNo++;
      if (colNo >= SHEET_LIMITS.cols) { truncated = true; continue; }
      const inner = mc[2] || '', t = attr(a, 't') || 'n';
      let value = null;
      if (t === 'inlineStr') { const mi = /<is>([\s\S]*?)<\/is>/.exec(inner); value = mi ? runs(mi[1]) : null; }
      else {
        const mv = /<v>([\s\S]*?)<\/v>/.exec(inner);
        if (mv) {
          const raw = mv[1];
          if (t === 's') value = shared[parseInt(raw, 10)] ?? null;
          else if (t === 'str' || t === 'd') value = xmlDecode(raw);
          else if (t === 'b') value = raw === '1';
          else if (t === 'e') value = null;
          else { const num = Number(raw); value = Number.isFinite(num) ? num : xmlDecode(raw); }
        }
      }
      if (typeof value === 'string') { value = value.trim(); if (!value) value = null; }
      if (value === null) continue;
      if (--budget.cells < 0) throw new SheetError('Fișierul are prea multe celule pentru telefon. Păstrează în el doar foaia de care ai nevoie.');
      (rows[rowNo] ??= [])[colNo] = value;
    }
  }
  const mergeRe = /<mergeCell\b[^>]*\bref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g; let mm;
  while ((mm = mergeRe.exec(xml))) {
    const c0 = colIndex(mm[1]), r0 = parseInt(mm[2], 10) - 1, c1 = Math.min(colIndex(mm[3]), SHEET_LIMITS.cols - 1), r1 = Math.min(parseInt(mm[4], 10) - 1, SHEET_LIMITS.rows - 1);
    const v = rows[r0]?.[c0];
    if (v === undefined || v === null || (r1 - r0 + 1) * (c1 - c0 + 1) > 400) continue;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (rows[r]?.[c] === undefined) (rows[r] ??= [])[c] = v;
  }
  const out = [];
  for (let r = 0; r < rows.length; r++) { const row = rows[r] || []; const dense = []; for (let c = 0; c < row.length; c++) dense.push(row[c] === undefined ? null : row[c]); out.push(dense); }
  return { rows: out, truncated };
}

async function readXlsx(u8) {
  const files = zipEntries(u8);
  const wb = await entryText(u8, files, 'xl/workbook.xml'), rels = await entryText(u8, files, 'xl/_rels/workbook.xml.rels');
  if (!wb || !rels) throw new SheetError('Fișierul nu pare să fie un registru Excel (.xlsx).');
  const relMap = new Map(); let m;
  const re = /<Relationship\b([^>]*)\/?>/g;
  while ((m = re.exec(rels))) {
    const id = attr(m[1], 'Id'), tg = attr(m[1], 'Target');
    if (id && tg) relMap.set(id, tg.startsWith('/') ? tg.slice(1) : 'xl/' + tg.replace(/^\.\//, ''));
  }
  const shared = parseShared(await entryText(u8, files, 'xl/sharedStrings.xml'));
  const sheets = [], budget = { cells: SHEET_LIMITS.cells }, rs = /<sheet\b([^>]*)\/?>/g;
  while ((m = rs.exec(wb))) {
    const name = attr(m[1], 'name'), rid = attr(m[1], 'r:id'), state = attr(m[1], 'state');
    const path = rid && relMap.get(rid);
    if (!name || !path || !files.has(path)) continue;
    const xml = await entryText(u8, files, path);
    const { rows, truncated } = parseSheetXml(xml || '', shared, budget);
    sheets.push({ name, hidden: state === 'hidden' || state === 'veryHidden', rows, truncated });
  }
  if (!sheets.length) throw new SheetError('Registrul nu conține foi de calcul cu date.');
  return sheets;
}

// ---------------------------------------------------------------- csv
const NUM_RE = /^-?\d+(?:[.,]\d+)?$/;
export function parseCSV(text) {
  const lines = text.split(/\r\n|\n|\r/).slice(0, 5);
  const count = (d) => lines.reduce((n, l) => n + (l.split(d).length - 1), 0);
  const delim = [';', '\t', ','].map(d => [d, count(d)]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false, i = 0;
  const push = () => { const s = cell.trim(); row.push(s === '' ? null : NUM_RE.test(s) ? Number(s.replace(',', '.')) : s); cell = ''; };
  while (i < text.length) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"' && cell.trim() === '') { q = true; cell = ''; }
    else if (ch === delim) push();
    else if (ch === '\n' || ch === '\r') { push(); rows.push(row); row = []; if (ch === '\r' && text[i + 1] === '\n') i++; if (rows.length >= SHEET_LIMITS.rows) break; }
    else cell += ch;
    i++;
  }
  if (cell !== '' || row.length) { push(); rows.push(row); }
  return rows.map(r => r.slice(0, SHEET_LIMITS.cols));
}

function decodeText(u8) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(u8); }
  catch { try { text = new TextDecoder('windows-1250').decode(u8); } catch { throw new SheetError('Textul fișierului nu poate fi citit. Salvează-l ca „CSV UTF-8” și încearcă din nou.'); } }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** Reads a spreadsheet given as bytes. @returns {Promise<{kind:'xlsx'|'csv', sheets:{name,hidden,rows,truncated}[]}>} */
export async function readSpreadsheetBytes(u8, fileName = '') {
  if (!(u8 instanceof Uint8Array) || !u8.length) throw new SheetError('Fișierul este gol.');
  if (u8.length > SHEET_LIMITS.fileBytes) throw new SheetError('Fișierul depășește 20 MB. Păstrează în el doar foaia de care ai nevoie.');
  if (u8[0] === 0x50 && u8[1] === 0x4b) return { kind: 'xlsx', sheets: await readXlsx(u8) };
  if (u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0) throw new SheetError('Este un fișier Excel vechi (.xls) sau unul protejat cu parolă. Deschide-l în Excel și salvează-l ca .xlsx fără parolă (sau CSV), apoi importă-l din nou.');
  if (/\.(xlsx|xlsm)$/i.test(fileName)) throw new SheetError('Fișierul are extensia .xlsx, dar conținutul nu este un registru Excel.');
  const text = decodeText(u8);
  if (/[\u0000-\u0008]/.test(text.slice(0, 2000))) throw new SheetError('Fișierul nu este un tabel (Excel .xlsx sau CSV).');
  return { kind: 'csv', sheets: [{ name: fileName.replace(/\.[^.]+$/, '') || 'CSV', hidden: false, rows: parseCSV(text), truncated: false }] };
}

/** Reads a File chosen in an <input type=file>. */
export async function readSpreadsheet(file) {
  if (!file) throw new SheetError('Nu ai ales niciun fișier.');
  if (file.size > SHEET_LIMITS.fileBytes) throw new SheetError('Fișierul depășește 20 MB. Păstrează în el doar foaia de care ai nevoie.');
  return readSpreadsheetBytes(new Uint8Array(await file.arrayBuffer()), file.name || '');
}
