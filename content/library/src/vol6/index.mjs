import { ABS, PUB } from '../dsl.mjs';
import { CLAIMS } from './claims.mjs';
import { CONCEPTS, COMPETENCIES, MODULES, LESSONS, ITEMS, CARDS, RUBRICS, SIMULATIONS, MISSIONS, GUIDE_LESSONS, GUIDE_ITEMS, GUIDE_MODULE } from './content.mjs';
const consulted = {};
for (const c of CLAIMS) for (const [id, loc] of c.sup) { const l = loc ?? ABS; (consulted[id] ??= []).includes(l) || consulted[id].push(l); }
for (const l of GUIDE_LESSONS) consulted[l.guideFor] ??= [PUB];
export default {
  pack: { id: 'pack.vol6-operational', version: '1.0.0', title: 'Volumul VI — Excelență operațională, calitate, fiabilitate și rezolvarea problemelor' },
  consulted,
  access: {
    'src.peerally-2017-rca': 'open',
    'src.nist-handbook-pmc': 'open', 'src.nist-handbook-apr': 'open', 'src.hse-hsg245': 'open', 'src.hse-hsg48': 'open', 'src.osha-3885': 'open', 'src.nowlan-1978-rcm': 'open',
  },
  notes: {
    'src.peerally-2017-rca': { method: 'Analiză critică (sinteză narativă) a analizei cauzei rădăcină în sănătate; citită integral prin PubMed Central (PMC5530340, licență CC BY-NC).' },
    'src.shah-2003-lean': { method: 'Studiu pe datele recensământului fabricilor IndustryWeek; 22 de practici lean grupate în patru pachete.' },
    'src.christian-2009-safety': { method: 'Meta-analiză a antecedentelor personale și situaționale ale comportamentelor de siguranță și ale accidentelor.' },
    'src.clarke-2006-safety-climate': { method: 'Meta-analiză a validității legăturilor dintre climatul de siguranță, performanța de siguranță și accidente.' },
    'src.phimister-2003-near-miss': { method: 'Peste 100 de interviuri în 20 de unități chimice și farmaceutice.' },
    'src.nair-2006-qm-meta': { method: 'Meta-analiză de corelații (abordarea Hunter și Schmidt) a studiilor empirice despre practicile de management al calității.' },
    'src.wang-1996-data-quality': { method: 'Sondaj în două etape și studiu de sortare în două faze cu utilizatori de date.' },
    'src.mabin-2003-toc': { method: 'Analiză a peste 80 de aplicații TOC raportate ca reușite în literatură.', lim: 'Doar aplicații publicate ca reușite (selecția publicării).' },
    'src.nist-handbook-pmc': { lim: 'Document public; consultat prin descriere și cuprins, nu citit integral.' },
    'src.nist-handbook-apr': { lim: 'Document public; consultat prin cuprins, nu citit integral.' },
    'src.hse-hsg245': { lim: 'Document public gratuit; consultat prin descrierea publică. Un document RoSPA din 2013 menționa intenția HSE de a-l înlocui; statutul actual nu a fost confirmat.' },
    'src.hse-hsg48': { lim: 'Document public gratuit; consultat prin descrierea publică.' },
    'src.osha-3885': { lim: 'Recomandări, nu obligații legale; consultate prin descrierea publică.' },
    'src.nowlan-1978-rcm': { lim: 'Raport public DTIC; consultat prin fișa și descrierea publică.' },
  },
  concepts: CONCEPTS, claims: CLAIMS, competencies: COMPETENCIES,
  modules: [...MODULES, GUIDE_MODULE],
  tracks: [{ id: 'trk.vol6', title: 'Volumul VI — Excelență operațională, calitate și fiabilitate', moduleIds: [...MODULES.map(m => m.id), GUIDE_MODULE.id] }],
  lessons: [...LESSONS, ...GUIDE_LESSONS], items: [...ITEMS, ...GUIDE_ITEMS], cards: CARDS,
  rubrics: RUBRICS, simulations: SIMULATIONS, missions: MISSIONS,
};
