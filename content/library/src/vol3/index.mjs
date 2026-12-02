import { ABS, PUB } from '../dsl.mjs';
import { CLAIMS } from './claims.mjs';
import { CONCEPTS, COMPETENCIES, MODULES, LESSONS, ITEMS, CARDS, RUBRICS } from './content.mjs';
import { AR_CONCEPTS, AR_COMPETENCIES, AR_MODULES, AR_LESSONS, AR_ITEMS, AR_TERMS, AR_RUBRICS, AR_SIMULATIONS, AR_MISSIONS } from './articulation.mjs';
import { GUIDE_LESSONS, GUIDE_ITEMS, GUIDE_MODULE } from './guides.mjs';
const consulted = {};
for (const c of CLAIMS) for (const [id, loc] of c.sup) { const l = loc ?? ABS; (consulted[id] ??= []).includes(l) || consulted[id].push(l); }
for (const l of GUIDE_LESSONS) consulted[l.guideFor] ??= [PUB];
export default {
  pack: { id: 'pack.vol3-comunicare', version: '1.0.0', title: 'Volumul III — Comunicare, elocvență, scriere și argumentare (cu traseul Articulation Training)' },
  consulted,
  notes: {
    'src.oppenheimer-2006-long-words': { method: 'Cinci experimente cu manipularea complexității vocabularului și a fontului; măsura: inteligența percepută a autorului.' },
    'src.okeefe-1999-two-sided-messages': { method: 'Meta-analiză cu efecte aleatorii a mesajelor unilaterale vs. bilaterale (cu și fără combatere).' },
    'src.braddock-2016-narratives': { method: 'Meta-analize ale efectului narațiunilor asupra convingerilor (k = 37), atitudinilor (k = 40), intențiilor (k = 28) și comportamentelor (k = 5).' },
    'src.graham-2007-writing-instruction': { method: 'Meta-analiză: 123 de documente, 154 de efecte asupra calității scrisului, clasele 4–12, studii experimentale și cvasi-experimentale.' },
    'src.scherer-2024-writing-feedback': { method: 'Meta-analiză a 200 de comparații din studii experimentale și cvasi-experimentale, învățământ secundar și universitar.' },
    'src.camerer-1989-curse-of-knowledge': { method: 'Experimente individuale și de piață cu informație asimetrică.' },
    'src.kruger-2005-email-egocentrism': { method: 'Cinci experimente despre transmiterea tonului prin e-mail.' },
  },
  concepts: [...CONCEPTS, ...AR_CONCEPTS], claims: CLAIMS, competencies: [...COMPETENCIES, ...AR_COMPETENCIES],
  modules: [...MODULES, GUIDE_MODULE, ...AR_MODULES],
  tracks: [
    { id: 'trk.vol3', title: 'Volumul III — Comunicare, scriere și argumentare', moduleIds: [...MODULES.map(m => m.id), GUIDE_MODULE.id] },
    { id: 'trk.articulation', title: 'Articulation Training — exprimarea ideilor (exclusiv în scris)', moduleIds: AR_MODULES.map(m => m.id) },
  ],
  lessons: [...LESSONS, ...GUIDE_LESSONS, ...AR_LESSONS], items: [...ITEMS, ...GUIDE_ITEMS, ...AR_ITEMS], cards: CARDS, terms: AR_TERMS,
  rubrics: [...RUBRICS, ...AR_RUBRICS], simulations: AR_SIMULATIONS, missions: AR_MISSIONS,
};
