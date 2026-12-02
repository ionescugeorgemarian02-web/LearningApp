// Synthetic, minimal entities for the F4 engine tests (scheduler, mastery, session, diagnostic). No real content.
import { blankState } from '../../core.js';

export const T0 = Date.parse('2026-03-02T09:00:00.000Z');
export const DAY = 86400000;
export const day = (n, h = 0) => T0 + n * DAY + h * 3600000;
export const iso = ms => new Date(ms).toISOString();

export const item = (id, o = {}) => ({ id, rev: 1, status: 'approved', type: 'single-choice', purpose: 'practice', difficulty: 2, prompt: 'Întrebare ' + id, competencyIds: ['cmp.a'], packId: 'pack.t',
  options: [{ id: 'a', text: 'A', correct: true, feedback: 'f' }, { id: 'b', text: 'B', correct: false, feedback: 'f' }], ...o });
export const openItem = (id, o = {}) => item(id, { type: 'rewrite', rubricId: 'rub.a', options: undefined, exemplars: [], ...o });
export const lesson = (id, moduleId, itemIds, o = {}) => ({ id, rev: 1, moduleId, title: 'Lecția ' + id, minutes: 8, itemIds, simulationIds: [], missionId: null, packId: 'pack.t', ...o });
export const module = (id, o = {}) => ({ id, rev: 1, title: 'Modulul ' + id, competencyIds: ['cmp.a'], prerequisiteIds: [], lessonIds: [], diagnosticItemIds: [], masteryThreshold: 0.8, packId: 'pack.t', ...o });
export const competency = (id, o = {}) => ({ id, rev: 1, name: 'Competența ' + id, domain: 'leadership', prerequisiteIds: [], ...o });

export function makeIndex({ items = [], lessons = [], modules = [], competencies = [], simulations = [], missions = [], cards = [] } = {}) {
  const m = rows => new Map(rows.map(r => [r.id, r]));
  return { items: m(items), lessons: m(lessons), modules: m(modules), competencies: m(competencies), rubrics: new Map(), simulations: m(simulations), missions: m(missions), cards: m(cards) };
}

let n = 0;
export const att = (itemId, at, result = 'correct', o = {}) => ({ id: 'att-' + (++n), itemId, itemRev: 1, lessonId: null, lessonRev: null, packId: null, type: 'single-choice', at: iso(at), result,
  score: result === 'correct' ? 1 : result === 'incorrect' ? 0 : 0.5, response: {}, ...o });
export const selfAtt = (itemId, at, score, o = {}) => att(itemId, at, 'self-assessed', { type: 'rewrite', score, ...o });
export const stateWith = (o = {}) => ({ ...blankState(), ...o });
