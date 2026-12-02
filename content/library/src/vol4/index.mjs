import { ABS, PUB } from '../dsl.mjs';
import { CLAIMS } from './claims.mjs';
import { CONCEPTS, COMPETENCIES, MODULES, LESSONS, ITEMS, CARDS, RUBRICS, SIMULATIONS, MISSIONS, GUIDE_LESSONS, GUIDE_ITEMS, GUIDE_MODULE } from './content.mjs';
const consulted = {};
for (const c of CLAIMS) for (const [id, loc] of c.sup) { const l = loc ?? ABS; (consulted[id] ??= []).includes(l) || consulted[id].push(l); }
for (const l of GUIDE_LESSONS) consulted[l.guideFor] ??= [PUB];
export default {
  pack: { id: 'pack.vol4-negociere', version: '1.0.0', title: 'Volumul IV — Negociere, influență și gestionarea conflictelor' },
  consulted,
  access: { 'src.ranehill-2015-power-posing': 'abstract-only' },
  notes: {
    'src.galinsky-2001-first-offers': { method: 'Trei experimente de negociere distributivă, față în față și prin e-mail.' },
    'src.ames-2015-range-offers': { method: 'Cinci studii: scenarii scrise și negocieri reale în perechi.' },
    'src.dedreu-2000-social-motives': { method: 'Meta-analiză a 28 de studii despre motivația socială și rezistența la cedare.' },
    'src.dedreu-2003-task-relationship-conflict': { method: 'Meta-analiză a corelațiilor dintre conflict, performanța și satisfacția echipei.' },
    'src.vankleef-2004-anger-negotiation': { method: 'Trei experimente cu negocieri mediate de calculator.' },
    'src.mazei-2015-gender-negotiation': { method: 'Meta-analiză multinivel: 123 de efecte, N = 10 888 (studenți și oameni de afaceri).' },
    'src.langer-1978-placebic-information': { method: 'Trei experimente de teren cu cereri orale și scrise.' },
    'src.bond-2006-deception-judgments': { method: 'Meta-analize: 206 documente, 24 483 de evaluatori.' },
    'src.kim-2004-trust-repair': { method: 'Două studii experimentale despre scuze și negare după încălcări de competență sau integritate.' },
    'src.ranehill-2015-power-posing': { method: 'Studiu de replicare pe un eșantion mare de bărbați și femei (după titlu).', lim: 'Pentru acest articol scurt nu există rezumat în OpenAlex sau PubMed; consultat doar titlul publicat.' },
  },
  concepts: CONCEPTS, claims: CLAIMS, competencies: COMPETENCIES,
  modules: [...MODULES, GUIDE_MODULE],
  tracks: [{ id: 'trk.vol4', title: 'Volumul IV — Negociere, influență și conflict', moduleIds: [...MODULES.map(m => m.id), GUIDE_MODULE.id] }],
  lessons: [...LESSONS, ...GUIDE_LESSONS], items: [...ITEMS, ...GUIDE_ITEMS], cards: CARDS,
  rubrics: RUBRICS, simulations: SIMULATIONS, missions: MISSIONS,
};
