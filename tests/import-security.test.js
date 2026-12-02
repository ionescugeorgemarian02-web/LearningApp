// Importer security (gate A1) — permanent regression tests for the F3B findings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { validateCatalog } from '../core.js';
import { validatePack } from '../tools/content/contract.mjs';
import { unsafeTextProblem, urlProblem } from '../tools/content/integrity.mjs';
import { approveAll, OPTS } from './helpers/approve.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const v1 = () => ({ version: 1, modules: [{ id: 'm1', title: 'Modul', description: 'D' }], sources: [{ id: 's1', title: 'T', author: 'A', license: 'CC-BY' }],
  lessons: [{ id: 'l1', moduleId: 'm1', title: 'L', minutes: 5, sections: [{ heading: 'H', text: 'Text' }], references: [{ sourceId: 's1', locator: 'p. 1' }],
    questions: [{ prompt: 'Q?', options: [{ text: 'a', correct: true, feedback: 'f' }, { text: 'b', correct: false, feedback: 'f' }] }] }], cards: [] });

const BAD_URLS = ['http://exemplu.ro/x', 'javascript:alert(1)', 'data:text/html,<b>x</b>', 'ftp://exemplu.ro/', 'https://u:p@exemplu.ro/', 'https://u@exemplu.ro/', 'https://exemplu.ro/a b', 'https://exemplu.ro/‮', '//exemplu.ro', 'exemplu.ro', '', 5, null === 0];
const GOOD_URLS = ['https://exemplu.ro/', 'https://example.org/a/b?c=d#e', 'https://doi.org/10.1000/xyz'];

test('URL: doar https, fără credențiale, fără caractere ascunse (regulă comună v1/v2)', () => {
  for (const u of BAD_URLS) assert.notEqual(urlProblem(u), null, String(u));
  for (const u of GOOD_URLS) assert.equal(urlProblem(u), null, u);
});
test('catalog v1: URL nesigur respins, https acceptat (control pozitiv)', () => {
  for (const u of BAD_URLS.filter(x => typeof x === 'string' && x)) { const c = v1(); c.sources[0].url = u; assert.throws(() => validateCatalog(c), /respins|Protocol|URL/, u); }
  for (const u of GOOD_URLS) { const c = v1(); c.sources[0].url = u; assert.doesNotThrow(() => validateCatalog(c), u); }
});
test('pachet v2: URL nesigur respins la surse, https acceptat', () => {
  for (const u of BAD_URLS.filter(x => typeof x === 'string' && x)) { const p = approveAll(); p.sources[0].url = u; assert.ok(validatePack(p, OPTS).errors.some(e => /url/.test(e.path)), u); }
  const ok = approveAll(); ok.sources[0].url = 'https://doi.org/10.1000/xyz'; assert.equal(validatePack(ok, OPTS).errors.filter(e => /url/.test(e.path)).length, 0);
});

const HIDDEN = ['‮', '‭', '⁦', '⁩', '​', '‎', '⁠', '﻿', '\u0000', '\u0007', '\u007F', '\u0085', ' ', ' ', '\uD800', '�'];
test('text: caractere de control, invizibile, BiDi, surrogate singure și U+FFFD sunt detectate; diacritice și \\n sunt permise', () => {
  for (const ch of HIDDEN) assert.notEqual(unsafeTextProblem('ab' + ch + 'cd'), null, 'U+' + ch.charCodeAt(0).toString(16));
  for (const ok of ['Ședință șî țară ăîâ ȘȚ', 'rând 1\nrând 2\tcu tab\r\n', '😀 emoji valid', '«ghilimele» „românești”']) assert.equal(unsafeTextProblem(ok), null, ok);
});
test('catalog v1 și pachet v2: orice câmp text cu caractere ascunse este respins (nu doar câmpurile principale)', () => {
  for (const ch of ['‮', '​', '\u0000']) {
    const c = v1(); c.lessons[0].questions[0].options[1].feedback = 'f' + ch; assert.throws(() => validateCatalog(c), /nepermis/);
    const d = v1(); d.sources[0].license = 'CC' + ch; assert.throws(() => validateCatalog(d), /nepermis/);
    const p = approveAll(); p.claims[0].support[0].locator = 'p. 1' + ch; assert.ok(validatePack(p, OPTS).errors.some(e => /nepermis/.test(e.msg)));
    const q = approveAll(); q.lessons[0].provenance.reviews[0].justification += ch; assert.ok(validatePack(q, OPTS).errors.some(e => /nepermis/.test(e.msg)));
  }
});
test('chei periculoase (__proto__, constructor, prototype) respinse în ambele formate', () => {
  const p = approveAll(); p.lessons[0].extra = JSON.parse('{"__proto__": {"x": 1}}'); assert.ok(validatePack(p, OPTS).errors.some(e => /cheie nepermisă/.test(e.msg)));
  const c = JSON.parse(JSON.stringify(v1()).replace('"title":"Modul"', '"constructor":{"a":1},"title":"Modul"')); assert.throws(() => validateCatalog(c), /cheie nepermisă/);
});
test('mesajul de eroare arată calea câmpului afectat', () => {
  const p = approveAll(); p.lessons[0].segments[0].body = 'x‮y'; const e = validatePack(p, OPTS).errors.find(x => /nepermis/.test(x.msg));
  assert.match(e.path, /lessons\[0\]\.segments\[0\]\.body/); assert.match(e.msg, /U\+202E/);
});

// ---- CSP și randare sigură (verificări statice; comportamentul real este în tests/e2e/phase3b.e2e.cjs)
test('index.html: CSP strict în meta (default-src self, fără unsafe-*, fără object/base/form externe)', () => {
  const m = read('index.html').match(/<meta[^>]+http-equiv="Content-Security-Policy"[^>]*content="([^"]+)"/i);
  assert.ok(m, 'lipsește CSP');
  const dirs = Object.fromEntries(m[1].split(';').map(x => x.trim().split(/\s+/)).filter(a => a[0]).map(([k, ...v]) => [k, v]));
  assert.deepEqual(dirs['default-src'], ["'self'"]); assert.deepEqual(dirs['script-src'], ["'self'"]); assert.deepEqual(dirs['object-src'], ["'none'"]);
  assert.deepEqual(dirs['base-uri'], ["'none'"]); assert.deepEqual(dirs['form-action'], ["'none'"]); assert.deepEqual(dirs['connect-src'], ["'self'"]);
  assert.ok(!/unsafe-|\*|https?:|data:/.test(m[1].replace(/img-src[^;]*/, '')), 'sursă externă sau unsafe în CSP');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(read('index.html')), 'script inline în index.html');
  assert.ok(!/\son\w+\s*=/.test(read('index.html')), 'handler inline în index.html');
});
test('cod: niciun innerHTML/eval/new Function/document.write; legăturile externe sunt https cu rel noopener noreferrer', () => {
  for (const f of ['app.js', 'safety-ui.js', 'storage.js', 'library.js', 'catalog-view.js', 'full-backup.js', 'published.js', 'learn-ui.js', 'train-ui.js', 'today-ui.js', 'lesson-ui.js', 'library-ui.js', 'progress-ui.js', 'access.js', 'lesson-flow.js', 'exercise-ui.js']) {
    const src = read(f); assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|importScripts/.test(src), f);
  }
  const app = read('app.js'); assert.match(app, /urlProblem\(s\.url\)/); assert.match(app, /noopener noreferrer/);
});
test('sw.js: toate modulele importate de aplicație (inclusiv validatorul comun) sunt în lista offline', () => {
  const sw = read('sw.js'), assets = [...sw.matchAll(/'\.\/([^']+)'/g)].map(m => m[1]);
  const seen = new Set(), todo = ['app.js'];
  while (todo.length) {
    const f = todo.pop(); if (seen.has(f)) continue; seen.add(f);
    for (const m of read(f).matchAll(/from\s+["'](\.\.?\/[^"']+)["']/g)) todo.push(path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1])));
  }
  for (const f of seen) if (!assets.includes(f)) assert.fail(`${f} este importat dar lipsește din sw.js ASSETS`);
  assert.ok(seen.has('tools/content/contract.mjs') && seen.has('tools/content/integrity.mjs'));
  // the cache name must change whenever a shell file changes; v7 = F4 modules
  const v = /learningapp-shell-'\s*;?\s*const CACHE=PREFIX\+'v(\d+)'/.exec(sw); assert.ok(v && Number(v[1]) >= 7, 'versiunea cache-ului nu a fost mărită: ' + (v && v[1]));
});
