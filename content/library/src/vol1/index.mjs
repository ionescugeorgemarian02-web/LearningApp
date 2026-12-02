// Volumul I — asamblare. `consulted` declară exact ce s-a citit din fiecare sursă (vezi DATA_CONTRACT §3, §9.2).
import { ABS, PUB } from '../dsl.mjs';
import { CLAIMS_A } from './claims-a.mjs';
import { CLAIMS_B } from './claims-b.mjs';
import { CLAIMS_C, W } from './claims-c.mjs';
import { CONCEPTS, COMPETENCIES, MODULES } from './core.mjs';
import { LESSONS, ITEMS, CARDS } from './lessons.mjs';
import { RUBRICS, SIMULATIONS, MISSIONS } from './extras.mjs';
import { GUIDE_CLAIMS, GUIDE_LESSONS, GUIDE_ITEMS, GUIDE_MODULE } from './guides.mjs';

const claims = [...CLAIMS_A, ...CLAIMS_B, ...CLAIMS_C, ...GUIDE_CLAIMS];
const consulted = {};
for (const c of claims) for (const [id, loc] of c.sup) { const l = loc ?? ABS; (consulted[id] ??= []).includes(l) || consulted[id].push(l); }
consulted['src.weinstein-2018-teaching-science-learning'] = [ABS, ...['Spaced practice', 'Interleaving', 'Retrieval practice', 'Elaboration', 'Concrete examples', 'Dual coding', 'Conclusion'].map(W)];
for (const l of GUIDE_LESSONS) consulted[l.guideFor] ??= [PUB];

export default {
  pack: { id: 'pack.vol1-invatare', version: '1.0.0', title: 'Volumul I — Știința învățării, memorie și metacogniție' },
  consulted,
  access: { 'src.weinstein-2018-teaching-science-learning': 'open' },
  notes: {
    'src.weinstein-2018-teaching-science-learning': { lim: 'Text integral citit (PMC5780548, CC BY 4.0). Recenzie narativă pentru practicieni; studiile primare citate nu au fost citite direct.' },
    'src.sweller-1988-cognitive-load': { method: 'Model computațional și experimente despre rezolvarea de probleme și formarea schemelor (după rezumat).' },
    'src.cepeda-2006-distributed-practice': { method: 'Meta-analiză: 839 de evaluări din 317 experimente (184 de articole), sarcini de reamintire verbală.' },
    'src.rowland-2014-testing-effect': { method: 'Meta-analiză a studiilor care compară testarea cu restudierea.' },
    'src.adesope-2017-practice-testing': { method: 'Meta-analiză: teste de exersare comparate cu restudierea și alte condiții fără testare.' },
    'src.yang-2021-classroom-testing': { method: 'Recenzie sistematică și meta-analiză: 222 de studii din clase, 48 478 de participanți.' },
    'src.brunmair-2019-interleaving': { method: 'Meta-analiză multinivel: 59 de studii, 238 de mărimi ale efectului, 158 de eșantioane.' },
    'src.wisniewski-2020-feedback': { method: 'Meta-analiză: 435 de studii, k = 994, N > 61 000, model cu efecte aleatorii.' },
    'src.roediger-2006-test-enhanced': { method: 'Două experimente cu studenți: texte în proză, teste de reamintire liberă la 5 minute, 2 zile, 1 săptămână.' },
    'src.sala-2017-far-transfer': { method: 'Trei meta-analize: instruire în șah, muzică și antrenarea memoriei de lucru la copii.' },
    'src.rhodes-2011-delayed-jol': { method: 'Două meta-analize: 4 554 de participanți (112 efecte) și 3 807 participanți (98 de efecte).' },
    'src.webb-2012-emotion-regulation': { method: 'Meta-analiză a 306 comparații experimentale, codificate după modelul procesual.' },
    'src.hagger-2016-ego-depletion': { method: 'Replicare preînregistrată în 23 de laboratoare, N = 2 141, protocol standardizat.' },
    'src.deridder-2012-self-control': { method: 'Meta-analiză a 102 studii (N = 32 648) cu trei scale de autocontrol; date corelaționale.' },
    'src.ruitenburg-2026-classroom-strategies': { method: 'Meta-analiză pe trei niveluri: 233 de efecte din 53 de studii (2006–2024), 7 303 participanți, învățământ primar și secundar.' },
    'src.mawson-2025-distributed-classroom': { method: 'Recenzie sistematică și meta-analiză: 22 de rapoarte, 31 de efecte, N > 3 000, studii din clase.' },
    'src.gereau-2026-direct-forward-testing': { method: 'Meta-analiză a efectelor testării cu reamintire liberă, separând studiile „directe” de cele „mixte”.' },
  },
  concepts: CONCEPTS, claims, competencies: COMPETENCIES,
  modules: [...MODULES, GUIDE_MODULE],
  tracks: [{ id: 'trk.vol1', title: 'Volumul I — Învățare, memorie și metacogniție', moduleIds: [...MODULES.map(m => m.id), GUIDE_MODULE.id] }],
  lessons: [...LESSONS, ...GUIDE_LESSONS], items: [...ITEMS, ...GUIDE_ITEMS], cards: CARDS,
  rubrics: RUBRICS, simulations: SIMULATIONS, missions: MISSIONS,
};
