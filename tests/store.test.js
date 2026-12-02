import test from 'node:test';
import assert from 'node:assert/strict';
import { blankState } from '../core.js';
import { ProgressStore, StoreError, classifyError, runMigrations, safeStringify, LEGACY_KEY, MARKER_KEY, MAX_SNAPSHOTS, AUTO_SNAPSHOT_MS } from '../store.js';
import { buildBackup, parseBackupText } from '../backup.js';
import { MemoryBackend, MemoryLegacy, makeClock, domError } from './helpers/memory-backend.js';

const DAY = 24 * 3600 * 1000;
function setup({ legacy = {}, defaults = {} } = {}) {
  const backend = new MemoryBackend(), lg = new MemoryLegacy(legacy), clock = makeClock();
  const mk = (o = {}) => new ProgressStore(backend, { legacy: lg, now: clock.now, storageManager: null, ...defaults, ...o });
  return { backend, lg, clock, mk };
}
const entry = (id, text = 'notă') => s => ({ ...s, journal: [{ id, at: '2026-01-01T00:00:00.000Z', text }, ...s.journal] });
const theme = t => s => ({ ...s, theme: t });
const quota = () => domError('QuotaExceededError', 'quota');
const rejectsCode = (p, code, re) => assert.rejects(p, e => { assert.ok(e instanceof StoreError, 'StoreError așteptat, primit: ' + e); assert.equal(e.code, code); if (re) assert.match(e.message, re); return true; });
const goodLegacy = (extra = {}) => JSON.stringify({ ...blankState(), theme: 'aurora', goal: 45, journal: [{ id: 'j1', at: '2026-01-01T00:00:00.000Z', text: 'din stocarea veche' }], ...extra });
const MARK = 'REFLECTIE-ORIGINALA-XYZ';

// ---------------------------------------------------------------- valid data, reopen
test('instalare nouă: pornește gol, prima salvare creează înregistrarea', async () => {
  const { backend, mk } = setup(); const s = mk();
  const r = await s.open();
  assert.equal(r.status, 'ok'); assert.equal(s.revision, 0); assert.equal(backend.raw('state', 'current'), undefined);
  await s.update(theme('obsidian'));
  assert.equal(s.revision, 1); assert.equal(backend.raw('state', 'current').data.theme, 'obsidian');
});

test('închidere și redeschidere: starea persistă; salvările succesive păstrează copia anterioară', async () => {
  const { backend, mk } = setup(); const s = mk(); await s.open();
  await s.update(entry('a', 'prima')); await s.update(entry('b', 'a doua'));
  const s2 = mk(); const r = await s2.open();
  assert.equal(r.status, 'ok'); assert.deepEqual(r.state.journal.map(j => j.id), ['b', 'a']); assert.equal(s2.revision, 2);
  assert.deepEqual(backend.raw('state', 'previous').data.journal.map(j => j.id), ['a']);
});

test('salvările simultane din aceeași filă sunt serializate: nicio actualizare pierdută', async () => {
  const { mk } = setup(); const s = mk(); await s.open();
  await Promise.all(Array.from({ length: 25 }, (_, i) => s.update(entry('e' + i))));
  assert.equal(s.state.journal.length, 25); assert.equal(s.revision, 25);
  assert.equal((await mk().open()).state.journal.length, 25);
});

// ---------------------------------------------------------------- D1 regression at store level
const CORRUPT_CASES = {
  'text trunchiat': () => '{"format":"learningapp.progress","revision":3,"data":{"journal":[{"id":"j1","text":"' + MARK,
  'număr': () => 42, 'șir gol': () => '', 'array': () => [1, 2],
  'obiect străin': () => ({ hello: 'world', note: MARK }),
  'câmpuri lipsă': () => ({ format: 'learningapp.progress', envelopeVersion: 1 }),
  'sumă de control greșită': env => ({ ...env, data: { ...env.data, goal: 60 } }),
  'date invalide cu sumă corectă': async (env, s) => { const bad = { ...env.data, theme: 'inexistent' }; return { ...env, data: bad, checksum: (await s._makeEnvelope(bad, 1, 'x')).checksum }; },
};
for (const [name, make] of Object.entries(CORRUPT_CASES)) {
  test(`date corupte (${name}): recuperare, original neatins, salvarea blocată, setările nu declanșează suprascriere`, async () => {
    const { backend, lg, mk } = setup();
    const seed = mk(); await seed.open(); await seed.update(entry('j0', 'anterior')); await seed.update(entry('j1', MARK)); // two saves → a valid `previous` exists
    const corrupt = await make(backend.raw('state', 'current'), seed);
    backend.setRaw('state', 'current', corrupt);
    const before = backend.snapshot();

    const s = mk(); const r = await s.open();
    assert.equal(r.status, 'recovery'); assert.equal(s.status, 'recovery');
    assert.match(r.recovery.message, /nu pot fi citite|deteriorate|Nu am șters/);
    assert.equal(r.recovery.quarantineSaved, true);
    assert.deepEqual(backend.raw('state', 'current'), corrupt, 'originalul din `current` trebuie să rămână identic');

    // the original bytes are preserved in quarantine, verbatim
    const q = await s.listQuarantine(); assert.equal(q.length, 1);
    assert.equal(await s.getQuarantineRaw(q[0].key), safeStringify(corrupt));

    // changing a harmless setting must NOT overwrite anything
    await rejectsCode(s.update(theme('obsidian')), 'RECOVERY_REQUIRED', /blocată|suprascrie/);
    await rejectsCode(s.update(entry('x')), 'RECOVERY_REQUIRED');
    assert.deepEqual(backend.raw('state', 'current'), corrupt);
    assert.equal(backend.raw('state', 'previous') !== undefined, true, '`previous` valid trebuie păstrat');

    // reopening repeatedly does not multiply quarantine entries
    await mk().open(); await mk().open();
    assert.equal((await mk().listQuarantine()).length, 1);
    assert.ok(lg.writes.every(k => k !== LEGACY_KEY));
    assert.notEqual(backend.snapshot(), before, 'doar carantina s-a adăugat'); // quarantine entry is the only change
    assert.deepEqual(backend.keys('state'), ['current', 'previous']);
  });
}

test('date mai noi decât aplicația (plic sau stare): recuperare «versiune mai nouă», nimic modificat', async () => {
  for (const mutate of [env => ({ ...env, envelopeVersion: 9 }), async (env, s) => { const d = { ...env.data, version: 4 }; return s._makeEnvelope(d, 5, 'x'); }]) {
    const { backend, mk } = setup(); const seed = mk(); await seed.open(); await seed.update(theme('aurora'));
    backend.setRaw('state', 'current', await mutate(backend.raw('state', 'current'), seed));
    const raw = backend.raw('state', 'current'); const s = mk(); const r = await s.open();
    assert.equal(r.recovery.reason, 'newer-version'); assert.match(r.recovery.message, /versiune mai nouă/);
    await rejectsCode(s.update(theme('midnight')), 'RECOVERY_REQUIRED'); assert.deepEqual(backend.raw('state', 'current'), raw);
  }
});

test('stocare veche (localStorage) coruptă: izolată, cheia veche neatinsă, salvarea blocată', async () => {
  const bad = '{"version":1,"theme":"midnight","goal":30,"journal":[{"id":"j1","text":"' + MARK;
  const { backend, lg, mk } = setup({ legacy: { [LEGACY_KEY]: bad } });
  const s = mk(); const r = await s.open();
  assert.equal(r.status, 'recovery'); assert.equal(r.recovery.rawText, bad); assert.equal(r.recovery.quarantineSaved, true);
  assert.equal(lg.m.get(LEGACY_KEY), bad); assert.ok(lg.writes.length === 0, 'nimic scris în localStorage');
  await rejectsCode(s.update(theme('obsidian')), 'RECOVERY_REQUIRED');
  assert.equal(backend.raw('state', 'current'), undefined);
  assert.equal(await s.getQuarantineRaw((await s.listQuarantine())[0].key), bad);
});

// ---------------------------------------------------------------- recovery actions
test('recuperare din copia anterioară: restaurează, păstrează originalul în carantină, `previous` neatins', async () => {
  const { backend, mk } = setup(); const seed = mk(); await seed.open();
  await seed.update(entry('a', 'valid-1')); await seed.update(entry('b', 'valid-2'));
  const prevBefore = backend.raw('state', 'previous'); backend.setRaw('state', 'current', '{"stricat');
  const s = mk(); const r = await s.open();
  const src = r.recovery.sources.find(x => x.id === 'previous'); assert.ok(src); assert.equal(src.summary.journal, 1);
  await s.restoreSource('previous');
  assert.equal(s.status, 'ok'); assert.deepEqual(s.state.journal.map(j => j.id), ['a']);
  assert.deepEqual(backend.raw('state', 'previous'), prevBefore, '`previous` nu este atins de restaurarea din recuperare');
  assert.equal((await s.listQuarantine()).length, 1, 'originalul corupt rămâne izolat');
  assert.equal((await mk().open()).status, 'ok');
});

test('recuperare din copia veche din localStorage după pierderea copiei principale (marker prezent) cere confirmare explicită', async () => {
  const { backend, lg, mk } = setup({ legacy: { [LEGACY_KEY]: goodLegacy(), [MARKER_KEY]: JSON.stringify({ revision: 7 }) } });
  const s = mk(); const r = await s.open();
  assert.equal(r.status, 'recovery'); assert.equal(r.recovery.reason, 'primary-missing');
  assert.deepEqual(r.recovery.sources.map(x => x.id), ['legacy']);
  assert.equal(backend.raw('state', 'current'), undefined, 'nu pornește automat din copia veche');
  await s.restoreSource('legacy'); assert.equal(s.state.journal[0].text, 'din stocarea veche');
  assert.ok(lg.writes.every(k => k !== LEGACY_KEY));
});

test('copie principală lipsă fără nicio sursă: nu pornește tăcut de la zero; resetare doar la cerere', async () => {
  const { mk } = setup({ legacy: { [MARKER_KEY]: JSON.stringify({ revision: 3 }) } });
  const s = mk(); const r = await s.open();
  assert.equal(r.recovery.reason, 'primary-missing'); assert.deepEqual(r.recovery.sources, []);
  await rejectsCode(s.update(theme('aurora')), 'RECOVERY_REQUIRED');
  await s.reset(); assert.equal(s.status, 'ok'); assert.equal(s.revision >= 1, true);
});

test('resetare din recuperare: originalul rămâne în carantină, ultima copie valabilă `previous` devine instantaneu', async () => {
  const { backend, mk } = setup(); const seed = mk(); await seed.open(); await seed.update(entry('a')); await seed.update(entry('b'));
  backend.setRaw('state', 'current', { garbage: MARK });
  const s = mk(); await s.open(); await s.reset();
  assert.equal(s.status, 'ok'); assert.equal(s.state.journal.length, 0);
  const q = await s.listQuarantine(); assert.equal(q.length, 1); assert.match(await s.getQuarantineRaw(q[0].key), new RegExp(MARK));
  const snaps = await s.listSnapshots(); assert.ok(snaps.some(x => x.reason === 'pre-reset' && x.valid && x.summary.journal === 1), 'copia valabilă anterioară păstrată');
  await s.update(entry('n')); await s.update(entry('m')); // rotates `previous` twice
  assert.ok((await s.listSnapshots()).some(x => x.reason === 'pre-reset'), 'instantaneul supraviețuiește rotirii');
});

test('dacă salvarea copiei de recuperare eșuează: nicio suprascriere; reîncercare după eliberarea spațiului', async () => {
  const { backend, mk } = setup(); const seed = mk(); await seed.open(); await seed.update(entry('a')); await seed.update(entry('b'));
  backend.setRaw('state', 'current', '{"stricat'); const orig = backend.raw('state', 'current');
  backend.failNext({ op: 'put', store: 'quarantine' }, quota(), 1);
  const s = mk(); const r = await s.open();
  assert.equal(r.recovery.quarantineSaved, false); assert.match(r.recovery.message, /ATENȚIE|nu a putut fi salvată/);
  assert.equal(r.recovery.rawText, '{"stricat', 'datele brute rămân disponibile din memorie pentru export');
  await rejectsCode(s.reset(), 'QUARANTINE_FAILED'); await rejectsCode(s.restoreSource('previous'), 'QUARANTINE_FAILED');
  await rejectsCode(s.restoreData({ ...blankState(), theme: 'aurora' }), 'QUARANTINE_FAILED');
  assert.deepEqual(backend.raw('state', 'current'), orig);
  assert.equal(await s.retryQuarantine(), true);
  await s.reset(); assert.equal(s.status, 'ok'); assert.equal((await s.listQuarantine()).length, 1);
});

test('copia izolată activă nu poate fi ștearsă din greșeală; după rezolvare poate fi ștearsă explicit', async () => {
  const { backend, mk } = setup(); backend.setRaw('state', 'current', 'x');
  const s = mk(); const r = await s.open(); const key = r.recovery.quarantineId;
  await rejectsCode(s.deleteQuarantine(key), 'NOT_ALLOWED');
  await s.reset(); assert.equal((await s.listQuarantine()).length, 1, 'resetarea nu șterge carantina');
  await s.deleteQuarantine(key); assert.equal((await s.listQuarantine()).length, 0);
});

// ---------------------------------------------------------------- write failures, quota, atomicity
test('eșec la scriere: eroare în română, memoria și stocarea neschimbate (atomic, inclusiv `previous`)', async () => {
  const { backend, mk } = setup(); const s = mk(); await s.open(); await s.update(entry('a')); await s.update(entry('b'));
  const before = backend.snapshot(), stateBefore = structuredClone(s.state), rev = s.revision;
  backend.failNext({ op: 'put', store: 'state', key: 'current' }, domError('UnknownError', 'disc'));
  await rejectsCode(s.update(entry('c')), 'WRITE_FAILED', /Salvarea a eșuat/);
  assert.equal(backend.snapshot(), before, 'rollback complet'); assert.deepEqual(s.state, stateBefore); assert.equal(s.revision, rev);
  await s.update(entry('c')); assert.equal(s.state.journal.length, 3, 'revine la normal după eșec');
});

test('tranzacție abandonată la commit: nimic salvat, redeschiderea vede starea consistentă anterioară', async () => {
  const { backend, mk } = setup(); const s = mk(); await s.open(); await s.update(entry('a'));
  backend.failAtCommit(domError('AbortError', 'tx abort'));
  await rejectsCode(s.update(entry('b')), 'WRITE_FAILED');
  const r = await mk().open(); assert.equal(r.status, 'ok'); assert.deepEqual(r.state.journal.map(j => j.id), ['a']);
});

test('cotă depășită la copia automată: se reîncearcă fără copii automate și salvarea reușește', async () => {
  const { backend, clock, mk } = setup(); const s = mk(); await s.open(); await s.update(entry('a'));
  clock.advance(AUTO_SNAPSHOT_MS + 1000);
  backend.failNext({ op: 'put', store: 'snapshots' }, quota(), 1);
  await s.update(entry('b')); assert.equal(s.state.journal.length, 2);
  assert.equal(backend.keys('snapshots').filter(k => k.includes('-auto-')).length, 0);
});

test('cotă depășită definitiv: «Spațiul de stocare este plin», date existente intacte', async () => {
  const { backend, mk } = setup(); const s = mk(); await s.open(); await s.update(entry('a'));
  const before = backend.snapshot();
  backend.failNext({ op: 'put', store: 'state', key: 'current' }, quota(), 99);
  await rejectsCode(s.update(entry('b')), 'QUOTA', /Spațiul de stocare este plin/);
  assert.equal(backend.snapshot(), before); assert.equal(s.state.journal.length, 1);
  backend.clearFaults(); await s.update(entry('b')); assert.equal(s.state.journal.length, 2);
});

test('actualizare invalidă (updater aruncă / produce date ilegale): nimic scris', async () => {
  const { backend, mk } = setup(); const s = mk(); await s.open(); await s.update(entry('a')); const before = backend.snapshot();
  await rejectsCode(s.update(() => { throw new Error('bug'); }), 'INVALID_STATE', /nu sunt valide/);
  await rejectsCode(s.update(st => ({ ...st, goal: 7 })), 'INVALID_STATE');
  await rejectsCode(s.update(st => ({ ...st, journal: [{ id: 'id rău', at: 'x', text: 't' }] })), 'INVALID_STATE');
  assert.equal(backend.snapshot(), before);
});

test('stocare indisponibilă: stare «unavailable», scrierile refuzate, datele vechi expuse pentru export', async () => {
  const { backend, mk } = setup({ legacy: { [LEGACY_KEY]: goodLegacy() } }); backend.available = false;
  const s = mk(); const r = await s.open();
  assert.equal(r.status, 'unavailable'); assert.equal(r.recovery.rawText, goodLegacy());
  await rejectsCode(s.update(theme('aurora')), 'UNAVAILABLE', /nu este disponibilă/);
  const b2 = new MemoryBackend(); b2.failNext({ op: 'get' }, domError('SecurityError'), 1);
  const r2 = await new ProgressStore(b2, { storageManager: null }).open();
  assert.equal(r2.status, 'unavailable'); assert.match(r2.recovery.why, /cod browser: SecurityError/); assert.ok(!/[A-Za-z]+ [a-z]+ (is|was|failed|cannot)/.test(r2.recovery.why), 'fără text brut în engleză');
});

// ---------------------------------------------------------------- backup restore
test('restaurare din backup: instantaneu «pre-restore» al stării curente, apoi poate fi anulată', async () => {
  const { mk } = setup(); const s = mk(); await s.open(); await s.update(entry('mine', 'datele mele'));
  const other = { ...blankState(), theme: 'aurora', journal: [{ id: 'z', at: '2026-02-01T00:00:00.000Z', text: 'din backup' }] };
  const parsed = await parseBackupText(JSON.stringify(await buildBackup(other)));
  await s.restoreData(parsed.data); assert.equal(s.state.journal[0].id, 'z');
  const snap = (await s.listSnapshots()).find(x => x.reason === 'pre-restore'); assert.ok(snap); assert.equal(snap.summary.journal, 1);
  await s.restoreSource(snap.id); assert.equal(s.state.journal[0].id, 'mine', 'restaurarea poate fi anulată');
});

test('restaurare eșuată: datele existente rămân neatinse (scriere atomică), inclusiv instantaneul', async () => {
  const { backend, mk } = setup(); const s = mk(); await s.open(); await s.update(entry('mine'));
  const before = backend.snapshot();
  backend.failNext({ op: 'put', store: 'state', key: 'current' }, domError('UnknownError'), 1);
  await rejectsCode(s.restoreData({ ...blankState(), theme: 'aurora' }), 'WRITE_FAILED');
  assert.equal(backend.snapshot(), before); assert.equal(s.state.journal[0].id, 'mine');
  backend.failAtCommit(domError('AbortError'));
  await rejectsCode(s.restoreData({ ...blankState(), theme: 'aurora' }), 'WRITE_FAILED'); assert.equal(backend.snapshot(), before);
});

test('restaurare cu verificare după scriere: o scriere «pierdută» de stocare este detectată', async () => {
  const { backend, mk } = setup(); const s = mk(); await s.open(); await s.update(entry('mine'));
  const orig = backend._run.bind(backend); let writes = 0;
  backend._run = async (mode, fn) => { const out = await orig(mode, fn); if (mode === 'rw' && ++writes === 1) backend.setRaw('state', 'current', { silently: 'lost' }); return out; };
  await rejectsCode(s.restoreData({ ...blankState(), theme: 'aurora' }), 'WRITE_FAILED', /Verificarea după scriere/);
});

test('restaurare: datele invalide sunt respinse înainte de orice scriere', async () => {
  const { backend, mk } = setup(); const s = mk(); await s.open(); await s.update(entry('mine')); const before = backend.snapshot();
  await rejectsCode(s.restoreData({ ...blankState(), goal: 11 }), 'INVALID_STATE'); assert.equal(backend.snapshot(), before);
});

test('resetare în modul normal: păstrează setările și un instantaneu «pre-reset» recuperabil', async () => {
  const { mk } = setup(); const s = mk(); await s.open(); await s.update(theme('aurora')); await s.update(entry('a'));
  await s.reset(); assert.equal(s.state.theme, 'aurora'); assert.equal(s.state.journal.length, 0);
  const snap = (await s.listSnapshots()).find(x => x.reason === 'pre-reset'); assert.equal(snap.summary.journal, 1);
  await s.restoreSource(snap.id); assert.equal(s.state.journal.length, 1);
});

// ---------------------------------------------------------------- multi-tab
test('două file: conflict detectat, actualizarea este reaplicată pe datele noi, nimic pierdut', async () => {
  const { mk } = setup(); const a = mk(), b = mk(); await a.open(); await b.open();
  await a.update(entry('din-a')); await b.update(entry('din-b'));
  assert.deepEqual(b.state.journal.map(j => j.id).sort(), ['din-a', 'din-b']);
  assert.deepEqual((await mk().open()).state.journal.map(j => j.id).sort(), ['din-a', 'din-b']);
});

test('conflict persistent: după 3 încercări eroare clară, fără suprascriere', async () => {
  const { backend, mk } = setup(); const a = mk(), c = mk(); await a.open(); await c.open(); await a.update(entry('x0'));
  const orig = a._reloadFromDisk.bind(a); let n = 0;
  a._reloadFromDisk = async () => { await orig(); await c.update(entry('c' + n++)); };
  await c.update(entry('init')); // make `a` stale
  await rejectsCode(a.update(theme('aurora')), 'CONFLICT', /altă fereastră/);
  assert.notEqual(backend.raw('state', 'current').data.theme, 'aurora');
});

// ---------------------------------------------------------------- migrations
const V1 = { stateVersion: 1, validate: d => { if (d.version !== 1 || !Array.isArray(d.journal)) throw new Error('v1 invalid'); return d; }, blank: () => ({ version: 1, theme: 'midnight', goal: 30, journal: [], sessions: [], completed: [], reviews: [] }) };
const V2 = { stateVersion: 2, validate: d => { if (d.version !== 2 || !Array.isArray(d.extra)) throw new Error('v2 invalid'); return d; }, blank: () => ({ version: 2, extra: [] }) };

test('runMigrations: lanț valid, lipsă și rezultat invalid', () => {
  assert.equal(runMigrations({ version: 1 }, 3, { 1: d => ({ ...d, version: 2 }), 2: d => ({ ...d, version: 3 }) }).version, 3);
  assert.throws(() => runMigrations({ version: 1 }, 2, {}), /Lipsește migrarea/);
  assert.throws(() => runMigrations({ version: 1 }, 2, { 1: d => d }), /rezultat invalid/);
});

test('migrare reușită: instantaneu «pre-migration» cu versiunea veche, notificare, fără re-migrare', async () => {
  const { backend, mk } = setup(); const v1 = mk(V1); await v1.open(); await v1.update(entry('a', 'păstrat'));
  const s = mk({ ...V2, migrations: { 1: d => ({ ...d, version: 2, extra: [] }) } }); const r = await s.open();
  assert.equal(r.status, 'ok'); assert.equal(r.state.version, 2); assert.equal(r.state.journal[0].text, 'păstrat'); assert.equal(r.notices.length, 1);
  const snap = (await s.listSnapshots()).find(x => x.reason === 'pre-migration'); assert.ok(snap && snap.valid);
  assert.equal(backend.raw('snapshots', backend.keys('snapshots').find(k => k.includes('pre-migration'))).env.data.version, 1);
  const again = mk({ ...V2, migrations: { 1: () => { throw new Error('nu trebuie rulat'); } } }); assert.equal((await again.open()).status, 'ok');
});

test('migrare eșuată (excepție / rezultat invalid / scriere eșuată): original neatins, salvarea blocată', async () => {
  for (const [label, migrations, fault] of [['excepție', { 1: () => { throw new Error('boom'); } }], ['versiune greșită', { 1: d => d }], ['scriere', { 1: d => ({ ...d, version: 2, extra: [] }) }, true]]) {
    const { backend, mk } = setup(); const v1 = mk(V1); await v1.open(); await v1.update(entry('a'));
    const original = backend.raw('state', 'current');
    if (fault) backend.failNext({ op: 'put', store: 'state', key: 'current', mode: 'rw' }, quota(), 1);
    const s = mk({ ...V2, migrations }); const r = await s.open();
    assert.equal(r.status, 'recovery', label); assert.equal(r.recovery.reason, 'migration-failed', label);
    assert.deepEqual(backend.raw('state', 'current'), original, label);
    await rejectsCode(s.update(theme('aurora')), 'RECOVERY_REQUIRED');
    assert.equal((await mk(V1).open()).status, 'ok', 'versiunea veche a aplicației încă poate citi datele: ' + label);
  }
});

test('migrare din stocarea veche (localStorage → IndexedDB): verificată prin recitire, cheia veche neatinsă, marker scris', async () => {
  const { backend, lg, mk } = setup({ legacy: { [LEGACY_KEY]: goodLegacy() } });
  const s = mk(); const r = await s.open();
  assert.equal(r.status, 'ok'); assert.equal(r.state.theme, 'aurora'); assert.equal(s.revision, 1); assert.equal(r.notices.length, 1);
  assert.equal(lg.m.get(LEGACY_KEY), goodLegacy()); assert.deepEqual(lg.writes, [MARKER_KEY]);
  assert.equal(backend.raw('state', 'current').reason, 'migrare-din-stocarea-veche');
  lg.m.set(LEGACY_KEY, goodLegacy({ theme: 'obsidian' })); // stale legacy must never override the new store
  assert.equal((await mk().open()).state.theme, 'aurora');
});

test('migrare din stocarea veche eșuată: progresul rămâne în localStorage, aplicația în recuperare, nimic pierdut', async () => {
  const { backend, lg, mk } = setup({ legacy: { [LEGACY_KEY]: goodLegacy() } });
  backend.failNext({ op: 'put', store: 'state', key: 'current' }, quota(), 1);
  const s = mk(); const r = await s.open();
  assert.equal(r.status, 'recovery'); assert.equal(r.recovery.reason, 'migration-failed'); assert.equal(lg.m.get(LEGACY_KEY), goodLegacy());
  assert.equal(backend.raw('state', 'current'), undefined);
  assert.equal((await mk().open()).status, 'ok', 'la următoarea deschidere migrarea reușește');
});

// ---------------------------------------------------------------- snapshots, persistence, misc
test('instantanee: număr limitat, cele automate se elimină primele, cele de resetare/restaurare rămân', async () => {
  const { backend, clock, mk } = setup(); const s = mk(); await s.open(); await s.update(entry('a'));
  await s.reset();
  for (let i = 0; i < 14; i++) { clock.advance(AUTO_SNAPSHOT_MS + 1000); await s.update(entry('n' + i)); }
  const keys = backend.keys('snapshots'); assert.ok(keys.length <= MAX_SNAPSHOTS, 'prea multe: ' + keys.length);
  assert.ok(keys.some(k => k.includes('-pre-reset-')), 'instantaneul de resetare a fost eliminat');
});

test('persistență: suportată/refuzată/eroare/lipsă — fără a pretinde garanții', async () => {
  const mkSm = o => ({ persisted: async () => false, persist: async () => true, estimate: async () => ({ usage: 10, quota: 100 }), ...o });
  const { mk } = setup();
  const s1 = mk({ storageManager: mkSm() });
  assert.deepEqual(await s1.persistence(), { supported: true, persisted: false, usage: 10, quota: 100 });
  assert.deepEqual(await s1.requestPersistence(), { supported: true, granted: true });
  assert.equal((await mk({ storageManager: mkSm({ persist: async () => false }) }).requestPersistence()).granted, false);
  assert.deepEqual(await mk({ storageManager: mkSm({ persist: async () => { throw new Error('x'); } }) }).requestPersistence(), { supported: true, granted: false, error: true });
  assert.deepEqual(await mk({ storageManager: null }).requestPersistence(), { supported: false, granted: false });
  assert.equal((await mk({ storageManager: null }).persistence()).supported, false);
  assert.equal((await mk({ storageManager: mkSm({ persisted: async () => { throw new Error('x'); } }) }).persistence()).persisted, null);
});

test('classifyError: cotă, indisponibil, generic; mesajele sunt în română', () => {
  assert.equal(classifyError(domError('QuotaExceededError')).code, 'QUOTA');
  assert.equal(classifyError(Object.assign(new Error('x'), { code: 22 })).code, 'QUOTA');
  assert.equal(classifyError(domError('SecurityError')).code, 'UNAVAILABLE');
  assert.equal(classifyError(new Error('altceva')).code, 'WRITE_FAILED');
  const e = new StoreError('CONFLICT'); assert.equal(classifyError(e), e);
});

test('metadate: ultimul backup se păstrează între sesiuni', async () => {
  const { mk } = setup(); const s = mk(); await s.open(); await s.setMeta({ lastBackupAt: '2026-01-01T00:00:00.000Z' });
  assert.equal((await mk().getMeta()).lastBackupAt, '2026-01-01T00:00:00.000Z');
});
