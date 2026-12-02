// Volumul I — rubrici, simulare, misiune.
import { rubric, sim, mission } from '../dsl.mjs';

export const RUBRICS = [
  rubric('rub.v1-retrieval-question', 'Întrebare de recuperare', [
    ['Cere producerea răspunsului', [[0, 'Răspunsul este sugerat sau este o întrebare Da/Nu.'], [2, 'Cere o parte din răspuns din memorie.'], [4, 'Cere tot răspunsul din memorie, fără indicii.']]],
    ['Acoperă ideea esențială', [[0, 'Vizează un detaliu secundar.'], [2, 'Vizează o parte din idee.'], [4, 'Vizează exact ce trebuie reținut (inclusiv ordinea, dacă contează).']]],
  ]),
  rubric('rub.v1-feedback', 'Feedback care ajută învățarea', [
    ['Centrat pe sarcină', [[0, 'Vorbește despre persoană („ești neatent”).'], [2, 'Amestecă sarcina cu judecăți despre persoană.'], [4, 'Vorbește doar despre lucrare și pași.']]],
    ['Concret', [[0, 'General („fă-l mai bine”).'], [2, 'Numește problema, dar vag.'], [4, 'Numește exact ce este bine și ce lipsește.']]],
    ['Pasul următor', [[0, 'Nu spune ce să facă.'], [2, 'Sugerează o direcție.'], [4, 'Dă o acțiune clară pentru data viitoare.']]],
  ]),
  rubric('rub.v1-reappraisal', 'Reinterpretare', [
    ['Schimbă semnificația', [[0, 'Neagă sau ascunde emoția.'], [2, 'Relativizează parțial.'], [4, 'Oferă o interpretare plauzibilă care schimbă sensul situației.']]],
    ['Orientare spre acțiune', [[0, 'Nicio direcție.'], [2, 'Direcție vagă.'], [4, 'Arată un pas concret următor.']]],
  ]),
  rubric('rub.v1-plan', 'Plan personal de învățare', [
    ['Abilitate concretă', [[0, 'Temă vagă („să mă perfecționez”).'], [2, 'Temă clară, dar largă.'], [4, 'Abilitate precisă, observabilă.']]],
    ['Recuperare', [[0, 'Doar citire.'], [2, 'Recuperare ocazională.'], [4, 'Fiecare sesiune începe cu recuperare și verificare.']]],
    ['Spațiere', [[0, 'O singură sesiune sau sesiuni comasate.'], [2, 'Sesiuni distribuite, fără logică de interval.'], [4, 'Cel puțin trei sesiuni, cu intervale potrivite termenului.']]],
    ['Calibrare și transfer', [[0, 'Lipsesc.'], [2, 'Una dintre ele.'], [4, 'Predicție înainte de verificare și cel puțin o situație nouă de aplicare.']]],
  ]),
];

export const SIMULATIONS = [
  sim('sim.v1-audit-prep', 'Trei săptămâni până la audit', 'Scenariu fictiv. Ești șef de tură. Peste trei săptămâni vine un audit extern, iar tu trebuie să poți explica fără documente cinci proceduri noi. Ai circa 30 de minute pe zi. Fiecare alegere schimbă două lucruri: cât reții la audit și cât de sigur te simți pe parcurs.', ['cmp.v1-design-plan', 'cmp.v1-choose-strategies'],
    [['retentie', 'Reținere la audit', 0], ['incredere', 'Încredere pe parcurs', 0]],
    [
      ['start', 'Săptămâna 1. Cum începi?', [
        ['Citesc toate procedurile de două ori și le subliniez.', 'w1-read', 'Te simți pregătit, dar recitirea și sublinierea nu au îmbunătățit constant performanța.', { retentie: 0, incredere: 2 }],
        ['Citesc o procedură, apoi scriu pașii din memorie și verific.', 'w1-retrieve', 'Recuperare cu verificare: mai greu pe moment, mai bine pe termen lung.', { retentie: 2, incredere: 0 }],
      ]],
      ['w1-read', 'Săptămâna 2. Un coleg te întreabă un pas din procedura 3 și nu-ți amintești. Ce faci?', [
        ['Recitesc procedura 3 și trec mai departe.', 'w3-cram', 'Din nou recitire: familiaritatea crește, reținerea nu prea.', { retentie: 0, incredere: 1 }],
        ['Schimb metoda: încep fiecare zi cu întrebări din memorie despre procedurile deja citite.', 'w2-space', 'Bună corecție: recuperare spațiată.', { retentie: 2, incredere: -1 }],
      ]],
      ['w1-retrieve', 'Săptămâna 2. Ai trecut prin toate procedurile. Cum folosești timpul?', [
        ['Repet zilnic doar procedura cea mai recentă.', 'w3-cram', 'Celelalte proceduri nu mai sunt recuperate: începe uitarea.', { retentie: 0, incredere: 1 }],
        ['Amestec întrebări din toate cele cinci proceduri, la intervale tot mai mari.', 'w2-space', 'Recuperare spațiată și intercalată pe proceduri înrudite.', { retentie: 2, incredere: 0 }],
      ]],
      ['w2-space', 'Săptămâna 3. Cum verifici dacă ești pregătit?', [
        ['Răsfoiesc notițele: dacă îmi sună cunoscut, e bine.', 'end-mixed', 'Familiaritatea înșală: nu știi ce lipsește.', { retentie: 0, incredere: 2 }],
        ['Explic fiecare procedură cu voce tare fără notițe, după o zi de pauză, și notez ce ratez.', 'end-good', 'Verificare întârziată prin recuperare: vezi exact ce mai ai de lucrat.', { retentie: 2, incredere: 1 }],
      ]],
      ['w3-cram', 'Săptămâna 3. Mai sunt trei zile. Ce faci?', [
        ['Tocesc toate procedurile în ultima seară.', 'end-weak', 'Comasat: pentru testul imediat poate merge, dar sub stres la audit lipsesc pași.', { retentie: 0, incredere: 2 }],
        ['Fac trei sesiuni scurte de recuperare în cele trei zile, cu verificare.', 'end-mixed', 'Recuperarea ajută și târziu, dar ai pierdut avantajul spațierii lungi.', { retentie: 1, incredere: 0 }],
      ]],
      ['end-good', 'Auditul: explici procedurile fără documente și răspunzi la întrebări neprevăzute.', { debrief: 'Ai combinat recuperarea, spațierea, intercalarea și verificarea întârziată. Pe parcurs te-ai simțit uneori mai puțin sigur — dificultatea dezirabilă era semnul că învățai.' }],
      ['end-mixed', 'Auditul: explici o parte din proceduri; la două eziți și ceri documentul.', { debrief: 'O parte din strategii au fost bune, dar o verificare bazată pe familiaritate sau o spațiere scurtă au lăsat goluri pe care nu le-ai văzut la timp.' }],
      ['end-weak', 'Auditul: te simțeai pregătit, dar nu poți reproduce pașii fără documente.', { debrief: 'Recitirea și tocitul au crescut încrederea mai mult decât reținerea. Este exact diferența dintre performanță și învățare din capitolul 1.' }],
    ]),
];

export const MISSIONS = [
  mission('mis.v1-two-weeks', 'Două săptămâni de recuperare spațiată la locul de muncă', 'Alege o procedură, un standard sau un set de informații pe care trebuie să le știi la lucru. Timp de două săptămâni, fă patru sesiuni scurte (10–15 minute): fiecare începe cu scrierea din memorie a ce știi, continuă cu verificarea în document și se încheie cu notarea a ce ai greșit. Înainte de fiecare verificare notează cât de sigur ești. La final, compară predicțiile cu rezultatele.', ['cmp.v1-design-plan', 'cmp.v1-calibrate'],
    ['Patru sesiuni făcute în zile diferite.', 'Fiecare sesiune a început cu recuperare din memorie.', 'Ai notat predicția înainte de verificare și ai comparat-o cu rezultatul.'],
    ['Exercițiul nu înlocuiește instruirea oficială și nu autorizează aplicarea unei proceduri de siguranță fără verificarea documentului în vigoare.', 'Nu copia documente confidențiale ale firmei în aplicație; notează doar ce ai reținut, în cuvintele tale.']),
];
