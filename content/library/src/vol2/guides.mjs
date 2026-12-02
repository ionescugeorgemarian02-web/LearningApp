// Volumul II — ghiduri de carte (ediții verificate în cataloage; cărțile NU au fost citite integral).
import { lesson, mod, T, EX, WARN, sc } from '../dsl.mjs';
const warn = WARN('Ce este acest ghid', 'Ediția a fost verificată în cataloage, dar cartea nu a fost citită integral. Ideile sunt prezentate prin cercetarea verificată a autorilor și a domeniului, nu ca rezumat al cărții.');
const link = t => T('Legături în bibliotecă', t, 'Trimitere internă, fără afirmații factuale.');
const G = (slug, title, src, segments, items) => lesson('les.v2-guide-' + slug, 'mod.v2-ghiduri', 'Ghid: ' + title, 8, ['Știi ce tratează cartea.', 'Legi ideile de dovezile verificate.', 'Aplici o idee la lucru.'], [warn, ...segments], { guideFor: src, items, kind: 'guide' });
const C = { comps: ['cmp.v2-spot-biases'] }, yes = (t, f) => [t, true, f], no = (t, f) => [t, false, f];

export const GUIDE_LESSONS = [
  G('thinking-fast-slow', 'Thinking, Fast and Slow', 'src.book-thinking-fast-slow', [
    T('Identitatea cărții', 'Carte de popularizare construită în jurul a două moduri de gândire: rapid și intuitiv, respectiv lent și deliberat; autorul le prezintă ca ficțiuni utile.', ['clm.v2-book-tfs']),
    T('Cercetarea din spate', 'Cartea se sprijină pe programul de cercetare al lui Kahneman și Tversky: euristicile și erorile lor sistematice și teoria perspectivei.', ['clm.v2-three-heuristics', 'clm.v2-prospect-theory']),
    T('Critici și limite', 'Unele rezultate din psihologia socială populară au replicat slab; un proiect mare a găsit efecte replicate la jumătate din cele originale. Citește capitolele despre efecte spectaculoase cu prudență.', ['clm.v2-replication']),
    EX('Aplicare', 'Înaintea unei decizii de buget, scrie de unde vine prima cifră (ancora) și estimează independent înainte să te uiți la ea.'),
    link('Vezi capitolele 1–3 ale acestui volum și ghidul „Noise”.'),
  ], ['itm.v2-g-tfs-1', 'itm.v2-g-tfs-2']),
  G('noise', 'Noise', 'src.book-noise', [
    T('Identitatea cărții', 'Cartea tratează „zgomotul”: variabilitatea judecăților care ar trebui să fie identice.', ['clm.v2-book-noise']),
    T('Legătura cu dovezile', 'O măsură care reduce erorile aleatorii este combinarea mai multor estimări independente; medierea a fost una dintre heuristicile antrenate cu succes în turneul de prognoză.', ['clm.v2-forecasting-3t']),
    EX('Aplicare', 'Când doi evaluatori notează aceeași piesă sau același candidat, compară notele: o diferență mare arată zgomot, chiar dacă media pare corectă.'),
  ], ['itm.v2-g-noise-1', 'itm.v2-g-noise-2']),
  G('superforecasting', 'Superforecasting', 'src.book-superforecasting', [
    T('Identitatea cărții', 'Cartea prezintă rezultatele Good Judgment Project, un turneu de prognoză finanțat de guvernul american.', ['clm.v2-book-superforecasting']),
    T('Cercetarea autorilor', 'Articolul științific al echipei arată că antrenamentul în probabilități, lucrul în echipă și selecția celor mai buni au îmbunătățit calibrarea și rezoluția prognozelor.', ['clm.v2-forecasting-3t']),
    EX('Aplicare', 'Ține un jurnal de prognoze la lucru, în procente, și verifică-le lunar.'),
  ], ['itm.v2-g-sf-1', 'itm.v2-g-sf-2']),
  G('scout-mindset', 'The Scout Mindset', 'src.book-scout-mindset', [
    T('Identitatea cărții', 'Cartea contrastează mentalitatea de „soldat”, care își apără convingerile, cu cea de „cercetaș”, care vrea să vadă exact.', ['clm.v2-book-scout']),
    T('Legătura cu cercetarea', 'Mentalitatea de soldat seamănă cu ce descrie teoria argumentativă: raționăm adesea ca avocați ai propriei poziții, de unde biasul de confirmare.', ['clm.v2-argumentative-theory', 'clm.v2-confirmation-bias']),
    EX('Aplicare', 'Înainte de o ședință importantă, scrie ce argument te-ar face să-ți schimbi părerea.'),
  ], ['itm.v2-g-sc-1', 'itm.v2-g-sc-2']),
  G('thinking-deciding', 'Thinking and Deciding', 'src.book-thinking-deciding', [
    T('Identitatea cărții', 'Manual universitar despre gândire și decizie, ajuns la ediția a patra.', ['clm.v2-book-baron']),
    T('O temă din domeniu', 'Diferența dintre cum ar trebui să decidem după modelele formale și cum decidem de fapt are mai multe explicații: limite de calcul, norme greșite aplicate de cercetători sau o înțelegere diferită a sarcinii.', ['clm.v2-rationality-debate']),
    EX('Aplicare', 'Când o decizie a unui coleg pare „irațională”, întreabă întâi cum a înțeles el problema.'),
  ], ['itm.v2-g-td-1', 'itm.v2-g-td-2']),
  G('intelligence-trap', 'The Intelligence Trap', 'src.book-intelligence-trap', [
    T('Identitatea cărții', 'Cartea susține că un IQ ridicat nu este suficient pentru decizii bune și trece în revistă cercetarea despre „înțelepciunea bazată pe dovezi”.', ['clm.v2-book-intelligence-trap']),
    T('Legătura cu cercetarea', 'Raționamentul folosit pentru a ne apăra poziția poate distorsiona evaluările, iar oamenii pricepuți la argumentare nu caută neapărat adevărul.', ['clm.v2-argumentative-theory']),
    EX('Aplicare', 'Cu cât ești mai expert într-un subiect, cu atât e mai util să ceri cuiva să-ți atace concluzia.'),
  ], ['itm.v2-g-it-1', 'itm.v2-g-it-2']),
  G('psychology-intelligence-analysis', 'Psychology of Intelligence Analysis', 'src.book-psychology-intelligence-analysis', [
    T('Identitatea cărții', 'Lucrare publicată de Centrul pentru Studiul Informațiilor al CIA, disponibilă gratuit și folosită în cursuri de analiză. Textul integral este liber, dar nu a putut fi descărcat în această sesiune.', ['clm.v2-book-heuer']),
    T('Teme înrudite verificate', 'Biasurile relevante pentru analiza informațiilor (de exemplu, biasul de confirmare și ancorarea) au fost reduse în experimente prin antrenament cu feedback.', ['clm.v2-debiasing-training']),
    EX('Aplicare', 'Înaintea unui raport de investigație a unui incident, listează toate ipotezele plauzibile și ce dovadă ar elimina fiecare.'),
  ], ['itm.v2-g-heu-1', 'itm.v2-g-heu-2']),
];

export const GUIDE_ITEMS = [
  sc('itm.v2-g-tfs-1', 'În jurul cărei distincții este construită Thinking, Fast and Slow?', [yes('Gândire rapidă și intuitivă vs. lentă și deliberată.', 'Corect.'), no('Emoție vs. memorie.', 'Nu.'), no('Optimism vs. pesimism.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v2-g-tfs-2', 'Cum aplici ideea cărții la un buget?', [yes('Estimezi independent înainte să vezi cifra de anul trecut.', 'Corect: reduci ancorarea.'), no('Pornești mereu de la cifra de anul trecut.', 'Ancorare.'), no('Ceri părerea celui mai vechi angajat.', 'Nu reduce ancorarea.')], { ...C, purpose: 'transfer' }),
  sc('itm.v2-g-noise-1', 'Ce înseamnă „zgomot” în judecăți?', [yes('Variabilitatea judecăților care ar trebui să fie identice.', 'Corect.'), no('Eroarea medie într-o direcție.', 'Aceasta ar fi o eroare sistematică (bias).'), no('Zgomotul din fabrică.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v2-g-noise-2', 'Doi ingineri dau note foarte diferite aceluiași furnizor. Ce faci?', [yes('Ceri evaluări independente cu criterii comune și le mediezi.', 'Corect.'), no('Alegi nota celui mai experimentat.', 'Nu reduce zgomotul.'), no('Ignori diferența.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v2-g-sf-1', 'Ce a îmbunătățit prognozele în Good Judgment Project?', [yes('Antrenamentul, lucrul în echipă și selecția celor mai buni.', 'Corect.'), no('Doar inteligența participanților.', 'Nu.'), no('Norocul.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v2-g-sf-2', 'Cum îți îmbunătățești prognozele de termen la proiecte?', [yes('Notezi prognoze în procente și le verifici regulat.', 'Corect.'), no('Spui doar „da” sau „nu”.', 'Nu permite calibrarea.'), no('Nu mai faci prognoze.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v2-g-sc-1', 'Ce opune The Scout Mindset?', [yes('Mentalitatea de soldat și mentalitatea de cercetaș.', 'Corect.'), no('Lideri și executanți.', 'Nu.'), no('Experți și începători.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v2-g-sc-2', 'Ce faci în mentalitatea de cercetaș, înaintea unei ședințe tensionate?', [yes('Scrii ce argument te-ar face să-ți schimbi părerea.', 'Corect.'), no('Pregătești doar argumente pentru poziția ta.', 'Mentalitate de soldat.'), no('Eviți ședința.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v2-g-td-1', 'Ce explică o parte din răspunsurile „neraționale” la sarcinile de raționament?', [yes('Limitele de calcul și, uneori, o normă greșită sau o altă înțelegere a sarcinii.', 'Corect.'), no('Doar lenea.', 'Nu.'), no('Doar emoțiile.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v2-g-td-2', 'Un coleg ia o decizie care ți se pare irațională. Primul pas?', [yes('Afli cum a înțeles el problema și ce informații avea.', 'Corect.'), no('Îl corectezi public.', 'Nu.'), no('Presupui că nu știe să gândească.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v2-g-it-1', 'Ce susține The Intelligence Trap?', [yes('Că un IQ ridicat nu este suficient pentru decizii bune.', 'Corect.'), no('Că oamenii inteligenți nu greșesc.', 'Nu.'), no('Că inteligența nu contează deloc.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v2-g-it-2', 'Ești cel mai bun expert tehnic din echipă. Cum folosești ideea cărții?', [yes('Ceri cuiva să-ți atace concluzia înainte de decizie.', 'Corect.'), no('Decizi singur, pentru că știi cel mai mult.', 'Riscul capcanei inteligenței.'), no('Eviți să-ți explici raționamentul.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v2-g-heu-1', 'Cine a publicat Psychology of Intelligence Analysis?', [yes('Centrul pentru Studiul Informațiilor al CIA.', 'Corect.'), no('O editură comercială, în 2019.', 'Nu.'), no('O universitate europeană.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v2-g-heu-2', 'Investighezi cauza unui incident. Ce aplici din ghid?', [yes('Listezi mai multe ipoteze și ce dovadă ar elimina fiecare.', 'Corect.'), no('Pornești de la prima ipoteză și cauți dovezi pentru ea.', 'Bias de confirmare.'), no('Aștepți să vină explicația de la sine.', 'Nu.')], { ...C, purpose: 'transfer' }),
];

export const GUIDE_MODULE = mod('mod.v2-ghiduri', 'Ghiduri de carte · Volumul II', 'Șapte cărți despre judecată și decizie: ediții verificate, idei legate de cercetare, exerciții.', { comps: ['cmp.v2-spot-biases'], lessons: GUIDE_LESSONS.map(l => l.id), threshold: 0.7, chapter: 6 });
