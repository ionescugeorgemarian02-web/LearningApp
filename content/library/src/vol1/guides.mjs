// Volumul I — ghiduri de carte. Fiecare carte a fost verificată în cataloage (ediție, ISBN), dar NU a fost citită integral:
// accesul la pagini de editură a fost blocat în sesiune, iar descrierile provin din rezultatele căutării web (cataloage,
// pagini de editură, recenzii). Ghidul explică ideile prin cercetarea verificată a autorilor sau a domeniului.
import { claim, lesson, mod, T, EX, WARN, SUM, sc, PUB } from '../dsl.mjs';

const lim = 'Doar descrierea din catalog/editură, consultată prin rezultatele căutării web pe 2026-12-02; cartea nu a fost citită.';
const B = (id, text, src, why) => claim(id, text, { ev: 'expert-practice', inf: 'descriptive', conf: 'low', sup: [[src, PUB]], lim, verdict: 'susținut-cu-limite', why });

export const GUIDE_CLAIMS = [
  B('clm.v1-book-make-it-stick', 'Make It Stick (Brown, Roediger și McDaniel, Harvard University Press, 2014) tratează, după cataloagele consultate, recuperarea activă, intercalarea și iluzia cunoașterii; cuprinsul include capitole precum „Learning Is Misunderstood”, „To Learn, Retrieve” și „Mix Up Your Practice”. Roediger și McDaniel sunt psihologi cognitiviști, iar Brown este scriitor de non-ficțiune.', 'src.book-make-it-stick', 'Rezultatele căutării (catalog WorldCat/ECU, știrea Washington University) dau temele, titlurile de capitole și rolurile autorilor.'),
  B('clm.v1-book-uhwl', 'Understanding How We Learn: A Visual Guide (Weinstein, Sumeracki și Caviglioli, Routledge, 2018) este descrisă în cataloage ca un ghid accesibil, puternic ilustrat, despre integrarea strategiilor de învățare bazate pe cercetare în practica de la clasă.', 'src.book-understanding-how-we-learn', 'Descrierea din cataloage și numărul mare de ilustrații apar în rezultatele căutării (Routledge, TAMU).'),
  B('clm.v1-book-powerful-teaching', 'Powerful Teaching (Agarwal și Bain, Jossey-Bass, 2019) este scrisă de o cercetătoare în științe cognitive și de o profesoară cu experiență la clasă; descrierea editorială spune că explică cercetarea din științele cognitive și ilustrează aplicarea ei la clasă, cu accent pe recuperare, spațiere, intercalare și metacogniție bazată pe feedback.', 'src.book-powerful-teaching', 'Descrierea editorială și lista strategiilor apar în rezultatele căutării (bookshop.org, WGU, Schweitzer).'),
  B('clm.v1-book-how-learning-works', 'How Learning Works (Ambrose și colab., Jossey-Bass, 2010) organizează materialul în șapte principii: cunoștințele anterioare, organizarea cunoștințelor, motivația, dezvoltarea măiestriei, practica și feedbackul, climatul cursului și învățarea autodirijată; autorii definesc învățarea ca proces care produce schimbare ca rezultat al experienței.', 'src.book-how-learning-works', 'Rezultatele căutării (recenzii universitare NYUAD, SERC, materiale de curs) enumeră cele șapte principii și definiția învățării.'),
  B('clm.v1-book-metacognition', 'Metacognition (Dunlosky și Metcalfe, SAGE) este prezentată de editură drept primul manual dedicat capacității oamenilor de a-și evalua și controla procesele cognitive, cu casete de „aplicare” care leagă teoria de învățare.', 'src.book-metacognition', 'Pagina SAGE, citată în rezultatele căutării, dă această descriere.'),
  B('clm.v1-book-handbook-srl', 'Handbook of Self-Regulation of Learning and Performance (Zimmerman și Schunk, eds., Routledge, 2011) este un volum colectiv din seria Educational Psychology Handbook; ediția a doua (2017/2018) are alți editori, Schunk și Greene.', 'src.book-handbook-srl', 'Datele de catalog (TAMU, CiNii, Routledge) din rezultatele căutării.'),
  B('clm.v1-book-cambridge-handbook', 'The Cambridge Handbook of Cognition and Education (Dunlosky și Rawson, eds., Cambridge University Press, 2019) reunește, după descrierea editurii, cercetarea din psihologia cognitivă și educațională despre îmbunătățirea învățării și a instruirii, în domenii precum științele, matematica, citirea și scrierea.', 'src.book-cambridge-cognition-education', 'Descrierea Cambridge Core și înregistrarea Library of Congress din rezultatele căutării.'),
];

const warn = WARN('Ce este acest ghid', 'Ediția cărții a fost verificată în cataloage, dar cartea nu a fost citită integral. Ideile sunt prezentate prin cercetarea verificată a autorilor și a domeniului, nu ca rezumat al cărții. Pentru studiu complet, cartea trebuie procurată (vezi lista de achiziție din Bibliotecă).');
const G = (slug, title, src, segments, items) => lesson('les.v1-guide-' + slug, 'mod.v1-ghiduri', 'Ghid: ' + title, 8, ['Știi ce tratează cartea și cine a scris-o.', 'Legi ideile ei de dovezile verificate din volum.', 'Aplici o idee într-o situație de lucru.'], [warn, ...segments], { guideFor: src, items, kind: 'guide' });
const C = { comps: ['cmp.v1-choose-strategies'] };
const yes = (t, f) => [t, true, f], no = (t, f) => [t, false, f];

export const GUIDE_LESSONS = [
  G('make-it-stick', 'Make It Stick', 'src.book-make-it-stick', [
    T('Identitatea cărții', 'Carte de popularizare scrisă de doi cercetători în psihologia memoriei și un scriitor. Temele principale, după cataloage: recuperarea activă, intercalarea și „iluzia cunoașterii”.', ['clm.v1-book-make-it-stick']),
    T('Ideea centrală, prin cercetarea autorilor', 'Roediger, unul dintre autori, a publicat împreună cu Karpicke experimentul în care testarea a depășit clar recitirea la testele după două zile și o săptămână, deși recitirea a crescut încrederea. Aceasta este „iluzia cunoașterii”: ce pare stăpânit nu este neapărat reținut.', ['clm.v1-roediger-delayed', 'clm.v1-performance-not-learning']),
    T('Relația cu cercetarea și limite', 'Meta-analizele confirmă avantajul testării de exersare, iar meta-analiza din 2026 arată, în medie, efecte pozitive în clase reale, dependente de condiții. Intercalarea ajută la categorii înrudite, nu peste tot.', ['clm.v1-adesope-tests', 'clm.v1-ruitenburg-conditions', 'clm.v1-brunmair-limits']),
    EX('Aplicare profesională', 'Înlocuiește recitirea manualului de calitate cu cinci întrebări din memorie la începutul fiecărei ședințe de echipă, apoi verifică răspunsurile împreună.'),
    T('Legături în bibliotecă', 'Vezi capitolele 2 și 4 ale acestui volum și ghidul „Understanding How We Learn”.', 'Trimitere internă, fără afirmații factuale.'),
  ], ['itm.v1-g-mis-1', 'itm.v1-g-mis-2']),
  G('understanding-how-we-learn', 'Understanding How We Learn', 'src.book-understanding-how-we-learn', [
    T('Identitatea cărții', 'Ghid vizual pentru profesori, scris de două cercetătoare și un designer de informație.', ['clm.v1-book-uhwl']),
    T('Ideile principale, prin cercetarea autoarelor', 'Weinstein și Sumeracki au publicat o recenzie (2018) despre șase strategii cu sprijin solid: spațierea, intercalarea, recuperarea, elaborarea, exemplele concrete și codarea duală.', ['clm.v1-weinstein-six']),
    T('Critici și limite', 'Chiar autoarele notează în recenzie că nu se știe dacă beneficiile strategiilor se adună sau uneori se contrazic, iar codarea duală nu trebuie confundată cu stilurile de învățare.', ['clm.v1-w-combinations', 'clm.v1-w-learning-styles']),
    EX('Aplicare profesională', 'Pentru o procedură nouă, pregătește o fișă cu o schemă simplă a pașilor, textul pașilor și două exemple diferite de aplicare.'),
  ], ['itm.v1-g-uhwl-1', 'itm.v1-g-uhwl-2']),
  G('powerful-teaching', 'Powerful Teaching', 'src.book-powerful-teaching', [
    T('Identitatea cărții', 'Cartea leagă cercetarea cognitivă de experiența de la clasă și pune accent pe recuperare, spațiere, intercalare și metacogniție bazată pe feedback.', ['clm.v1-book-powerful-teaching']),
    T('Ce spune cercetarea despre aceste instrumente', 'Testarea scurtă crește rezultatele în clase reale, mai ales cu feedback corectiv; spațierea are un efect moderat în studiile din clase.', ['clm.v1-yang-classroom', 'clm.v1-mawson-classroom-spacing']),
    EX('Aplicare profesională', 'Ca formator intern, încheie fiecare sesiune cu trei întrebări fără notițe și începe sesiunea următoare cu aceleași întrebări, înainte de material nou.'),
  ], ['itm.v1-g-pt-1', 'itm.v1-g-pt-2']),
  G('how-learning-works', 'How Learning Works', 'src.book-how-learning-works', [
    T('Identitatea cărții', 'Cartea organizează predarea în jurul a șapte principii, de la cunoștințele anterioare la învățarea autodirijată.', ['clm.v1-book-how-learning-works']),
    T('Legătura cu dovezile din volum', 'Principiul practicii și feedbackului se sprijină pe dovezi solide, cu nuanța că efectul feedbackului depinde mult de informația transmisă.', ['clm.v1-wisniewski-feedback']),
    EX('Aplicare profesională', 'Înainte de o instruire, întreabă participanții ce știu deja despre subiect: cunoștințele anterioare pot ajuta sau încurca.'),
  ], ['itm.v1-g-hlw-1', 'itm.v1-g-hlw-2']),
  G('metacognition', 'Metacognition', 'src.book-metacognition', [
    T('Identitatea cărții', 'Manual despre capacitatea de a-ți evalua și controla propriile procese de gândire.', ['clm.v1-book-metacognition']),
    T('O idee centrală din domeniu', 'Estimarea propriei învățări este mult mai precisă după o pauză decât imediat după studiu.', ['clm.v1-delayed-jol']),
    EX('Aplicare profesională', 'Înaintea unei prezentări, încearcă să-ți spui mesajele-cheie a doua zi după pregătire și notează cât de sigur ești înainte de a verifica.'),
  ], ['itm.v1-g-meta-1', 'itm.v1-g-meta-2']),
  G('handbook-srl', 'Handbook of Self-Regulation of Learning and Performance', 'src.book-handbook-srl', [
    T('Identitatea cărții', 'Volum colectiv de referință despre autoreglarea învățării; există o ediție a doua, cu alți editori.', ['clm.v1-book-handbook-srl']),
    T('O temă înrudită din volum', 'Autoreglarea include și reglarea emoțiilor: reinterpretarea și adoptarea perspectivei au sprijin empiric, iar ideea „epuizării voinței” este contestată.', ['clm.v1-webb-within', 'clm.v1-ego-depletion-replication']),
    EX('Aplicare profesională', 'Construiește-ți o rutină de învățare legată de un moment fix al zilei, în loc să te bazezi pe voința de moment.'),
  ], ['itm.v1-g-srl-1', 'itm.v1-g-srl-2']),
  G('cambridge-handbook', 'The Cambridge Handbook of Cognition and Education', 'src.book-cambridge-cognition-education', [
    T('Identitatea cărții', 'Volum academic de referință editat de Dunlosky și Rawson, cu aplicații pe domenii de învățare.', ['clm.v1-book-cambridge-handbook']),
    T('Legătura cu evaluarea tehnicilor', 'Dunlosky este și primul autor al evaluării celor zece tehnici de învățare, care a dat utilitate mare testării de exersare și practicii distribuite.', ['clm.v1-dunlosky-high-utility']),
    EX('Aplicare profesională', 'Când alegi un curs extern pentru echipă, întreabă ce strategii de învățare folosește și ce dovezi are.'),
  ], ['itm.v1-g-cam-1', 'itm.v1-g-cam-2']),
];

export const GUIDE_ITEMS = [
  sc('itm.v1-g-mis-1', 'Ce numesc autorii Make It Stick, după cataloage, una dintre temele principale?', [yes('Iluzia cunoașterii.', 'Corect.'), no('Stilurile de învățare.', 'Nu apare în descrierile consultate.'), no('Lectura rapidă.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v1-g-mis-2', 'Un coleg spune că s-a pregătit pentru examen recitind de patru ori cartea. Ce idee din Make It Stick îi explici?', [yes('Recitirea dă senzația de stăpânire; încercarea de a-ți aminti fără carte reține mai mult.', 'Corect.'), no('Patru recitiri sunt suficiente pentru orice examen.', 'Nu.'), no('Contează doar timpul petrecut cu cartea.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v1-g-uhwl-1', 'Câte strategii descriu Weinstein și colab. (2018) în recenzia lor?', [yes('Șase.', 'Corect: spațiere, intercalare, recuperare, elaborare, exemple concrete, codare duală.'), no('Trei.', 'Nu.'), no('Zece.', 'Zece tehnici a evaluat Dunlosky și colab. (2013).')], { ...C, purpose: 'retention' }),
  sc('itm.v1-g-uhwl-2', 'Pregătești un poster pentru o procedură. Ce recomandare din ghid aplici?', [yes('O schemă clară plus textul pașilor, fără detalii vizuale inutile.', 'Corect: codare duală moderată.'), no('Cât mai multe imagini, ca să atragă atenția.', 'Imaginile încărcate pot distrage.'), no('Doar text, ca să nu încarce memoria.', 'O schemă clară poate ajuta.')], { ...C, purpose: 'transfer' }),
  sc('itm.v1-g-pt-1', 'Ce strategie are, conform sintezei din clase reale (Yang și colab., 2021), un efect mediu asupra rezultatelor?', [yes('Testarea scurtă (quiz-ul).', 'Corect (g = 0,499).'), no('Recitirea.', 'Nu.'), no('Sublinierea.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v1-g-pt-2', 'Organizezi o instruire lunară. Ce aplici din Powerful Teaching?', [yes('Începi fiecare sesiune cu întrebări din sesiunile anterioare.', 'Corect: recuperare spațiată.'), no('Prezinți tot materialul nou din prima.', 'Nu.'), no('Dai materialele la final.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v1-g-hlw-1', 'Care este unul dintre cele șapte principii din How Learning Works?', [yes('Cunoștințele anterioare pot ajuta sau încurca învățarea.', 'Corect.'), no('Fiecare învață în stilul lui.', 'Nu.'), no('Simpla repetiție zilnică asigură învățarea.', 'Nu apare printre principii.')], { ...C, purpose: 'retention' }),
  sc('itm.v1-g-hlw-2', 'Instruiești o echipă care a lucrat ani de zile cu o procedură veche. Ce principiu te avertizează?', [yes('Cunoștințele anterioare: vechea procedură poate interfera cu cea nouă.', 'Corect.'), no('Climatul cursului nu contează.', 'Nu.'), no('Motivația este irelevantă.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v1-g-meta-1', 'Ce studiază metacogniția, după descrierea manualului?', [yes('Capacitatea de a-ți evalua și controla propriile procese cognitive.', 'Corect.'), no('Memoria de lucru.', 'Parțial înrudit, dar nu este definiția.'), no('Viteza de citire.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v1-g-meta-2', 'Cum îți verifici pregătirea pentru un interviu de promovare, aplicând ghidul?', [yes('Îți răspunzi din memorie la întrebările probabile a doua zi și compari cu ce ai pregătit.', 'Corect: evaluare întârziată prin recuperare.'), no('Recitești răspunsurile până îți sună cunoscute.', 'Familiaritatea înșală.'), no('Te bazezi pe cât de pregătit te simți seara.', 'Imediat după studiu estimarea este mai puțin precisă.')], { ...C, purpose: 'transfer' }),
  sc('itm.v1-g-srl-1', 'Ce s-a întâmplat cu ideea „epuizării voinței” în replicarea din 23 de laboratoare?', [yes('Efectul a fost practic nul.', 'Corect.'), no('A fost confirmat cu un efect mare.', 'Nu.'), no('Nu a fost testată.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v1-g-srl-2', 'Cum îți organizezi învățarea pentru o certificare, aplicând autoreglarea?', [yes('Rutine la ore fixe, obiective pe sesiune și verificare prin recuperare.', 'Corect.'), no('Aștepți zilele în care ai chef.', 'Nu.'), no('Înveți doar când ești odihnit complet.', 'Nu este o strategie de autoreglare.')], { ...C, purpose: 'transfer' }),
  sc('itm.v1-g-cam-1', 'Ce tehnici au primit utilitate mare în evaluarea condusă de Dunlosky?', [yes('Testarea de exersare și practica distribuită.', 'Corect.'), no('Sublinierea și recitirea.', 'Utilitate scăzută.'), no('Mnemotehnica cuvântului-cheie.', 'Utilitate scăzută.')], { ...C, purpose: 'retention' }),
  sc('itm.v1-g-cam-2', 'Evaluezi o ofertă de curs online pentru echipă. Ce întrebare pui pe baza ghidului?', [yes('Ce strategii de învățare folosește (recuperare, spațiere) și ce dovezi are?', 'Corect.'), no('Câte videoclipuri are?', 'Cantitatea nu spune nimic despre învățare.'), no('Este adaptat stilurilor de învățare?', 'Ipoteză fără sprijin.')], { ...C, purpose: 'transfer' }),
];

export const GUIDE_MODULE = mod('mod.v1-ghiduri', 'Ghiduri de carte · Volumul I', 'Șapte cărți despre învățare și metacogniție: ediții verificate, idei legate de cercetarea autorilor, exerciții. Ghidurile nu înlocuiesc lectura cărților.', { comps: ['cmp.v1-explain-memory'], lessons: GUIDE_LESSONS.map(l => l.id), threshold: 0.7, chapter: 6 });
