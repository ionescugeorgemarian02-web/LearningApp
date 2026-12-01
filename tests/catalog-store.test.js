import test from 'node:test';
import assert from 'node:assert/strict';
import { CatalogStore } from '../storage.js';
import { StoreError } from '../store.js';
import { MemoryBackend, domError } from './helpers/memory-backend.js';

const catalog = (title = 'Modul') => ({ version: 1, modules: [{ id: 'm1', title, description: 'Descriere' }], sources: [{ id: 's1', title: 'T', author: 'A', license: 'CC-BY' }],
  lessons: [{ id: 'l1', moduleId: 'm1', title: 'Lecție', minutes: 10, sections: [{ heading: 'H', text: 'Text' }], references: [{ sourceId: 's1', locator: 'p. 1' }],
    questions: [{ prompt: 'Q?', options: [{ text: 'a', correct: true, feedback: 'f' }, { text: 'b', correct: false, feedback: 'f' }] }] }], cards: [] });
const empty = { version: 1, modules: [], lessons: [], sources: [], cards: [] };

test('catalog: salvare, citire și redeschidere', async () => {
  const b = new MemoryBackend(); await new CatalogStore(b).save(catalog('Unu'));
  assert.equal((await new CatalogStore(b).read()).modules[0].title, 'Unu');
  assert.equal(await new CatalogStore(new MemoryBackend()).read(), null);
});

test('import invalid (schemă, referințe, identificatori, versiune): respins, catalogul existent neatins', async () => {
  const b = new MemoryBackend(), s = new CatalogStore(b); await s.save(catalog('Bun')); const before = b.snapshot();
  const bad = [
    { ...catalog(), version: 2 }, { ...catalog(), modules: [{ id: 'id rău', title: 't', description: 'd' }] },
    (() => { const c = catalog(); c.lessons[0].moduleId = 'inexistent'; return c; })(),
    (() => { const c = catalog(); c.lessons[0].references[0].sourceId = 'lipsa'; return c; })(),
    (() => { const c = catalog(); c.lessons[0].questions[0].options[1].correct = true; return c; })(),
    (() => { const c = catalog(); c.sources[0].url = 'javascript:alert(1)'; return c; })(),
    null, 'text', 42, [],
  ];
  for (const c of bad) { await assert.rejects(s.save(c)); assert.equal(b.snapshot(), before); }
  assert.equal((await s.read()).modules[0].title, 'Bun');
});

test('scriere eșuată sau cotă depășită: catalogul existent rămâne, mesaj în română', async () => {
  const b = new MemoryBackend(), s = new CatalogStore(b); await s.save(catalog('Vechi')); const before = b.snapshot();
  b.failNext({ op: 'put', store: 'packs' }, domError('QuotaExceededError'), 1);
  await assert.rejects(s.save(catalog('Nou')), e => e instanceof StoreError && e.code === 'QUOTA' && /Spațiul de stocare este plin/.test(e.message));
  b.failAtCommit(domError('AbortError'));
  await assert.rejects(s.save(catalog('Nou')), e => e.code === 'WRITE_FAILED');
  assert.equal(b.snapshot(), before);
});

test('catalog stocat invalid: citirea eșuează explicit, dar nu șterge nimic', async () => {
  const b = new MemoryBackend(); b.setRaw('packs', 'active', { version: 1, modules: 'nu e listă' }); const before = b.snapshot();
  await assert.rejects(new CatalogStore(b).read(), /Pachet incompatibil/);
  assert.equal(b.snapshot(), before);
});

test('catalog: eliminare, stocare indisponibilă', async () => {
  const b = new MemoryBackend(), s = new CatalogStore(b); await s.save(empty); await s.clear(); assert.equal(await s.read(), null);
  b.available = false;
  for (const op of [() => s.read(), () => s.save(empty), () => s.clear()]) await assert.rejects(op(), e => e.code === 'UNAVAILABLE');
});
