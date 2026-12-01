// F3B: reproducerea defectelor de import/securitate/compatibilitate, scrisă ÎNAINTE de corecții.
// Fiecare test afirmă comportamentul corect; pe codul F3A aceste teste EȘUEAZĂ (vezi mesajul fiecăruia).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateCatalog, blankState, validateState } from '../core.js';
import { ProgressStore } from '../store.js';
import { MemoryBackend } from './helpers/memory-backend.js';
import { validatePack } from '../tools/content/contract.mjs';
import { approveAll, OPTS } from './helpers/approve.js';

const published = JSON.parse(readFileSync(new URL('./fixtures/published-gh-pages.json', import.meta.url), 'utf8')).keys;
const v1 = () => ({ version: 1, modules: [{ id: 'm1', title: 'Modul', description: 'D' }], sources: [{ id: 's1', title: 'T', author: 'A', license: 'CC-BY' }],
  lessons: [{ id: 'l1', moduleId: 'm1', title: 'L', minutes: 5, sections: [{ heading: 'H', text: 'Text' }], references: [{ sourceId: 's1', locator: 'p. 1' }],
    questions: [{ prompt: 'Q?', options: [{ text: 'a', correct: true, feedback: 'f' }, { text: 'b', correct: false, feedback: 'f' }] }] }], cards: [] });

test('R1 catalog v1: URL http:// acceptat (A1 cere doar https)', () => {
  const c = v1(); c.sources[0].url = 'http://exemplu.ro/sursa';
  assert.throws(() => validateCatalog(c), /https|Protocol/);
});
test('R2 catalog v1: URL cu utilizator/parolă acceptat', () => {
  const c = v1(); c.sources[0].url = 'https://utilizator:parola@exemplu.ro/';
  assert.throws(() => validateCatalog(c), /URL|credențiale|Protocol/);
});
test('R3 catalog v1: caractere de control și BiDi acceptate în text (conținut injectat/deghizat)', () => {
  for (const bad of ['Text ‮invers', 'Text\u0000nul', 'Text⁦izolat', 'Text​zero-width']) {
    const c = v1(); c.lessons[0].sections[0].text = bad;
    assert.throws(() => validateCatalog(c), /caracter|control|nepermis/i, JSON.stringify(bad));
  }
});
test('R4 pachet v2: caractere de control și BiDi acceptate în text', () => {
  for (const bad of ['Text ‮invers', 'Text\u0000nul', 'Text⁦izolat']) {
    const p = approveAll(); p.lessons[0].segments[0].body = bad;
    const r = validatePack(p, OPTS);
    assert.ok(r.errors.some(e => /caracter|control/i.test(e.msg) && /body/.test(e.path)), 'neprins: ' + JSON.stringify(bad));
  }
});
test('R5 pachet v2: URL cu utilizator/parolă acceptat la surse', () => {
  const p = approveAll(); p.sources[0].url = 'https://user:pass@example.org/x';
  assert.ok(validatePack(p, OPTS).errors.some(e => /url/.test(e.path) && /credențiale|utilizator/i.test(e.msg)));
});
test('R6 index.html nu are CSP strict (gate A1: CSP prezent)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const m = html.match(/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*content=["']([^"']+)["']/i);
  assert.ok(m, 'lipsește meta CSP');
  assert.match(m[1], /default-src 'self'/); assert.match(m[1], /object-src 'none'/); assert.match(m[1], /base-uri 'none'/);
  assert.doesNotMatch(m[1], /unsafe-inline|unsafe-eval/);
});
test('R7 importatorul din aplicație nu acceptă pachete v2 (modul catalog)', async () => {
  const { CatalogStore } = await import('../storage.js');
  const b = new MemoryBackend();
  await assert.doesNotReject(new CatalogStore(b).save(approveAll()), 'pachet v2 conform respins de importatorul actual (schema v1)');
});
test('R8 progresul versiunii publicate (gh-pages, în learningapp.library.v1/packs/state) nu este găsit de F2', async () => {
  // F2 caută doar learningapp.progress.v1 și localStorage; versiunea publicată șterge cheia localStorage după prima rulare.
  const store = new ProgressStore(new MemoryBackend(), { legacy: { get: () => null, set() {} } });
  const r = await store.open();
  assert.equal(r.state.completed.length, published.state.completed.length, 'progresul din versiunea publicată nu este recuperat');
});
test('R9 starea publicată cu obiectiv de 10 minute nu trece de validateState din F2 (ar bloca migrarea)', () => {
  assert.equal(published.state.goal, 10);
  assert.doesNotThrow(() => validateState(published.state));
});
