import { ABS, PUB } from '../dsl.mjs';
import { CLAIMS } from './claims.mjs';
import { CONCEPTS, COMPETENCIES, MODULES, LESSONS, ITEMS, CARDS, RUBRICS, SIMULATIONS, MISSIONS, GUIDE_LESSONS, GUIDE_ITEMS, GUIDE_MODULE } from './content.mjs';
const consulted = {};
for (const c of CLAIMS) for (const [id, loc] of c.sup) { const l = loc ?? ABS; (consulted[id] ??= []).includes(l) || consulted[id].push(l); }
for (const l of GUIDE_LESSONS) consulted[l.guideFor] ??= [PUB];
export default {
  pack: { id: 'pack.vol5-leadership', version: '1.0.0', title: 'Volumul V — Leadership, management, organizații și strategie' },
  consulted,
  notes: {
    'src.edmondson-1999-psychological-safety': { method: 'Studiu de teren multimetodă pe 51 de echipe dintr-o firmă de producție.' },
    'src.frazier-2017-psych-safety-meta': { method: 'Meta-analiză: 136 de eșantioane independente, peste 22 000 de persoane, aproape 5 000 de grupuri.' },
    'src.judge-2004-transformational': { method: 'Meta-analiză: 626 de corelații din 87 de surse.' },
    'src.judge-2004-consideration-structure': { method: 'Meta-analiză: 163 de corelații pentru considerație și 159 pentru structurare.' },
    'src.mesmer-2009-information-sharing': { method: 'Meta-analiză: 72 de studii, 4 795 de grupuri, N = 17 279.' },
    'src.stasser-1985-hidden-profiles': { method: 'Experiment cu o simulare de alegere politică în grupuri, cu informație parțială distribuită.' },
    'src.sweeney-2000-bathtub-dynamics': { method: 'Inventar de sarcini scurte despre stocuri, fluxuri și întârzieri, aplicat studenților unei școli de business.' },
    'src.kluger-1996-feedback-interventions': { method: 'Meta-analiză: 607 efecte, 23 663 de observații.' },
  },
  concepts: CONCEPTS, claims: CLAIMS, competencies: COMPETENCIES,
  modules: [...MODULES, GUIDE_MODULE],
  tracks: [{ id: 'trk.vol5', title: 'Volumul V — Leadership, organizații și strategie', moduleIds: [...MODULES.map(m => m.id), GUIDE_MODULE.id] }],
  lessons: [...LESSONS, ...GUIDE_LESSONS], items: [...ITEMS, ...GUIDE_ITEMS], cards: CARDS,
  rubrics: RUBRICS, simulations: SIMULATIONS, missions: MISSIONS,
};
