// Shift-team planning on the phone: qualification matrix + timesheet → who works today, who can cover which workstation,
// replacements (with chains) when someone is missing, coverage risks and training suggestions.
// Pure functions: no DOM, no storage, no network. The data comes only from files the user imports or edits on the device.
// The tool suggests; the shift leader decides (safety, rest periods and plant rules are outside what the app can check).

export const TEAM_FORMAT = 'learningapp.team';
export const TEAM_VERSION = 1;
export const TEAM_LIMITS = Object.freeze({ people: 400, stations: 200, rosterDays: 93, days: 60, need: 9, name: 80 });

// Levels follow the usual ILUO scale of qualification matrices (I = în instruire … O = poate instrui).
export const LEVELS = Object.freeze([
  Object.freeze({ v: 0, sym: '·', iluo: '', label: 'nu știe' }),
  Object.freeze({ v: 1, sym: '◔', iluo: 'I', label: 'în instruire' }),
  Object.freeze({ v: 2, sym: '◑', iluo: 'L', label: 'lucrează cu sprijin' }),
  Object.freeze({ v: 3, sym: '◕', iluo: 'U', label: 'autonom' }),
  Object.freeze({ v: 4, sym: '●', iluo: 'O', label: 'poate instrui' }),
]);
export const AUTONOMOUS = 3;
export const CODE_KINDS = Object.freeze({ w: 'lucrează (tura nu reiese)', 1: 'lucrează în schimbul 1', 2: 'lucrează în schimbul 2', 3: 'lucrează în schimbul 3', off: 'nu lucrează' });

export class TeamError extends Error { constructor(message) { super(message); this.name = 'TeamError'; } }

// ---------------------------------------------------------------- text helpers
const UNSAFE = /[\u0000-\u001F\u007F-\u009F\u061C\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF\uFFFD]/g;
// names keep the source spelling, except the old cedilla letters (from Windows files), which become the correct ș and ț
const COMMA = { '\u015E': '\u0218', '\u015F': '\u0219', '\u0162': '\u021A', '\u0163': '\u021B' };
export const clean = (s, max = TEAM_LIMITS.name) => String(s ?? '').replace(UNSAFE, ' ').replace(/[\u015E\u015F\u0162\u0163]/g, c => COMMA[c]).replace(/\s+/g, ' ').trim().slice(0, max);
export const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const nameKey = s => fold(s).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter(Boolean).sort().join(' ');
const nameTokens = s => fold(s).replace(/[^a-z ]/g, ' ').split(' ').filter(Boolean);
/** Same person in two files: same words in any order, or initials on one side («Popescu I.» = «Ion Popescu»). */
export function sameName(a, b) {
  const A = nameTokens(a), B = nameTokens(b);
  if (!A.length || A.length !== B.length) return false;
  const left = [...B];
  for (const x of A) {
    const i = left.findIndex(y => y === x || (x.length === 1 && y[0] === x) || (y.length === 1 && x[0] === y));
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return A.some(x => x.length > 1 && B.includes(x));
}
function findPerson(people, name) {
  const k = nameKey(name), exact = people.find(p => nameKey(p.name) === k);
  if (exact) return exact;
  const loose = people.filter(p => sameName(p.name, name));
  return loose.length === 1 ? loose[0] : null;
}
export const cellText = v => v === null || v === undefined ? '' : typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : typeof v === 'boolean' ? (v ? 'DA' : 'NU') : String(v).trim();
const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isoDate = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const validDate = s => typeof s === 'string' && DATE_RE.test(s) && isoDate(new Date(s + 'T12:00:00')) === s;

// ---------------------------------------------------------------- level tokens (qualification matrix)
export const levelToken = v => typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : typeof v === 'boolean' ? (v ? 'DA' : 'NU') : fold(v).toUpperCase();
const LEVEL_SYMBOLS = { '●': 4, '◕': 3, '◑': 2, '◐': 2, '◒': 2, '◓': 2, '◔': 1, '○': 0, '◯': 0 };
const YES = new Set(['X', 'V', '+', 'DA', 'YES', 'Y', 'OK', '✓', '✔', '√', '☑', '■']);
const NO = new Set(['0', '-', '—', '–', 'NU', 'NO', 'N/A', 'NA', '✗', '✘', '☐']);
const fracLevel = f => f >= 0.95 ? 4 : f >= 0.7 ? 3 : f >= 0.45 ? 2 : f >= 0.2 ? 1 : 0;
const PCT_OK = new Set([0, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100]);

function isLevelish(v) {
  if (v === null || v === undefined) return false;
  if (typeof v === 'boolean') return true;
  if (typeof v === 'number') return v >= 0 && (v <= 4 || (v <= 100 && PCT_OK.has(v)));
  const t = levelToken(v);
  if (YES.has(t) || NO.has(t) || t in LEVEL_SYMBOLS || ['I', 'L', 'U', 'O'].includes(t)) return true;
  if (/^\d{1,3}(?:[.,]\d+)?\s*%$/.test(t)) return true;
  if (/^[0-4](?:[.,]\d+)?$/.test(t)) return true;
  return /^[0-4]\s*\/\s*4$/.test(t);
}

/** Proposes a level (0–4) for every distinct token of the matrix, or null when the meaning cannot be guessed. */
export function guessLevels(tokens) {
  const keys = [...tokens.keys()];
  const nums = keys.map(k => /^\d+(?:\.\d+)?$/.test(k) ? Number(k) : null).filter(n => n !== null);
  const fraction = nums.some(n => n > 0 && n < 1 && !Number.isInteger(n));
  const percent = nums.some(n => n > 4);
  const iluo = keys.some(k => k === 'I' || k === 'L' || k === 'U');
  const out = new Map();
  for (const k of keys) {
    let g = null;
    if (k in LEVEL_SYMBOLS) g = LEVEL_SYMBOLS[k];
    else if (k === 'I') g = 1; else if (k === 'L') g = 2; else if (k === 'U') g = 3; else if (k === 'O') g = iluo ? 4 : null;
    else if (YES.has(k)) g = 3; else if (NO.has(k)) g = 0;
    else if (/^\d{1,3}(?:[.,]\d+)?\s*%$/.test(k)) g = fracLevel(parseFloat(k.replace(',', '.')) / 100);
    else if (/^[0-4]\s*\/\s*4$/.test(k)) g = Math.round(Number(k[0]));
    else if (/^\d+(?:\.\d+)?$/.test(k)) { const n = Number(k); g = fraction ? fracLevel(n) : percent ? fracLevel(n / 100) : n <= 4 && Number.isInteger(n) ? n : null; }
    out.set(k, g);
  }
  return out;
}

// ---------------------------------------------------------------- roster codes (timesheet)
export const rosterToken = v => typeof v === 'number' ? String(Math.round(v * 100) / 100) : fold(v).toUpperCase().replace(/\s+/g, ' ');
const OFF_CODES = new Set(['CO', 'CM', 'CFS', 'CS', 'CIC', 'CCC', 'CPI', 'CED', 'M', 'MAT', 'AM', 'BO', 'ABS', 'A', 'AB', 'NE', 'NEM', 'NM', 'NJ', 'AN', 'LIBER', 'LIB', 'L', 'LP', 'R', 'RL', 'REP', 'SL', 'SLM', 'SB', 'ST', 'CONCEDIU', 'MED', 'O', 'OFF']);
const WORK_CODES = new Set(['P', 'PR', 'PREZ', 'PREZENT', 'Z', 'ZI', 'OS', 'TL', 'W']);
/** 'w' | 'off' | '1' | '2' | '3' | null (unknown: the user decides) */
export function guessCode(token) {
  const t = String(token).toUpperCase().trim();
  if (/^\d+(?:\.\d+)?$/.test(t)) { const n = Number(t); return n === 0 ? 'off' : n === 1 || n === 2 || n === 3 ? String(n) : n <= 24 ? 'w' : null; }
  const c = t.replace(/[\s.]/g, '');
  const m = /^(?:S|SCH|SCHIMB|T|TURA|SHIFT)?(1|2|3|I|II|III)$/.exec(c);
  if (m) return { 1: '1', I: '1', 2: '2', II: '2', 3: '3', III: '3' }[m[1]];
  if (/^\d{1,2}H$/.test(c) || /^\d{1,2}(?:[.,]\d)?ORE$/.test(c)) return 'w';
  if (OFF_CODES.has(c)) return 'off';
  if (WORK_CODES.has(c)) return 'w';
  return null;
}

// ---------------------------------------------------------------- grid detection
const SKIP_NAME = /^(total|media|medie|nr|numar|suma|procent|legenda|semnatura|data|nume|name|prenume|sef|intocmit|verificat|aprobat|post|posturi|operatie|linia|linie)\b/;
function isNameLike(v) {
  if (typeof v !== 'string' || /[=:;%<>@#{}\[\]]/.test(v)) return false;
  const s = v.replace(/\([^)]*\)/g, ' ').replace(/\d+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length < 3 || s.length > 60 || isLevelish(s)) return false;
  const letters = (s.match(/\p{L}/gu) || []).length, compact = s.replace(/\s/g, '').length;
  if (letters < 3 || letters / compact < 0.7) return false;
  return !SKIP_NAME.test(fold(s));
}
const SKIP_COL = /^(nr|nr crt|crt|marca|id|cod|cnp|ecuson|badge|total|suma|media|medie|%|procent|polivalen|grad|observatii|obs|semnatura|vechime|varsta|data)\b/;
const CREW_COL = /\b(schimb|schimbul|tura|echipa|shift|team|grupa|grup|formatia)\b/;
const FIRST_NAME_COL = /\b(prenume|first|given)\b/;

const width = rows => rows.reduce((m, r) => Math.max(m, r ? r.length : 0), 0);
const at = (rows, r, c) => rows[r]?.[c] ?? null;

// the column with the most DIFFERENT name-like values: crew codes ("Sch 1", "Sch 2") repeat, people's names do not
function nameColumn(rows, h, maxCol, below) {
  let best = -1, bestN = 0;
  for (let c = 0; c < maxCol; c++) {
    const seen = new Set();
    for (let r = h + 1; r < below; r++) { const v = at(rows, r, c); if (isNameLike(v)) seen.add(nameKey(v)); }
    if (seen.size > bestN) { best = c; bestN = seen.size; }
  }
  return bestN >= 2 ? best : -1;
}
function nameColumns(rows, h, nc, below) {
  const header = c => fold(cellText(at(rows, h, c)));
  const pair = (a, b) => { let both = 0, one = 0; for (let r = h + 1; r < below; r++) { if (isNameLike(at(rows, r, a))) { one++; if (isNameLike(at(rows, r, b))) both++; } } return one && both / one >= 0.8; };
  if (FIRST_NAME_COL.test(header(nc + 1)) && pair(nc, nc + 1)) return [nc, nc + 1];
  if (FIRST_NAME_COL.test(header(nc)) && nc > 0 && pair(nc, nc - 1)) return [nc - 1, nc];
  return [nc];
}
const personName = (rows, r, cols) => clean(cols.map(c => cellText(at(rows, r, c))).filter(Boolean).join(' '));
function crewColumn(rows, h, exclude, maxCol) {
  for (let c = 0; c < maxCol; c++) if (!exclude.includes(c) && CREW_COL.test(fold(cellText(at(rows, h, c))))) return c;
  return -1;
}
// rows below the header that hold a person; stops after 15 consecutive rows without one
function personRows(rows, h, cols) {
  const out = []; let gap = 0;
  for (let r = h + 1; r < rows.length && gap < 15; r++) {
    if (isNameLike(at(rows, r, cols[0]))) { out.push(r); gap = 0; } else gap++;
  }
  return out;
}

function matrixAt(rows, h) {
  const W = width(rows), below = Math.min(rows.length, h + 401);
  const nc = nameColumn(rows, h, Math.min(W, 12), below);
  if (nc < 0) return null;
  const nameCols = nameColumns(rows, h, nc, below), crewCol = crewColumn(rows, h, nameCols, W);
  const pr = personRows(rows, h, nameCols);
  if (pr.length < 2) return null;
  const cols = [];
  for (let c = 0; c < W; c++) {
    if (nameCols.includes(c) || c === crewCol) continue;
    const head = cellText(at(rows, h, c));
    if (!head || SKIP_COL.test(fold(head))) continue;
    let filled = 0, ok = 0; const seq = [];
    for (const r of pr) { const v = at(rows, r, c); if (v === null) continue; filled++; if (isLevelish(v)) ok++; if (typeof v === 'number') seq.push(v); }
    const counting = seq.length >= 4 && seq.every((x, i) => i === 0 || x === seq[i - 1] + 1);
    cols.push({ c, head, filled, levelish: !counting && (filled === 0 || ok / filled >= 0.8) });
  }
  const good = cols.filter(x => x.levelish && x.filled > 0);
  if (!good.length) return null;
  const first = good[0].c, last = good[good.length - 1].c;
  const picked = cols.filter(x => x.levelish && x.c >= first && x.c <= last);
  // a group row above the header (for example the line name over its workstations) becomes a prefix
  const groups = h > 0 ? picked.map(x => cellText(at(rows, h - 1, x.c))) : [];
  const useGroup = new Set(groups.filter(Boolean)).size >= 2;
  const stations = picked.map((x, i) => ({ col: x.c, name: clean(useGroup && groups[i] && fold(groups[i]) !== fold(x.head) ? groups[i] + ' · ' + x.head : x.head) }));
  const tokens = new Map(); let cells = 0;
  for (const r of pr) for (const s of stations) { const v = at(rows, r, s.col); if (v === null) continue; cells++; const t = levelToken(v); tokens.set(t, (tokens.get(t) || 0) + 1); }
  const people = pr.map(r => ({ row: r, name: personName(rows, r, nameCols), crew: crewCol >= 0 ? clean(cellText(at(rows, r, crewCol)), 20) : '' })).filter(p => p.name);
  // repeated names count once, and a header whose workstation names repeat (for example the merged line row above the
  // real header: "Linia 1", "Linia 1", "Linia 1") scores far lower than the row with the distinct workstation names
  const uniquePeople = new Set(people.map(p => nameKey(p.name))).size, uniqueStations = new Set(stations.map(s => fold(s.name))).size;
  const distinct = stations.length ? uniqueStations / stations.length : 0;
  // a timesheet also looks like a matrix (people in rows, codes in cells), but its "workstations" are days of the month
  const dayHeads = picked.map(x => dayOf(at(rows, h, x.c))).filter(Boolean);
  const dayLike = (dayHeads.length >= 15 || dayHeads.filter(d => d.month).length >= 5) && dayHeads.length * 2 >= picked.length;
  return { headerRow: h, nameCols, crewCol, stations, people, tokens, cells, dayLike, score: (uniquePeople * uniqueStations + cells) * distinct * distinct * (dayLike ? 0.1 : 1) };
}

/** Finds the qualification matrix in a workbook: people in rows, workstations in columns. */
export function detectMatrix(sheets) {
  let best = null;
  for (const [si, sh] of sheets.entries()) {
    const rows = sh.rows || [];
    for (let h = 0; h < Math.min(rows.length - 2, 30); h++) {
      const m = matrixAt(rows, h), sc = m ? m.score - (sh.hidden ? 0.5 : 0) : -1;
      if (m && (!best || sc > best.sc)) best = { ...m, sc, sheet: si, sheetName: sh.name };
    }
  }
  if (!best) return null;
  const seen = new Set(), people = [];
  for (const p of best.people) { const k = nameKey(p.name); if (!k || seen.has(k)) continue; seen.add(k); people.push(p); }
  return { ...best, people, duplicates: best.people.length - people.length };
}

// ---------------------------------------------------------------- timesheet detection
const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
const OA0 = Date.UTC(1899, 11, 30);
function dayOf(v) {
  if (typeof v === 'number') {
    if (Number.isInteger(v) && v >= 1 && v <= 31) return { day: v };
    if (v > 30000 && v < 80000) { const d = new Date(OA0 + Math.floor(v) * 864e5); return { day: d.getUTCDate(), month: d.getUTCMonth() + 1, year: d.getUTCFullYear() }; }
    return null;
  }
  if (typeof v !== 'string') return null;
  const s = fold(v);
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return { day: +m[3], month: +m[2], year: +m[1] };
  m = /^(?:[a-z]{1,3}\.?\s*)?(\d{1,2})(?:[.\/-](\d{1,2})(?:[.\/-](\d{2,4}))?)?(?:\s*[a-z]{1,3}\.?)?$/.exec(s);
  if (!m) return null;
  const day = +m[1], month = m[2] ? +m[2] : undefined, year = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : undefined;
  if (day < 1 || day > 31 || (month !== undefined && (month < 1 || month > 12))) return null;
  return { day, month, year };
}
function monthHint(texts) {
  let month, year;
  for (const t of texts) {
    const s = fold(t);
    if (month === undefined) {
      const i = MONTHS.findIndex(name => s.includes(name) || new RegExp('\\b' + name.slice(0, 3) + '\\b').test(s));
      if (i >= 0) month = i + 1;
      else { const m = /\b(\d{1,2})[.\/-](20\d{2})\b/.exec(s); if (m && +m[1] >= 1 && +m[1] <= 12) { month = +m[1]; year = year ?? +m[2]; } }
    }
    if (year === undefined) { const y = /\b(20\d{2})\b/.exec(s); if (y) year = +y[1]; }
    if (month !== undefined && year !== undefined) break;
  }
  return { month, year };
}
function rosterAt(rows, h, sheetName, fileName) {
  const W = width(rows), cells = [];
  for (let c = 0; c < W; c++) { const d = dayOf(at(rows, h, c)); if (d) cells.push({ c, ...d }); }
  // longest run of consecutive days in neighbouring columns
  let run = [], bestRun = [];
  for (const x of cells) {
    const prev = run[run.length - 1];
    if (prev && x.c === prev.c + 1 && (x.day === prev.day + 1 || (x.day === 1 && prev.day >= 28))) run.push(x); else run = [x];
    if (run.length > bestRun.length) bestRun = run.slice();
  }
  const dated = bestRun.some(x => x.month);
  if (bestRun.length < (dated ? 5 : 15)) return null;
  const firstCol = bestRun[0].c, below = Math.min(rows.length, h + 401);
  const nc = nameColumn(rows, h, firstCol, below);
  if (nc < 0) return null;
  const nameCols = nameColumns(rows, h, nc, below), crewCol = crewColumn(rows, h, nameCols, firstCol);
  const pr = personRows(rows, h, nameCols).filter(r => bestRun.some(x => at(rows, r, x.c) !== null));
  if (!pr.length) return null;
  const hint = monthHint([sheetName, fileName, ...rows.slice(0, Math.max(1, h)).flat().filter(x => typeof x === 'string')]);
  const tokens = new Map();
  for (const r of pr) for (const x of bestRun) { const v = at(rows, r, x.c); if (v === null) continue; const t = rosterToken(v); tokens.set(t, (tokens.get(t) || 0) + 1); }
  const people = pr.map(r => ({ row: r, name: personName(rows, r, nameCols), crew: crewCol >= 0 ? clean(cellText(at(rows, r, crewCol)), 20) : '' })).filter(p => p.name);
  return { headerRow: h, nameCols, crewCol, days: bestRun, people, tokens, month: bestRun.find(x => x.month)?.month ?? hint.month, year: bestRun.find(x => x.year)?.year ?? hint.year, score: people.length * bestRun.length };
}

/** Finds a timesheet: people in rows, days of the month (or dates) in columns. */
export function detectRoster(sheets, fileName = '') {
  let best = null;
  for (const [si, sh] of sheets.entries()) {
    const rows = sh.rows || [];
    for (let h = 0; h < Math.min(rows.length - 1, 30); h++) { const m = rosterAt(rows, h, sh.name, fileName); if (m && (!best || m.score > best.score)) best = { ...m, sheet: si, sheetName: sh.name }; }
  }
  return best;
}

/**
 * Reads a workbook both ways and picks the likelier: a qualification matrix or a timesheet. A timesheet's day columns
 * also look like a matrix of levels, so a matrix whose headers are days loses to the timesheet; both stay available.
 */
export function detectBook(sheets, fileName = '') {
  const matrix = detectMatrix(sheets), roster = detectRoster(sheets, fileName);
  const kind = roster && (!matrix || matrix.dayLike || roster.score >= matrix.score) ? 'roster' : matrix ? 'matrix' : null;
  return { matrix, roster, kind };
}

/** Dates (YYYY-MM-DD) of the detected day columns for a chosen month/year. */
export function rosterDates(found, month, year) {
  let m = month, y = year, prev = 0;
  return found.days.map(x => {
    if (x.month && x.year) return `${x.year}-${String(x.month).padStart(2, '0')}-${String(x.day).padStart(2, '0')}`;
    if (prev && x.day < prev) { m++; if (m > 12) { m = 1; y++; } }
    prev = x.day;
    const s = `${y}-${String(m).padStart(2, '0')}-${String(x.day).padStart(2, '0')}`;
    return validDate(s) ? s : null;
  });
}

// ---------------------------------------------------------------- team data
export function emptyTeam() {
  return { format: TEAM_FORMAT, version: TEAM_VERSION, updatedAt: new Date(0).toISOString(), sources: { matrix: null, roster: null }, stations: [], people: [], levels: {}, roster: {}, days: {}, settings: { target: 3, levelMap: {}, codeMap: {} } };
}
const nextId = (list, prefix) => { let n = 0; for (const x of list) { const k = Number(String(x.id).slice(1)); if (Number.isInteger(k) && k > n) n = k; } return () => prefix + (++n); };
const source = (file, sheet) => ({ file: clean(file, 120), sheet: clean(sheet, 60), at: new Date().toISOString() });

/**
 * Applies a detected matrix to the team. The file is the reference: the list of workstations and people and all levels are
 * replaced; workstation settings (people needed, priority, active) and identifiers are kept for the same names, so saved
 * days stay valid. People known only from the timesheet are kept.
 * @param {Map<string, number>} levelMap token → level chosen or confirmed by the user
 * @param {Set<number>} [stationCols] columns the user kept (default: all detected)
 */
export function applyMatrix(team, found, sheets, levelMap, { file = '', stationCols = null } = {}) {
  const t = structuredClone(team), rows = sheets[found.sheet].rows;
  const keep = found.stations.filter(s => !stationCols || stationCols.has(s.col));
  if (!keep.length) throw new TeamError('Nu ai păstrat niciun post.');
  for (const [k] of found.tokens) if (!levelMap.has(k)) throw new TeamError(`Alege ce înseamnă valoarea „${k}” din tabel.`);
  const oldStations = new Map(t.stations.map(s => [fold(s.name), s])), sid = nextId(t.stations, 's'), seenS = new Set();
  const stations = [];
  for (const s of keep) {
    const key = fold(s.name); if (!key || seenS.has(key)) continue; seenS.add(key);
    const old = oldStations.get(key);
    stations.push(old ? { ...old, name: s.name } : { id: sid(), name: s.name, need: 1, active: true, critical: false });
  }
  const colToStation = new Map(keep.map(s => [s.col, stations.find(x => fold(x.name) === fold(s.name))]));
  const oldPeople = new Map(t.people.map(p => [nameKey(p.name), p])), pid = nextId(t.people, 'p');
  const people = [], levels = {}, inFile = new Set();
  for (const p of found.people) {
    const old = findPerson(t.people.filter(x => !inFile.has(x.id)), p.name), person = old ? { ...old, name: p.name, crew: p.crew || old.crew || '' } : { id: pid(), name: p.name, crew: p.crew || '' };
    inFile.add(person.id); people.push(person);
    const lv = {};
    for (const s of keep) { const v = at(rows, p.row, s.col); if (v === null) continue; const L = levelMap.get(levelToken(v)); const st = colToStation.get(s.col); if (st && L >= 1 && L <= 4) lv[st.id] = Math.max(lv[st.id] || 0, L); }
    if (Object.keys(lv).length) levels[person.id] = lv;
  }
  const removedPeople = t.people.filter(p => !inFile.has(p.id)).length;
  t.people = people.slice(0, TEAM_LIMITS.people);
  t.stations = stations.slice(0, TEAM_LIMITS.stations);
  t.levels = levels;
  t.settings.levelMap = Object.fromEntries([...levelMap].slice(0, 80));
  t.sources.matrix = source(file, found.sheetName);
  t.updatedAt = new Date().toISOString();
  return { team: normalizeTeam(t), report: { people: people.length, stations: stations.length, newStations: stations.filter(s => !oldStations.has(fold(s.name))).length, removedStations: [...oldStations.keys()].filter(k => !seenS.has(k)).length, newPeople: people.filter(p => !oldPeople.has(nameKey(p.name))).length, removedPeople, duplicates: found.duplicates || 0 } };
}

/**
 * Applies a detected timesheet for the chosen month: availability per person and day (never the reason of an absence).
 * People are matched to the qualification matrix by name; people missing from it are counted, never added.
 * @param {Map<string, string>} codeMap token → 'w' | 'off' | '1' | '2' | '3'
 */
export function applyRoster(team, found, sheets, codeMap, { month, year, file = '' } = {}) {
  const t = structuredClone(team), rows = sheets[found.sheet].rows, dates = rosterDates(found, month, year);
  for (const [k] of found.tokens) if (!codeMap.has(k)) throw new TeamError(`Alege ce înseamnă codul „${k}” din pontaj.`);
  if (!dates.some(Boolean)) throw new TeamError('Nu am putut stabili datele zilelor. Alege luna și anul.');
  if (!t.people.length) throw new TeamError('Importă întâi matricea de calificări: pontajul se potrivește pe oamenii din ea.');
  let unmatched = 0, matched = 0; const used = new Set();
  for (const p of found.people) {
    const person = findPerson(t.people.filter(x => !used.has(x.id)), p.name);
    if (!person) { unmatched++; continue; }
    used.add(person.id); matched++; if (p.crew && !person.crew) person.crew = p.crew;
    for (const [i, x] of found.days.entries()) {
      const d = dates[i]; if (!d) continue;
      const v = at(rows, p.row, x.c), code = v === null ? 'off' : codeMap.get(rosterToken(v));
      (t.roster[d] ??= {})[person.id] = code ?? 'off';
    }
  }
  t.settings.codeMap = Object.fromEntries([...codeMap].slice(0, 120));
  t.sources.roster = source(file, found.sheetName);
  t.updatedAt = new Date().toISOString();
  const valid = dates.filter(Boolean);
  return { team: normalizeTeam(t), report: { people: found.people.length, matched, unmatched, notInTimesheet: t.people.length - matched, from: valid[0], to: valid[valid.length - 1], days: valid.length } };
}

// keeps the most recent roster days and saved shift days
function prune(t) {
  const keepRecent = (obj, n, keyOf = k => k) => Object.fromEntries(Object.entries(obj).sort((a, b) => keyOf(b[0]).localeCompare(keyOf(a[0]))).slice(0, n));
  t.roster = keepRecent(t.roster, TEAM_LIMITS.rosterDays);
  t.days = keepRecent(t.days, TEAM_LIMITS.days, k => k.split('|')[0]);
  return t;
}

// ---------------------------------------------------------------- validation of stored / imported team data
export function normalizeTeam(raw) {
  if (!isObj(raw) || raw.format !== TEAM_FORMAT) throw new TeamError('Fișierul nu este o echipă salvată din LearningApp.');
  if (raw.version !== TEAM_VERSION) throw new TeamError('Echipa a fost salvată de o versiune necunoscută a aplicației.');
  const t = emptyTeam();
  const idOk = (x, p) => typeof x === 'string' && new RegExp('^' + p + '\\d{1,6}$').test(x);
  const seenS = new Set();
  for (const s of Array.isArray(raw.stations) ? raw.stations.slice(0, TEAM_LIMITS.stations) : []) {
    if (!isObj(s) || !idOk(s.id, 's') || seenS.has(s.id)) continue;
    const name = clean(s.name); if (!name) continue;
    seenS.add(s.id); t.stations.push({ id: s.id, name, need: Math.min(TEAM_LIMITS.need, Math.max(1, Math.round(Number(s.need)) || 1)), active: s.active !== false, critical: s.critical === true });
  }
  const seenP = new Set();
  for (const p of Array.isArray(raw.people) ? raw.people.slice(0, TEAM_LIMITS.people) : []) {
    if (!isObj(p) || !idOk(p.id, 'p') || seenP.has(p.id)) continue;
    const name = clean(p.name); if (!name) continue;
    seenP.add(p.id); t.people.push({ id: p.id, name, crew: clean(p.crew, 20) });
  }
  if (isObj(raw.levels)) for (const [pid, lv] of Object.entries(raw.levels)) {
    if (!seenP.has(pid) || !isObj(lv)) continue;
    const o = {}; for (const [sid, L] of Object.entries(lv)) if (seenS.has(sid) && Number.isInteger(L) && L >= 1 && L <= 4) o[sid] = L;
    if (Object.keys(o).length) t.levels[pid] = o;
  }
  if (isObj(raw.roster)) for (const [d, day] of Object.entries(raw.roster)) {
    if (!validDate(d) || !isObj(day)) continue;
    const o = {}; for (const [pid, c] of Object.entries(day)) if (seenP.has(pid) && c in CODE_KINDS) o[pid] = c;
    t.roster[d] = o;
  }
  if (isObj(raw.days)) for (const [k, day] of Object.entries(raw.days)) {
    const [d, shift] = k.split('|');
    if (!validDate(d) || !/^(all|[123]|crew:.{1,20})$/.test(shift ?? '') || !isObj(day)) continue;
    const present = (Array.isArray(day.present) ? day.present : []).filter(x => seenP.has(x));
    const placed = {}; if (isObj(day.placed)) for (const [pid, sid] of Object.entries(day.placed)) if (seenP.has(pid) && seenS.has(sid)) placed[pid] = sid;
    const off = (Array.isArray(day.off) ? day.off : []).filter(x => seenS.has(x));
    t.days[k] = { present: [...new Set(present)], placed, off: [...new Set(off)] };
  }
  const st = isObj(raw.settings) ? raw.settings : {};
  t.settings.target = Math.min(9, Math.max(1, Math.round(Number(st.target)) || 3));
  if (isObj(st.levelMap)) for (const [k, v] of Object.entries(st.levelMap).slice(0, 80)) if (k.length <= 20 && Number.isInteger(v) && v >= 0 && v <= 4) t.settings.levelMap[clean(k, 20)] = v;
  if (isObj(st.codeMap)) for (const [k, v] of Object.entries(st.codeMap).slice(0, 120)) if (k.length <= 20 && v in CODE_KINDS) t.settings.codeMap[clean(k, 20)] = v;
  for (const key of ['matrix', 'roster']) { const s = isObj(raw.sources) ? raw.sources[key] : null; t.sources[key] = isObj(s) ? { file: clean(s.file, 120), sheet: clean(s.sheet, 60), at: typeof s.at === 'string' && !Number.isNaN(Date.parse(s.at)) ? s.at : new Date(0).toISOString() } : null; }
  t.updatedAt = typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt)) ? raw.updatedAt : new Date(0).toISOString();
  return prune(t);
}

// ---------------------------------------------------------------- small editing helpers (return new team objects)
export const levelOf = (team, pid, sid) => team.levels[pid]?.[sid] ?? 0;
export function setLevel(team, pid, sid, L) {
  const t = structuredClone(team), lv = { ...(t.levels[pid] || {}) };
  if (L >= 1 && L <= 4) lv[sid] = L; else delete lv[sid];
  if (Object.keys(lv).length) t.levels[pid] = lv; else delete t.levels[pid];
  t.updatedAt = new Date().toISOString(); return t;
}
export function updateStation(team, sid, patch) {
  const t = structuredClone(team), s = t.stations.find(x => x.id === sid); if (!s) return t;
  if ('need' in patch) s.need = Math.min(TEAM_LIMITS.need, Math.max(1, Math.round(Number(patch.need)) || 1));
  if ('active' in patch) s.active = !!patch.active;
  if ('critical' in patch) s.critical = !!patch.critical;
  if ('name' in patch) { const n = clean(patch.name); if (n) s.name = n; }
  t.updatedAt = new Date().toISOString(); return t;
}
export function moveStation(team, sid, dir) {
  const t = structuredClone(team), i = t.stations.findIndex(x => x.id === sid), j = i + dir;
  if (i < 0 || j < 0 || j >= t.stations.length) return t;
  [t.stations[i], t.stations[j]] = [t.stations[j], t.stations[i]]; t.updatedAt = new Date().toISOString(); return t;
}
export function addPerson(team, name, crew = '') {
  const n = clean(name); if (!n) throw new TeamError('Scrie numele.');
  if (team.people.some(p => nameKey(p.name) === nameKey(n))) throw new TeamError('Persoana există deja în listă.');
  if (team.people.length >= TEAM_LIMITS.people) throw new TeamError('Ai atins limita de persoane.');
  const t = structuredClone(team); t.people.push({ id: nextId(t.people, 'p')(), name: n, crew: clean(crew, 20) }); t.updatedAt = new Date().toISOString(); return t;
}
export function addStation(team, name) {
  const n = clean(name); if (!n) throw new TeamError('Scrie numele postului.');
  if (team.stations.some(s => fold(s.name) === fold(n))) throw new TeamError('Postul există deja.');
  if (team.stations.length >= TEAM_LIMITS.stations) throw new TeamError('Ai atins limita de posturi.');
  const t = structuredClone(team); t.stations.push({ id: nextId(t.stations, 's')(), name: n, need: 1, active: true, critical: false }); t.updatedAt = new Date().toISOString(); return t;
}
export function removePerson(team, pid) {
  const t = structuredClone(team); t.people = t.people.filter(p => p.id !== pid); delete t.levels[pid];
  for (const d of Object.values(t.roster)) delete d[pid];
  for (const d of Object.values(t.days)) { d.present = d.present.filter(x => x !== pid); delete d.placed[pid]; }
  t.updatedAt = new Date().toISOString(); return t;
}
export function removeStation(team, sid) {
  const t = structuredClone(team); t.stations = t.stations.filter(s => s.id !== sid);
  for (const lv of Object.values(t.levels)) delete lv[sid];
  for (const d of Object.values(t.days)) { for (const [p, s] of Object.entries(d.placed)) if (s === sid) delete d.placed[p]; d.off = d.off.filter(x => x !== sid); }
  t.updatedAt = new Date().toISOString(); return t;
}

// ---------------------------------------------------------------- the shift of a day
export const shiftOfCrew = crew => { const m = /(?:^|[^0-9a-z])(1|2|3|i{1,3})(?:$|[^0-9a-z])/i.exec(' ' + String(crew || '') + ' '); return m ? { 1: '1', i: '1', 2: '2', ii: '2', 3: '3', iii: '3' }[m[1].toLowerCase()] : null; };
export const dayKey = (date, shift) => date + '|' + shift;

/** Shift choices for a date: 1/2/3 when the timesheet or the crews tell them apart, crews otherwise, always «all». */
export function shiftOptions(team, date) {
  const opts = [{ key: 'all', label: 'Toată echipa' }];
  const day = team.roster[date] || {}, codes = new Set(Object.values(day));
  const crews = [...new Set(team.people.map(p => p.crew).filter(Boolean))];
  const crewShifts = new Set(crews.map(shiftOfCrew).filter(Boolean));
  for (const s of ['1', '2', '3']) if (codes.has(s) || crewShifts.has(s)) opts.push({ key: s, label: 'Schimbul ' + s });
  for (const c of crews) if (!shiftOfCrew(c)) opts.push({ key: 'crew:' + c, label: 'Echipa ' + c });
  return opts;
}

/**
 * Who is expected on a date and shift, from the timesheet and the crews (before the leader's corrections).
 * Without a timesheet for that date the crew decides (everyone for «Toată echipa»).
 */
export function expected(team, date, shift) {
  const day = team.roster[date] || null, hasRoster = !!day && Object.keys(day).length > 0;
  const inCrew = p => shift === 'all' || (shift.startsWith('crew:') ? p.crew === shift.slice(5) : shiftOfCrew(p.crew) === shift);
  const g = { scheduled: [], unknownShift: [], off: [], noData: [] };
  for (const p of team.people) {
    const code = hasRoster ? day[p.id] : undefined;
    if (code === undefined) { (!hasRoster && inCrew(p) ? g.scheduled : g.noData).push(p.id); continue; }
    if (code === 'off') { g.off.push(p.id); continue; }
    if (shift === 'all') { g.scheduled.push(p.id); continue; }
    if (code === 'w') { (p.crew && inCrew(p) ? g.scheduled : g.unknownShift).push(p.id); continue; }
    if (shift.startsWith('crew:')) (inCrew(p) ? g.scheduled : g.off).push(p.id);
    else (code === shift ? g.scheduled : g.off).push(p.id);
  }
  return { ...g, source: hasRoster ? 'roster' : team.people.some(p => p.crew) ? 'crew' : 'manual' };
}

/** The day as saved by the leader, or the expected one. */
export function dayState(team, date, shift) {
  const saved = team.days[dayKey(date, shift)];
  if (saved) return { ...saved, saved: true };
  return { present: expected(team, date, shift).scheduled, placed: {}, off: [], saved: false };
}
export function withDay(team, date, shift, patch) {
  const t = structuredClone(team), k = dayKey(date, shift), cur = t.days[k] ?? (({ saved, ...d }) => d)(dayState(team, date, shift));
  t.days[k] = { present: cur.present, placed: cur.placed, off: cur.off, ...patch };
  t.updatedAt = new Date().toISOString(); return prune(t);
}

// ---------------------------------------------------------------- optimal placement (Hungarian algorithm)
/** Minimum-cost assignment for a square matrix of finite costs; returns the column of every row. */
export function hungarian(cost) {
  const n = cost.length, u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const minv = new Float64Array(n + 1).fill(Infinity), used = new Uint8Array(n + 1);
    do {
      used[j0] = 1; const i0 = p[j0]; let delta = Infinity, j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) {
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = new Array(n).fill(-1);
  for (let j = 1; j <= n; j++) if (p[j]) out[p[j] - 1] = j - 1;
  return out;
}

const FORBID = 1e7;
export const activeToday = (team, off = []) => team.stations.filter(s => s.active && !off.includes(s.id));
const skillCount = (team, pid, stations) => stations.reduce((n, s) => n + (levelOf(team, pid, s.id) >= AUTONOMOUS ? 1 : 0), 0);

/**
 * Proposes who works where. Autonomous people first; «with support» only when nobody autonomous is left (flagged);
 * people in training are never placed alone. Versatile people stay free when possible (they are the reserve), the
 * current placement is kept when possible (fewer moves), and when people are missing the stations higher in the list
 * (and the ones marked critical) are covered first.
 * @returns {{slots:{stationId:string, personId:string|null, level:number}[], free:string[], uncovered:{stationId:string, missing:number}[], support:string[]}}
 */
export function allocate(team, { present, off = [], keep = {}, keepBonus = 6, pinned = {} }) {
  const stations = activeToday(team, off), slots = [];
  stations.forEach((s, i) => { for (let k = 0; k < s.need; k++) slots.push({ station: s, prio: i }); });
  const people = present.filter(id => team.people.some(p => p.id === id));
  const P = people.length, S = slots.length, N = P + S;
  if (!S) return { slots: [], free: people.slice(), uncovered: [], support: [] };
  const vers = new Map(people.map(id => [id, skillCount(team, id, stations)]));
  const cost = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let i = 0; i < P; i++) for (let j = 0; j < S; j++) {
    const pid = people[i], s = slots[j].station, L = levelOf(team, pid, s.id);
    if (L < 2) { cost[i][j] = FORBID; continue; }
    let c = L >= AUTONOMOUS ? 0 : 40;
    c += vers.get(pid) * 2;
    if (pinned[pid] === s.id) c -= 500;
    if (keep[pid] === s.id) c -= keepBonus; else if (keep[pid]) c += 3;
    cost[i][j] = c;
  }
  for (let d = P; d < N; d++) for (let j = 0; j < S; j++) cost[d][j] = 1000 + (slots[j].station.critical ? 2000 : 0) + (S - slots[j].prio) * 5;
  const pick = hungarian(cost), out = slots.map(x => ({ stationId: x.station.id, personId: null, level: 0 })), free = [];
  for (let i = 0; i < P; i++) {
    const j = pick[i];
    if (j >= 0 && j < S && cost[i][j] < FORBID) { out[j].personId = people[i]; out[j].level = levelOf(team, people[i], slots[j].station.id); }
    else free.push(people[i]);
  }
  const missing = new Map();
  for (const x of out) if (!x.personId) missing.set(x.stationId, (missing.get(x.stationId) || 0) + 1);
  return { slots: out, free, uncovered: [...missing].map(([stationId, n]) => ({ stationId, missing: n })), support: out.filter(x => x.personId && x.level < AUTONOMOUS).map(x => x.personId) };
}
export const placementOf = plan => Object.fromEntries(plan.slots.filter(x => x.personId).map(x => [x.personId, x.stationId]));

/** The plan of a day: the leader's saved placements stay (when still possible); everything else is proposed. */
export function planFor(team, day) {
  return allocate(team, { present: day.present, off: day.off, pinned: day.placed });
}

/** Moves between two placements, for «what changes». */
export function moves(before, after) {
  const out = [];
  for (const pid of new Set([...Object.keys(before), ...Object.keys(after)])) if (before[pid] !== after[pid]) out.push({ personId: pid, from: before[pid] ?? null, to: after[pid] ?? null });
  return out;
}

/** Someone leaves or is missing: the new plan with the fewest moves, and what changes. */
export function withoutPerson(team, day, pid) {
  const before = placementOf(planFor(team, day)), present = day.present.filter(x => x !== pid), keep = { ...before }; delete keep[pid];
  const plan = allocate(team, { present, off: day.off, keep, keepBonus: 30 });
  return { plan, present, changes: moves(Object.fromEntries(Object.entries(before).filter(([p]) => p !== pid)), placementOf(plan)), lostStation: before[pid] ?? null };
}

/**
 * A workstation needs one more person (or its person left): ranked options from the people of the shift.
 * kind: 'free' (free and qualified) · 'chain' (moved from another station, with who replaces them) · 'support' (needs
 * an autonomous colleague nearby) · 'other-shift' (qualified but not on this shift: call only within the rules on rest).
 */
export function optionsFor(team, day, sid) {
  const plan = planFor(team, day), placed = placementOf(plan), freeSet = new Set(plan.free), stations = activeToday(team, day.off);
  const prio = new Map(stations.map((s, i) => [s.id, i])), out = [];
  for (const pid of plan.free) { const L = levelOf(team, pid, sid); if (L >= 2) out.push({ kind: L >= AUTONOMOUS ? 'free' : 'support', personId: pid, level: L }); }
  for (const [pid, from] of Object.entries(placed)) {
    if (from === sid) continue;
    const L = levelOf(team, pid, sid); if (L < AUTONOMOUS) continue;
    const repl = [...freeSet].map(f => ({ f, L2: levelOf(team, f, from) })).filter(x => x.L2 >= AUTONOMOUS).sort((a, b) => b.L2 - a.L2)[0];
    out.push({ kind: 'chain', personId: pid, level: L, from, replacement: repl ? repl.f : null, leavesUncovered: !repl, lowerPriority: (prio.get(from) ?? 0) > (prio.get(sid) ?? 0) });
  }
  const here = new Set(day.present);
  for (const p of team.people) if (!here.has(p.id) && levelOf(team, p.id, sid) >= AUTONOMOUS) out.push({ kind: 'other-shift', personId: p.id, level: levelOf(team, p.id, sid) });
  const rank = o => o.kind === 'free' ? 0 : o.kind === 'chain' && !o.leavesUncovered ? 1 : o.kind === 'chain' && o.lowerPriority ? 2 : o.kind === 'support' ? 3 : o.kind === 'chain' ? 4 : 5;
  return out.sort((a, b) => rank(a) - rank(b) || b.level - a.level || skillCount(team, a.personId, stations) - skillCount(team, b.personId, stations));
}

/** Applies an option for an uncovered station: the person goes there; in a chain the replacement takes their place. */
export function applyOption(team, date, shift, day, sid, option) {
  const placed = placementOf(planFor(team, day));
  placed[option.personId] = sid;
  if (option.kind === 'chain' && option.replacement) placed[option.replacement] = option.from;
  const present = day.present.includes(option.personId) ? day.present : [...day.present, option.personId];
  return withDay(team, date, shift, { present, placed });
}

// ---------------------------------------------------------------- coverage and training
/**
 * How well every active workstation is covered by autonomous people, in the whole team and in the weakest crew.
 * risk: 'critic' (nobody) · 'mare' (one person) · 'mediu' (under the target) · 'ok'.
 */
export function coverage(team) {
  const target = team.settings.target, stations = team.stations.filter(s => s.active);
  const crews = [...new Set(team.people.map(p => p.crew).filter(Boolean))];
  const rows = stations.map(s => {
    const auto = [], support = [], learning = [];
    for (const p of team.people) { const L = levelOf(team, p.id, s.id); if (L >= AUTONOMOUS) auto.push(p.id); else if (L === 2) support.push(p.id); else if (L === 1) learning.push(p.id); }
    const perCrew = crews.length > 1 ? crews.map(c => ({ crew: c, n: auto.filter(id => team.people.find(p => p.id === id)?.crew === c).length })) : [];
    const weakest = perCrew.length ? perCrew.reduce((m, x) => x.n < m.n ? x : m) : null;
    const n = auto.length, risk = n === 0 ? 'critic' : n === 1 ? 'mare' : n < target ? 'mediu' : 'ok';
    return { stationId: s.id, auto, support, learning, risk, weakestCrew: weakest };
  });
  const people = team.people.map(p => ({ personId: p.id, skills: stations.filter(s => levelOf(team, p.id, s.id) >= AUTONOMOUS).length }));
  const cells = people.reduce((n, p) => n + p.skills, 0), total = team.people.length * stations.length;
  return { target, stations: rows, people, index: total ? cells / total : 0, critical: rows.filter(r => r.risk === 'critic' || r.risk === 'mare').length };
}

const prefixOf = name => { const f = fold(name); return (f.includes('·') ? f.split('·')[0] : f.split(' ')[0]).trim(); };
/**
 * Who to train next: for the least covered workstations, the people closest to autonomy (with support, then in
 * training), then people autonomous on a neighbouring workstation of the same line. At most two per station and per person.
 */
export function trainingPlan(team, { max = 8 } = {}) {
  const cov = coverage(team), out = [], perPerson = new Map(), stations = new Map(team.stations.map(s => [s.id, s]));
  const order = cov.stations.filter(r => r.risk !== 'ok').sort((a, b) => a.auto.length - b.auto.length || (stations.get(b.stationId).critical - stations.get(a.stationId).critical));
  const skills = new Map(cov.people.map(p => [p.personId, p.skills]));
  for (const r of order) {
    const s = stations.get(r.stationId), need = Math.max(1, cov.target - r.auto.length), pre = prefixOf(s.name);
    const near = team.people.filter(p => levelOf(team, p.id, s.id) === 0 && team.stations.some(o => o.id !== s.id && o.active && prefixOf(o.name) === pre && levelOf(team, p.id, o.id) >= AUTONOMOUS)).map(p => p.id);
    const crewOf = id => team.people.find(p => p.id === id)?.crew || '';
    const cands = [...r.support.map(id => ({ id, from: 2, why: 'lucrează deja cu sprijin pe acest post' })), ...r.learning.map(id => ({ id, from: 1, why: 'este deja în instruire pe acest post' })), ...near.map(id => ({ id, from: 0, why: 'este autonom pe un post vecin din aceeași linie' }))]
      .sort((a, b) => b.from - a.from || (r.weakestCrew && (crewOf(b.id) === r.weakestCrew.crew) - (crewOf(a.id) === r.weakestCrew.crew)) || (skills.get(a.id) ?? 0) - (skills.get(b.id) ?? 0));
    let n = 0;
    for (const c of cands) {
      if (n >= Math.min(2, need) || out.length >= max) break;
      if ((perPerson.get(c.id) || 0) >= 2) continue;
      out.push({ stationId: s.id, personId: c.id, from: c.from, risk: r.risk, why: c.why });
      perPerson.set(c.id, (perPerson.get(c.id) || 0) + 1); n++;
    }
    if (out.length >= max) break;
  }
  return out;
}

// ---------------------------------------------------------------- example (fictional) team for trying the tool
export function demoTeam() {
  const t = emptyTeam();
  const names = ['Operator A', 'Operator B', 'Operator C', 'Operator D', 'Operator E', 'Operator F', 'Operator G', 'Operator H', 'Operator I', 'Operator J'];
  t.people = names.map((n, i) => ({ id: 'p' + (i + 1), name: n, crew: '' }));
  const st = ['Linia 1 · Post 10', 'Linia 1 · Post 20', 'Linia 1 · Control', 'Linia 2 · Post 10', 'Linia 2 · Post 20', 'Linia 2 · Ambalare'];
  t.stations = st.map((n, i) => ({ id: 's' + (i + 1), name: n, need: 1, active: true, critical: i === 1 }));
  const L = [[4, 3, 0, 0, 0, 0], [3, 4, 2, 0, 0, 0], [0, 3, 3, 0, 0, 1], [0, 0, 0, 4, 3, 0], [0, 0, 0, 3, 3, 3], [2, 0, 0, 0, 0, 4], [3, 0, 2, 0, 0, 3], [0, 0, 0, 0, 2, 3], [0, 1, 0, 3, 0, 0], [3, 0, 0, 0, 3, 0]];
  L.forEach((row, i) => { const o = {}; row.forEach((v, j) => { if (v) o['s' + (j + 1)] = v; }); if (Object.keys(o).length) t.levels['p' + (i + 1)] = o; });
  t.sources.matrix = { file: 'exemplu (inventat)', sheet: 'exemplu', at: new Date().toISOString() };
  t.updatedAt = new Date().toISOString();
  return t;
}
