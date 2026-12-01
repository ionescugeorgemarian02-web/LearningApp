import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { blankState } from '../core.js';
import { canonicalJSON, sha256Hex, sha256HexSync, buildBackup, parseBackupText, parseBackupBytes, BackupError, MAX_BACKUP_BYTES } from '../backup.js';

const rich = () => ({ ...blankState(), theme: 'aurora', goal: 45,
  journal: [{ id: 'j1', at: '2026-01-01T10:00:00.000Z', text: 'Reflecție cu diacritice: ș ț ă î â' }],
  sessions: [{ at: '2026-01-01T10:00:00.000Z', seconds: 600 }], completed: [{ id: 'l1', at: '2026-01-02T10:00:00.000Z' }],
  reviews: [{ id: 'c1', due: '2026-01-05T10:00:00.000Z', step: 2 }] });
const enc = s => new TextEncoder().encode(s);
const rejects = (p, code) => assert.rejects(p, e => e instanceof BackupError && e.code === code, `cod așteptat ${code}`);

test('sha256: vectori cunoscuți, JS și platformă dau același rezultat', async () => {
  for (const s of ['', 'abc', 'ș ț ă î â — diacritice', 'x'.repeat(1000), 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64)]) {
    const expected = createHash('sha256').update(s).digest('hex');
    assert.equal(sha256HexSync(s), expected, 'JS: ' + s.slice(0, 12));
    assert.equal(await sha256Hex(s), expected, 'platformă: ' + s.slice(0, 12));
  }
  assert.equal(sha256HexSync('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('canonicalJSON: ordinea cheilor nu contează', () => {
  assert.equal(canonicalJSON({ b: 1, a: [2, { d: 1, c: 2 }] }), canonicalJSON({ a: [2, { c: 2, d: 1 }], b: 1 }));
});

test('pozitiv: backup complet → serializare → parsare păstrează datele identic', async () => {
  const b = await buildBackup(rich(), 1000);
  const r = await parseBackupText(JSON.stringify(b));
  assert.equal(r.kind, 'backup');
  assert.deepEqual(r.data, rich());
  assert.deepEqual(r.summary, { journal: 1, sessions: 1, completed: 1, reviews: 1, theme: 'aurora', goal: 45 });
});

test('pozitiv: backup cu BOM și cu bytes UTF-8', async () => {
  const text = JSON.stringify(await buildBackup(rich()));
  assert.equal((await parseBackupText('﻿' + text)).kind, 'backup');
  assert.equal((await parseBackupBytes(enc(text))).data.journal[0].text.includes('ș ț'), true);
});

test('pozitiv: format vechi (stare simplă) acceptat cu avertisment', async () => {
  const r = await parseBackupText(JSON.stringify(rich()));
  assert.equal(r.kind, 'legacy-unsigned'); assert.equal(r.warnings.length, 1);
});

test('negativ: JSON corupt/trunchiat', async () => {
  const text = JSON.stringify(await buildBackup(rich()));
  await rejects(parseBackupText(text.slice(0, text.length - 40)), 'NOT_JSON');
  await rejects(parseBackupText(''), 'NOT_JSON');
  await rejects(parseBackupText('{"format":'), 'NOT_JSON');
});

test('negativ: bytes non-UTF-8, gol, prea mare', async () => {
  await rejects(parseBackupBytes(new Uint8Array([0xff, 0xfe, 0x7b, 0x7d])), 'NOT_UTF8');
  await rejects(parseBackupBytes(new Uint8Array(0)), 'NOT_JSON');
  await rejects(parseBackupBytes({ byteLength: MAX_BACKUP_BYTES + 1 }), 'TOO_LARGE');
});

test('negativ: nu este backup (alt JSON, array, null, primitive)', async () => {
  for (const t of ['{"a":1}', '[]', 'null', '42', '"text"']) await rejects(parseBackupText(t), 'NOT_BACKUP');
});

test('negativ: sumă de control greșită după modificarea datelor', async () => {
  const b = await buildBackup(rich()); b.data.journal[0].text = 'modificat';
  await rejects(parseBackupText(JSON.stringify(b)), 'CHECKSUM');
});

test('negativ: backup incomplet (fără date, fără checksum, checksum malformat)', async () => {
  const b = await buildBackup(rich());
  const noData = { ...b }; delete noData.data; await rejects(parseBackupText(JSON.stringify(noData)), 'INCOMPLETE');
  const noSum = { ...b }; delete noSum.checksum; await rejects(parseBackupText(JSON.stringify(noSum)), 'INCOMPLETE');
  await rejects(parseBackupText(JSON.stringify({ ...b, checksum: { alg: 'sha256', value: 'abc' } })), 'INCOMPLETE');
  await rejects(parseBackupText(JSON.stringify({ ...b, checksum: { alg: 'md5', value: b.checksum.value } })), 'INCOMPLETE');
});

test('negativ: versiuni incompatibile (backup nou, stare nouă, versiune invalidă)', async () => {
  const b = await buildBackup(rich());
  await rejects(parseBackupText(JSON.stringify({ ...b, backupVersion: 3 })), 'NEWER_VERSION');
  await rejects(parseBackupText(JSON.stringify({ ...b, backupVersion: 0 })), 'INCOMPATIBLE');
  await rejects(parseBackupText(JSON.stringify({ ...b, backupVersion: '1' })), 'INCOMPATIBLE');
  const future = { ...rich(), version: 2 };
  await rejects(parseBackupText(JSON.stringify(future)), 'NEWER_VERSION');
  const signedFuture = { ...b, data: future }; signedFuture.checksum = { alg: 'sha256', value: sha256HexSync(canonicalJSON(future)) };
  await rejects(parseBackupText(JSON.stringify(signedFuture)), 'NEWER_VERSION');
});

test('negativ: date interne invalide cu sumă de control corectă (identificatori invalizi, valori ilegale)', async () => {
  const bad = rich(); bad.journal[0].id = 'id invalid cu spații';
  const doc = { format: 'learningapp.backup', backupVersion: 1, createdAt: 'x', checksum: { alg: 'sha256', value: sha256HexSync(canonicalJSON(bad)) }, data: bad };
  await rejects(parseBackupText(JSON.stringify(doc)), 'INVALID_DATA');
  const dup = rich(); dup.completed.push({ ...dup.completed[0] });
  await rejects(parseBackupText(JSON.stringify({ ...doc, checksum: { alg: 'sha256', value: sha256HexSync(canonicalJSON(dup)) }, data: dup })), 'INVALID_DATA');
  const badGoal = rich(); badGoal.goal = 7;
  await rejects(parseBackupText(JSON.stringify(badGoal)), 'INVALID_DATA');
});

test('buildBackup refuză o stare invalidă (nu produce backupuri corupte)', async () => {
  await assert.rejects(buildBackup({ ...rich(), goal: 3 }));
});

test('parsarea nu modifică intrarea și nu are efecte secundare', async () => {
  const text = JSON.stringify(await buildBackup(rich()));
  const before = text.slice(); await parseBackupText(text);
  assert.equal(text, before);
});
