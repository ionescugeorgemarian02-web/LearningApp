// Volumul III — ghiduri de carte (ediții verificate în cataloage; cărțile NU au fost citite integral).
import { lesson, mod, T, EX, WARN, sc } from '../dsl.mjs';
const warn = WARN('Ce este acest ghid', 'Ediția a fost verificată în cataloage, dar cartea nu a fost citită integral. Ideile sunt prezentate prin descrierile verificate și prin cercetarea din domeniu, nu ca rezumat al cărții.');
const G = (slug, title, src, segments, items) => lesson('les.v3-guide-' + slug, 'mod.v3-ghiduri', 'Ghid: ' + title, 8, ['Știi ce tratează cartea.', 'Legi ideile de dovezile verificate.', 'Aplici o idee la lucru.'], [warn, ...segments], { guideFor: src, items, kind: 'guide' });
const C = { comps: ['cmp.v3-write-clearly'] }, yes = (t, f) => [t, true, f], no = (t, f) => [t, false, f];
export const GUIDE_LESSONS = [
  G('pyramid-principle', 'The Pyramid Principle', 'src.book-pyramid-principle', [
    T('Identitatea cărții', 'Metodă de scriere a documentelor de business prin gruparea ideilor în structuri piramidale, cu cadrul „situație–complicație–întrebare”.', ['clm.v3-book-pyramid']),
    T('Legătura cu cercetarea', 'Un mesaj ușor de procesat este judecat mai favorabil; complicarea inutilă scade credibilitatea autorului.', ['clm.v3-fluency', 'clm.v3-long-words']),
    EX('Aplicare', 'Rescrie următorul tău e-mail către conducere cu recomandarea în prima propoziție și trei argumente grupate.'),
  ], ['itm.v3-g-pp-1', 'itm.v3-g-pp-2']),
  G('made-to-stick', 'Made to Stick', 'src.book-made-to-stick', [
    T('Identitatea cărții', 'Analiză a ideilor memorabile, cu metode precum încălcarea așteptărilor și „golurile de curiozitate”.', ['clm.v3-book-made-to-stick']),
    T('Ce spune cercetarea despre povești', 'Poveștile au un efect persuasiv real, dar mic; sunt utile împreună cu datele.', ['clm.v3-narratives']),
    EX('Aplicare', 'Pentru propunerea ta, alege o cifră-cheie și un caz concret, real, care o ilustrează.'),
  ], ['itm.v3-g-mts-1', 'itm.v3-g-mts-2']),
  G('thank-you-for-arguing', 'Thank You for Arguing', 'src.book-thank-you-for-arguing', [
    T('Identitatea cărții', 'Carte despre arta persuasiunii, cu exemple de la Aristotel la cultura populară.', ['clm.v3-book-thank-you-arguing']),
    T('Legătura cu cercetarea', 'Persuasiunea etică ține cont de obiecții: mesajele care le prezintă și le combat au fost mai credibile.', ['clm.v3-two-sided']),
    EX('Aplicare', 'Înaintea unei discuții dificile, scrie obiecția cea mai puternică a celuilalt și răspunsul tău.'),
  ], ['itm.v3-g-tyfa-1', 'itm.v3-g-tyfa-2']),
  G('sense-of-style', 'The Sense of Style', 'src.book-sense-of-style', [
    T('Identitatea cărții', 'Ghid de scriere care propune „stilul clasic” și identifică blestemul cunoașterii ca principală cauză a scrisului opac.', ['clm.v3-book-sense-of-style']),
    T('Cercetarea din spate', 'Blestemul cunoașterii a fost demonstrat experimental în contexte economice: cei informați nu-și pot ignora cunoștințele.', ['clm.v3-curse-knowledge']),
    EX('Aplicare', 'Dă un document tehnic unui coleg din alt departament și cere-i să-ți spună ce a înțeles.'),
  ], ['itm.v3-g-sos-1', 'itm.v3-g-sos-2']),
  G('on-writing-well', 'On Writing Well', 'src.book-on-writing-well', [
    T('Identitatea cărții', 'Ghid clasic de scriere non-ficțiune, într-o ediție aniversară revizuită.', ['clm.v3-book-on-writing-well']),
    T('Legătura cu cercetarea', 'Simplitatea ajută credibilitatea: vocabularul inutil de complicat i-a făcut pe autori să pară mai puțin inteligenți.', ['clm.v3-long-words']),
    EX('Aplicare', 'Taie din următorul tău raport fiecare cuvânt care nu adaugă informație.'),
  ], ['itm.v3-g-oww-1', 'itm.v3-g-oww-2']),
  G('craft-of-research', 'The Craft of Research', 'src.book-craft-of-research', [
    T('Identitatea cărții', 'Ghid de cercetare și scriere argumentativă, revizuit în ediția a patra.', ['clm.v3-book-craft-research']),
    T('Legătura cu cercetarea', 'Scrisul se îmbunătățește prin strategii explicite, obiective clare și feedback de profunzime.', ['clm.v3-writing-instruction', 'clm.v3-writing-feedback']),
    EX('Aplicare', 'Înainte de un raport de analiză, scrie întrebarea la care răspunde, răspunsul și dovezile principale.'),
  ], ['itm.v3-g-cor-1', 'itm.v3-g-cor-2']),
  G('elements-of-eloquence', 'The Elements of Eloquence', 'src.book-elements-of-eloquence', [
    T('Identitatea cărții', 'Carte despre arta formulării memorabile în limba engleză; descrierea conținutului nu a putut fi consultată.', ['clm.v3-book-eloquence']),
    T('Avertisment din cercetare', 'Formulările sofisticate nu cresc automat credibilitatea: complexitatea inutilă o scade.', ['clm.v3-long-words']),
    EX('Aplicare', 'Folosește o formulare memorabilă doar după ce mesajul este deja clar și precis.'),
  ], ['itm.v3-g-eoe-1', 'itm.v3-g-eoe-2']),
];
export const GUIDE_ITEMS = [
  sc('itm.v3-g-pp-1', 'Ce cadru numește site-ul autoarei The Pyramid Principle?', [yes('Situație–complicație–întrebare.', 'Corect.'), no('Problemă–agitație–soluție.', 'Nu.'), no('Ce–cine–când.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v3-g-pp-2', 'Cum aplici ideea cărții la un e-mail către director?', [yes('Recomandarea în prima propoziție, apoi argumentele grupate.', 'Corect.'), no('Istoricul complet, apoi recomandarea.', 'Nu.'), no('Fără recomandare explicită.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v3-g-mts-1', 'Ce metode de memorabilitate menționează descrierile Made to Stick?', [yes('Încălcarea așteptărilor și golurile de curiozitate.', 'Corect.'), no('Repetarea mesajului de zece ori.', 'Nu.'), no('Fonturile mari.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v3-g-mts-2', 'Cum folosești o poveste într-o propunere?', [yes('Ca ilustrare a unei cifre, nu în locul ei.', 'Corect: efectul poveștilor e mic.'), no('Ca singură dovadă.', 'Nu.'), no('Inventată, dacă e mai convingătoare.', 'Neetic.')], { ...C, purpose: 'transfer' }),
  sc('itm.v3-g-tyfa-1', 'Ce domeniu tratează Thank You for Arguing?', [yes('Arta persuasiunii.', 'Corect.'), no('Contabilitatea.', 'Nu.'), no('Statistica.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v3-g-tyfa-2', 'Cum faci persuasiunea etică într-o ședință?', [yes('Prezinți obiecția celuilalt corect și îi răspunzi cu dovezi.', 'Corect.'), no('Ignori obiecțiile.', 'Nu.'), no('Deformezi poziția celuilalt.', 'Om de paie.')], { ...C, purpose: 'transfer' }),
  sc('itm.v3-g-sos-1', 'Ce numește Pinker principala cauză a scrisului opac?', [yes('Blestemul cunoașterii.', 'Corect.'), no('Lipsa de vocabular.', 'Nu.'), no('Graba.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v3-g-sos-2', 'Cum verifici dacă un text tehnic e clar pentru alții?', [yes('Îl dai cuiva din alt departament și îi ceri să-ți spună ce a înțeles.', 'Corect.'), no('Îl recitești tu de trei ori.', 'Blestemul cunoașterii te împiedică să vezi lipsurile.'), no('Adaugi mai mulți termeni tehnici.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v3-g-oww-1', 'Ce tip de carte este On Writing Well?', [yes('Ghid de scriere non-ficțiune.', 'Corect.'), no('Roman.', 'Nu.'), no('Manual de gramatică.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v3-g-oww-2', 'Ce faci cu un raport de 3 pagini care poate spune același lucru într-una?', [yes('Tai tot ce nu adaugă informație, păstrând cifrele și cererea.', 'Corect.'), no('Îl trimiți așa, ca să pară muncit.', 'Nu.'), no('Adaugi un rezumat de o pagină în plus.', 'Nu e varianta principală.')], { ...C, purpose: 'transfer' }),
  sc('itm.v3-g-cor-1', 'Cine a revizuit ediția a patra a The Craft of Research?', [yes('Joseph Bizup și William T. FitzGerald.', 'Corect.'), no('Steven Pinker.', 'Nu.'), no('Barbara Minto.', 'Nu.')], { ...C, purpose: 'retention' }),
  sc('itm.v3-g-cor-2', 'Cu ce începi un raport de analiză?', [yes('Cu întrebarea, răspunsul și dovezile principale.', 'Corect.'), no('Cu metodologia detaliată.', 'Nu.'), no('Cu mulțumiri.', 'Nu.')], { ...C, purpose: 'transfer' }),
  sc('itm.v3-g-eoe-1', 'Ce am putut verifica despre The Elements of Eloquence?', [yes('Datele de catalog și subtitlul, nu descrierea conținutului.', 'Corect: ghidul spune deschis această limită.'), no('Tot conținutul cărții.', 'Nu.'), no('Nimic.', 'Ediția a fost verificată.')], { ...C, purpose: 'retention' }),
  sc('itm.v3-g-eoe-2', 'Când folosești o formulare memorabilă într-un mesaj profesional?', [yes('După ce mesajul e deja clar și precis.', 'Corect.'), no('În locul cifrelor.', 'Nu.'), no('În fiecare propoziție.', 'Nu.')], { ...C, purpose: 'transfer' }),
];
export const GUIDE_MODULE = mod('mod.v3-ghiduri', 'Ghiduri de carte · Volumul III', 'Șapte cărți despre scriere, argumentare și persuasiune: ediții verificate, idei legate de cercetare, exerciții.', { comps: ['cmp.v3-write-clearly'], lessons: GUIDE_LESSONS.map(l => l.id), threshold: 0.7, chapter: 6 });
