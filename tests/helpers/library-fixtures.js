// Synthetic content for F3B tests (no real lessons): versions of one catalog pack, plus retirement/replacement variants.
import { approveAll, baseFixture, restamp, review, fpOf, human, COLS } from './approve.js';
import { computeFingerprints } from '../../tools/content/contract.mjs';

export const pack1 = () => { const p = baseFixture(); p.pack.version = '1.0.0'; return approveAll(p); };

// Re-approves every live entity with fresh, current reviews (after deliberate edits).
export function reapprove(p) { return approveAll(p); }

// v1.1.0: lesson text edited (rev 2), everything restamped so it stays approved and current.
export function pack2Updated() {
  const p = pack1(); p.pack.version = '1.1.0';
  p.lessons[0].segments[0].body = 'Text explicativ de test, revizuit.'; p.lessons[0].rev = 2;
  return restamp(p);
}

// v2.0.0: the lesson is retired and replaced by a new compatible lesson in the same module.
export function pack3Replaced() {
  const p = pack1(); p.pack.version = '2.0.0';
  const old = p.lessons[0], neu = structuredClone(old);
  neu.id = 'les.test-lesson-2'; neu.rev = 1; neu.title = 'Lecție de test, versiunea nouă'; neu.provenance = { createdBy: 'ai', reviews: [] };
  p.lessons.push(neu); p.modules[0].lessonIds = p.modules[0].lessonIds.filter(i => i !== old.id).concat(neu.id); p.modules[0].rev += 1;
  old.status = 'retired'; p.retired = [{ id: old.id, replacedBy: neu.id }];
  return approveAll(p);
}

// Another independent pack (different ids) for cross-pack tests.
export function otherPack(suffix = 'b') {
  const raw = JSON.stringify(baseFixture());
  const ids = new Set(); for (const col of COLS) for (const e of JSON.parse(raw)[col]) ids.add(e.id);
  let s = raw;
  for (const id of [...ids].sort((a, b) => b.length - a.length)) s = s.split(`"${id}"`).join(`"${id}-${suffix}"`);
  const p = JSON.parse(s); p.pack.id = 'pack.alt-' + suffix; p.pack.title = 'Pachet alternativ ' + suffix;
  return approveAll(p);
}
export { review, fpOf, human, computeFingerprints };

// A pack with one item of EVERY item type defined by contract v2 (and the fixture's simulation, mission, rubric), validated as catalog.
export function packAllTypes() {
  const p = baseFixture(); p.pack.version = '1.0.0';
  const base = { rev: 1, status: 'validated', rights: structuredClone(p.items[0].rights), provenance: { createdBy: 'ai' }, difficulty: 2, competencyIds: ['cmp.test-competency'], conceptIds: ['con.test-concept'] };
  const opt = (id, text, correct) => ({ id, text, correct, feedback: 'Explicație ' + id + '.' });
  const add = (id, purpose, extra) => { p.items.push({ ...structuredClone(base), id, purpose, ...extra }); p.lessons[0].itemIds.push(id); };
  add('itm.test-multi', 'practice', { type: 'multi-choice', prompt: 'Alege toate variantele corecte.', options: [opt('a', 'A', true), opt('b', 'B', false), opt('c', 'C', true)] });
  add('itm.test-error', 'practice', { type: 'error-spotting', prompt: 'Care afirmații conțin o eroare de raționament?', options: [opt('a', 'Afirmația 1', true), opt('b', 'Afirmația 2', false), opt('c', 'Afirmația 3', true)] });
  add('itm.test-order', 'practice', { type: 'ordering', prompt: 'Ordonează pașii.', sequence: ['Pasul unu', 'Pasul doi', 'Pasul trei'], explanation: 'Ordinea contează.' });
  add('itm.test-match', 'retention', { type: 'matching', prompt: 'Potrivește termenii.', pairs: [{ left: 'Termen A', right: 'Definiție A' }, { left: 'Termen B', right: 'Definiție B' }, { left: 'Termen C', right: 'Definiție C' }], explanation: 'Perechi.' });
  add('itm.test-cloze', 'retention', { type: 'cloze', prompt: 'Capitala Țării Românești era {{1}}, iar a Moldovei {{2}}.', blanks: [['Târgoviște', 'Targoviste'], ['Iași']], explanation: 'Istorie fictivă de test.' });
  add('itm.test-open', 'transfer', { type: 'open-response', prompt: 'Descrie cum ai aplica ideea.', rubricId: 'rub.test-rubric', exemplars: structuredClone(p.items[1].exemplars) });
  return approveAll(p);
}

// F4: a pack for the pedagogical engine — the all-types lesson, two diagnostic items for the first module, and a second
// module that REQUIRES the first one (prerequisite), with its own competency and lesson. Synthetic content only.
export function packEngine() {
  const p = packAllTypes(); p.pack.version = '1.0.0';
  const base = p.items.find(i => i.id === 'itm.test-single');
  const single = (id, purpose, competencyIds, prompt) => ({ ...structuredClone(base), id, purpose, prompt, competencyIds, provenance: { createdBy: 'ai' },
    options: [{ id: 'a', text: 'Răspunsul corect', correct: true, feedback: 'Explicație corectă.' }, { id: 'b', text: 'Răspunsul greșit', correct: false, feedback: 'Explicație greșit.' }] });
  p.items.push(single('itm.diag-1', 'diagnostic', ['cmp.test-competency'], 'Întrebare de diagnostic unu?'), single('itm.diag-2', 'diagnostic', ['cmp.test-competency'], 'Întrebare de diagnostic doi?'));
  p.modules[0].diagnosticItemIds = ['itm.diag-1', 'itm.diag-2'];
  p.items.push(single('itm.tr-1', 'transfer', ['cmp.test-competency'], 'Aplică ideea într-o situație nouă?')); p.lessons[0].itemIds.push('itm.tr-1');   // auto-graded transfer evidence
  const comp = structuredClone(p.competencies[0]); comp.id = 'cmp.test-advanced'; comp.name = 'Competență avansată de test'; comp.provenance = { createdBy: 'ai' }; p.competencies.push(comp);
  p.items.push(single('itm.adv-1', 'practice', ['cmp.test-advanced'], 'Întrebare avansată unu?'), single('itm.adv-2', 'transfer', ['cmp.test-advanced'], 'Întrebare avansată de transfer?'));
  const les = structuredClone(p.lessons[0]); Object.assign(les, { id: 'les.test-advanced', title: 'Lecție avansată de test', moduleId: 'mod.test-advanced', itemIds: ['itm.adv-1', 'itm.adv-2'], cardIds: [], simulationIds: [], provenance: { createdBy: 'ai' } }); delete les.missionId;
  p.lessons.push(les);
  const mod = structuredClone(p.modules[0]); Object.assign(mod, { id: 'mod.test-advanced', title: 'Modul avansat de test', competencyIds: ['cmp.test-advanced'], prerequisiteIds: ['mod.test-module'], lessonIds: ['les.test-advanced'], diagnosticItemIds: [], provenance: { createdBy: 'ai' } });
  p.modules.push(mod);
  for (const t of p.tracks) if (t.moduleIds.includes('mod.test-module')) t.moduleIds.push('mod.test-advanced');
  return approveAll(p);
}
