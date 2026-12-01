import {isId, isText} from './core.js';

export const skillLabels = {
  leadership: 'Leadership', negociere: 'Negociere', comunicare: 'Comunicare',
  empatie: 'Empatie', conflict: 'Gestionarea conflictelor',
};

export function validateSimulation(simulation) {
  if (!simulation || !isId(simulation.id) || !isText(simulation.title, 200) || !Array.isArray(simulation.nodes)) {
    throw Error('Format de simulare invalid.');
  }
  const nodes = new Map();
  for (const node of simulation.nodes) {
    if (!node || !isId(node.id) || nodes.has(node.id) || !isText(node.text) || !Array.isArray(node.choices)) {
      throw Error('Nod de simulare invalid.');
    }
    nodes.set(node.id, node);
  }
  const depth = new Map();
  const active = new Set();
  const endings = new Set();
  function visit(id) {
    if (depth.has(id)) return depth.get(id);
    const node = nodes.get(id);
    if (!node || active.has(id)) throw Error('Legătură de simulare invalidă.');
    active.add(id);
    if (!node.choices.length) endings.add(id);
    const length = node.choices.length ? 1 + Math.min(...node.choices.map(choice => {
      if (!choice || !isText(choice.label, 500) || !isText(choice.feedback, 1000) ||
          !choice.effect || !Object.entries(choice.effect).every(([skill, value]) =>
            Object.hasOwn(skillLabels, skill) && Number.isInteger(value) && Math.abs(value) <= 5)) {
        throw Error('Decizie de simulare invalidă.');
      }
      return visit(choice.nextId);
    })) : 0;
    active.delete(id);
    depth.set(id, length);
    return length;
  }
  if (visit(simulation.startId) < 3 || endings.size < 2 || depth.size !== nodes.size) {
    throw Error('Simularea trebuie să ofere trei decizii și mai multe finale.');
  }
  return {...simulation, nodes};
}

export function simulationScores(decisions) {
  const scores = {};
  for (const {effect} of decisions) {
    for (const [skill, value] of Object.entries(effect)) scores[skill] = (scores[skill] ?? 0) + value;
  }
  return scores;
}
