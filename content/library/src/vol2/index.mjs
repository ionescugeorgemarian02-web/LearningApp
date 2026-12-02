import { ABS, PUB } from '../dsl.mjs';
import { CLAIMS } from './claims.mjs';
import { CONCEPTS, COMPETENCIES, MODULES, LESSONS, ITEMS, CARDS, RUBRICS, SIMULATIONS, MISSIONS } from './content.mjs';
import { GUIDE_LESSONS, GUIDE_ITEMS, GUIDE_MODULE } from './guides.mjs';
const consulted = {};
for (const c of CLAIMS) for (const [id, loc] of c.sup) { const l = loc ?? ABS; (consulted[id] ??= []).includes(l) || consulted[id].push(l); }
for (const l of GUIDE_LESSONS) consulted[l.guideFor] ??= [PUB];
export default {
  pack: { id: 'pack.vol2-gandire-critica', version: '1.0.0', title: 'Volumul II — Gândire critică, psihologie cognitivă și decizii' },
  consulted,
  notes: {
    'src.kahneman-1979-prospect-theory': { method: 'Critică teoretică a utilității așteptate și model alternativ, construit pe alegeri între perspective riscante (după rezumat).' },
    'src.tversky-1974-heuristics-biases': { method: 'Articol de sinteză al unui program de experimente despre judecăți sub incertitudine (după rezumat).' },
    'src.stanovich-2000-individual-differences': { method: 'Serie de experimente cu sarcini clasice din literatura euristicilor și biasurilor, analizând diferențele individuale.' },
    'src.mellers-2014-forecasting-tournament': { method: 'Turneu de prognoză geopolitică de doi ani; condiții experimentale de antrenament, lucru în echipă și grupare a celor mai buni.' },
    'src.morewedge-2015-debiasing': { method: 'Două experimente longitudinale: un joc pe calculator sau un videoclip, măsurători imediate și după cel puțin 2 luni.' },
    'src.abrami-2015-critical-thinking': { method: 'Meta-analiză: 341 de efecte din studii experimentale și cvasi-experimentale cu măsuri standardizate.' },
    'src.osc-2015-reproducibility': { method: 'Replicări ale 100 de studii experimentale și corelaționale din trei reviste, cu putere statistică mare.' },
    'src.moore-2008-overconfidence': { method: 'Teorie și dovezi experimentale privind trei forme de încredere excesivă.' },
  },
  concepts: CONCEPTS, claims: CLAIMS, competencies: COMPETENCIES,
  modules: [...MODULES, GUIDE_MODULE],
  tracks: [{ id: 'trk.vol2', title: 'Volumul II — Gândire critică și decizii', moduleIds: [...MODULES.map(m => m.id), GUIDE_MODULE.id] }],
  lessons: [...LESSONS, ...GUIDE_LESSONS], items: [...ITEMS, ...GUIDE_ITEMS], cards: CARDS,
  rubrics: RUBRICS, simulations: SIMULATIONS, missions: MISSIONS,
};
