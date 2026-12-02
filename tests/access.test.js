import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAll } from '../tools/content/build-library.mjs';
import { approveForPersonalUse, CONFIRM_PHRASE } from '../owner-review.js';
import { projectPacks } from '../catalog-view.js';
import { blankState } from '../core.js';
import { buildContext } from '../scheduler.js';
import { allMastery, moduleAvailability } from '../mastery.js';
import { moduleOpen, lessonAccess, itemAccessChecker, openItems, chapterAccess, diagnosticAccess } from '../access.js';
import { sectionItems, transferItems } from '../learn.js';

const TODAY = '2026-12-02', NOW = Date.parse(TODAY + 'T09:00:00Z');
const { index } = projectPacks(buildAll({ write: false }).results.map(r => approveForPersonalUse(r.pack, { ownerName: 'Test', phrase: CONFIRM_PHRASE, today: TODAY })));
const avail = st => moduleAvailability(index, allMastery(st, index, NOW, buildContext(st, index)));
const S0 = blankState(), A0 = avail(S0);
const locked = [...index.modules.values()].find(m => !moduleOpen(A0, m.id) && (m.lessonIds ?? []).length && (m.diagnosticItemIds ?? []).length);
const open = [...index.modules.values()].find(m => moduleOpen(A0, m.id) && (m.lessonIds ?? []).length);
const lockedLesson = index.lessons.get(locked.lessonIds[0]), lockedItem = index.items.get(lockedLesson.itemIds[0]);
const attempt = (it, at = NOW - 1000) => ({ id: 'a-' + it.id, itemId: it.id, itemRev: it.rev, lessonId: null, lessonRev: null, packId: it.packId, type: it.type, at: new Date(at).toISOString(), result: 'incorrect', score: 0, response: {} });

test('premise: un utilizator nou are module deschise și module blocate', () => {
  assert.ok(locked && open, 'biblioteca trebuie să aibă ambele cazuri');
});

test('lecție: nouă într-un modul blocat → închisă, cu explicația motorului; începută → deschisă', () => {
  const a = lessonAccess(S0, index, A0, lockedLesson.id);
  assert.equal(a.open, false); assert.ok(a.reason.length > 10);
  const started = { ...S0, completed: [{ id: lockedLesson.id, at: new Date(NOW).toISOString(), rev: 1 }] };
  assert.equal(lessonAccess(started, index, A0, lockedLesson.id).open, true);
  assert.equal(lessonAccess(S0, index, A0, open.lessonIds[0]).open, true);
  assert.equal(lessonAccess(S0, index, A0, 'les.nu-exista').open, false);
});

test('exerciții: cele noi din module blocate sunt excluse; cele încercate rămân (greșeli, recapitulări)', () => {
  const ok = itemAccessChecker(S0, index, A0);
  assert.equal(ok(lockedItem), false);
  const st = { ...S0, attempts: [attempt(lockedItem)] };
  assert.equal(itemAccessChecker(st, index, A0)(lockedItem), true);
  const tr = openItems(S0, index, A0, transferItems(S0, index, { limit: 500, now: NOW }));
  assert.ok(tr.length > 0 && tr.every(ok));
});

test('selector pe capitole: capitol blocat neselectabil; devine parțial după o încercare; serie fără exerciții noi blocate', () => {
  assert.equal(chapterAccess(S0, index, A0, locked.id).selectable, false);
  assert.equal(chapterAccess(S0, index, A0, open.id).selectable, true);
  const st = { ...S0, attempts: [attempt(lockedItem)] };
  const c = chapterAccess(st, index, A0, locked.id); assert.equal(c.selectable, true); assert.equal(c.partial, true);
  const items = openItems(st, index, A0, sectionItems(st, index, { moduleIds: [locked.id], limit: 50, now: NOW }));
  assert.deepEqual(items.map(i => i.id), [lockedItem.id], 'doar exercițiul deja început');
});

test('diagnostic: nu pornește într-un modul blocat; unul început se poate termina', () => {
  assert.equal(diagnosticAccess(S0, A0, locked).open, false);
  const st = { ...S0, diagnostics: [{ id: 'd1', moduleId: locked.id, moduleRev: locked.rev, packId: null, startedAt: new Date(NOW).toISOString(), finishedAt: null, itemIds: [], attemptIds: [] }] };
  assert.equal(diagnosticAccess(st, A0, locked).open, true);
  assert.equal(diagnosticAccess(S0, A0, open).open, true);
});

test('modulele necunoscute motorului (materiale v1) nu sunt restricționate', () => {
  assert.equal(moduleOpen(new Map(), 'mod.v1-vechi'), true);
});
