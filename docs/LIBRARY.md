# Biblioteca LearningApp: baza de surse, volumele și starea lor

Actualizat: 2026-12-02. Documentul descrie ce există, de unde vine fiecare afirmație și ce **nu** s-a făcut. Cifrele de mai jos sunt numărate de scripturi din pachetele construite, nu estimate.

## 0. Actualizare G (2026-12-02): Volumul VI și separarea drepturilor

- **Volumul VI — Excelență operațională, calitate, fiabilitate și rezolvarea problemelor:** 6 capitole × 3 lecții (rezolvarea problemelor și cauzele; calitate și variație; lean și flux; fiabilitate și mentenanță; siguranță și factor uman; date, indicatori și decizii) + 3 ghiduri de carte. 104 exerciții (alegere unică 44%; și alegere multiplă, identificarea erorii, ordonare, potrivire, completare, rescriere, răspuns deschis cu rubrică), 2 simulări ramificate, 3 misiuni, 28 de fișe, 30 de afirmații.
- **Surse Volumul VI (24):** 15 lucrări cu DOI verificat în OpenAlex (rezumat citit; Peerally și colab. 2017 citit integral prin PubMed Central); 6 documente instituționale (NIST/SEMATECH capitolele 6 și 8, HSE HSG245 și HSG48, OSHA 3885, raportul Nowlan și Heap — existența, anul și URL-ul verificate prin căutare web; documentele nu au fost deschise); 3 cărți (Learning to See, Managing to Learn, The Goal — doar date de catalog). Lucrări verificate dar fără rezumat (Liu 2013 despre FMEA, Jardine 2006 despre mentenanța bazată pe condiție, Reason 2000) sunt în registru și **nu susțin afirmații**.
- **Total bibliotecă:** 6 volume, 118 lecții (39 ghiduri), 421 de exerciții, 157 de afirmații, 125 de surse distincte în pachete; registrul are 179 de surse.
- **Drepturi (audit G):** pachetele sunt marcate `distribution: private`, `channel: authoring`, iar justificările de audit conțin citate scurte din rezumate. În F8 ele fuseseră publicate pe site; pe ramura G nu mai sunt servite public. Constructorul scrie fișierul `content/build/learningapp-biblioteca.json` (neversionat), pe care proprietarul îl păstrează și îl instalează pe fiecare dispozitiv (Astăzi sau Setări → „Fișierul bibliotecii”). Etichetele nu au fost schimbate. **Rămâne de decis:** textul lecțiilor este vizibil în repository-ul public prin `content/library/src/`; o separare completă cere mutarea surselor într-un repository privat (decizia proprietarului).

## 1. Pe scurt (F7)

- **Registrul de surse** (`content/library/sources-master.json`, generat): **152 de surse** — 36 de cărți, 82 de lucrări științifice, 34 de lucrări din inventarul Google Drive (KnowledgeBase-v2).
- **În pachetele de învățare**: **101 surse distincte** folosite efectiv (36 de cărți + 65 de lucrări).
- **Cinci pachete** (câte unul pe volum), construite de `tools/content/build-library.mjs` din fișierele sursă `content/library/src/`. Toate trec validatorul în modul „în lucru” (authoring) și, după aprobarea proprietarului, în modul „catalog”.
- **Statut**: conținut scris de un model AI, pentru **uz personal**. Nu este recenzat de un expert independent și nu poate fi publicat ca material public sau comercial în această formă.

## 2. Ce înseamnă „consultat” (trei niveluri, spuse deschis în fiecare sursă)

| Nivel | Ce s-a citit | Ce poate susține |
|---|---|---|
| Text integral | Un singur articol: Weinstein, Madan și Sumeracki (2018), text liber pe PubMed Central (PMC5780548), pe secțiuni numite | Afirmații cu locator „Text integral (PMC5780548): secțiunea «…»” |
| Rezumat (abstract) | 64 de lucrări din pachete: rezumatul oficial, citit prin OpenAlex sau PubMed | Doar verdictul „susținut cu limite”, cu încredere cel mult moderată (regulă impusă de validator) |
| Descriere editorială | Toate cele 36 de cărți: datele de catalog (ediție, ISBN, editură) și descrierea editorului, găsite prin căutare web | Doar afirmații descriptive despre carte („este un manual de…”), cu încredere scăzută |

**Nicio carte nu a fost citită integral.** Fiecare ghid de carte spune asta în aplicație. Heuer, *Psychology of Intelligence Analysis*, are text gratuit publicat de CIA, dar nu a putut fi descărcat din mediul de lucru (rețea restricționată).

## 3. Cifre reale pe volume

| Pachet | Surse | Afirmații | Concepte | Competențe | Capitole (module) | Lecții | Exerciții | Fișe | Vocabular | Rubrici | Simulări | Misiuni |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| I — Învățare, memorie, metacogniție | 29 | 49 | 15 | 6 | 6 | 21 | 75 | 19 | — | 4 | 1 | 1 |
| II — Gândire critică și decizii | 20 | 23 | 10 | 3 | 6 | 18 | 56 | 11 | — | 2 | 1 | 1 |
| III — Comunicare + Articulation Training | 16 | 18 | 11 | 8 | 11 | 24 | 81 | 8 | 15 | 7 | 1 | 1 |
| IV — Negociere, influență, conflict | 18 | 18 | 8 | 4 | 6 | 17 | 54 | 12 | — | 1 | 1 | 1 |
| V — Leadership, organizații, strategie | 18 | 19 | 7 | 4 | 6 | 17 | 51 | 7 | — | 2 | 1 | 1 |
| **Total** | **101 distincte** | **127** | **51** | **25** | **35** | **97** (din care 36 ghiduri de carte) | **317** | **57** | **15** | **16** | **5** | **5** |

Tipul dovezilor pentru cele 127 de afirmații: sinteză empirică (meta-analize) 34, studiu primar 17, consens de manual/recenzie narativă 28, model teoretic 9, practică de specialitate (descrieri de cărți) 36, contestat 3.

## 4. Structura volumelor

Fiecare volum are cinci capitole editoriale (fundamente → mecanisme → dovezi și limite → aplicații → integrare și recapitulare) și un capitol separat cu ghidurile de carte.

- **Volumul I**: Fundamente (memorie; învățare ≠ performanță) · Mecanisme (recuperare, spațiere, intercalare, elaborare) · Dovezi, limite și mituri · Metacogniție și autoreglare · Aplicare, transfer și recapitulare · 7 ghiduri.
- **Volumul II**: Euristici și raționalitate · Confirmare, pierderi, încredere excesivă · Replicări, intuiție, antrenament · Prognoză și decizii în echipă · Integrare · 7 ghiduri.
- **Volumul III**: Claritatea din perspectiva cititorului · Persuasiunea etică · Cum se învață scrisul · E-mailuri, rapoarte, prezentări · Integrare · 7 ghiduri. Separat, **Articulation Training** (exclusiv în scris): Claritate · Structură · Concizie · Argumentare · Comunicare executivă (5 module, 9 lecții).
- **Volumul IV**: Interese, alternative, valoare · Ancore, emoții, influență · Dovezi și mituri · Conversații dificile, încredere, manipulare · Integrare: negocierea cu furnizorul · 7 ghiduri.
- **Volumul V**: Ce înseamnă să conduci · Siguranță psihologică și informație în grup · Dovezi și limite · Sisteme, strategie, putere · Integrare: incidentul de calitate · 8 ghiduri.

Ghidurile de carte au **3–6 secțiuni** (32 din 36 au patru secțiuni de text), plus exerciții: ce este ghidul (avertismentul că nu e rezumatul cărții), identitatea cărții (ediție, ISBN), ideea centrală prin cercetarea autorilor sau a domeniului, relația cu cercetarea și limitele, aplicarea profesională, legături în bibliotecă. **Nu au cele 10 secțiuni cerute inițial**: secțiunile care ar cere conținutul cărții (structura pe capitole, argumentele și exemplele autorului) nu pot fi scrise fără lectură, fără a inventa. Ele se adaugă după citirea cărților.

## 5. Cum ajung pachetele pe telefon

**Din 2026-12-02 (F8), la cererea proprietarului, volumele sunt publicate împreună cu aplicația** (`content/library/packs/`). La prima deschidere, aplicația arată cardul „Instalează biblioteca: 5 volume”, cu explicația a ce instalezi (material scris cu ajutorul unui model AI, cu surse verificate, fără recenzie academică independentă, cărți necitite integral). Scrii numele și apeși „Instalează și începe”: aplicația aplică aprobarea ta pentru uz personal fiecărui volum (aceeași funcție `approveForPersonalUse`), îl revalidează complet și îl instalează prin importatorul existent. Când apare o versiune nouă a unui volum, cardul devine „Actualizare disponibilă”.

Calea manuală rămâne: `npm run build:library` scrie și o copie de lucru în `content/build/` (exclusă din git), care se poate importa din Setări → Import pachet, cu fraza `APROB PENTRU UZ PERSONAL`.

Reguli: pachetele publicate trebuie să fie identice cu sursele (verificat de `tests/learn.test.js`), iar orice schimbare de conținut cere creșterea versiunii volumului; altfel constructorul se oprește, pentru că importatorul ar refuza actualizarea.

Aprobarea este valabilă **doar pentru uz personal**. Pentru o versiune declarată publică sau comercială, validatorul cere o recenzie de expert și o verificare a drepturilor.

## 6. Cărțile (36) și lista de achiziție

Toate datele de mai jos (ediție, an, editură, ISBN) au fost verificate în sesiunea din 2026-12-02 prin rezultatele căutării web; câmpul `checkedAt` din `content/library/src/books.mjs` reține pagina în care au fost găsite (catalog WorldCat sau de bibliotecă, editor, librărie). Paginile nu au putut fi deschise direct din mediul de lucru, deci verificarea se bazează pe rezumatul motorului de căutare. Un ISBN presupus inițial (Negotiation Genius, 9780553804690) nu a fost găsit nicăieri și a fost corectat.

**Lista de achiziție:** pentru ca ghidurile să poată trece de la „descriere editorială” la „carte citită”, toate cele 36 de cărți trebuie cumpărate sau împrumutate (bibliotecă), cu excepția lui Heuer, care este gratuit. Ordinea recomandată: întâi cele care susțin cele mai multe lecții — *Make It Stick*, *Thinking, Fast and Slow*, *Getting to Yes*, *The Fearless Organization*, *Good Strategy Bad Strategy*.

| Vol. | Titlu | Autori | Ediția / anul | Editura | ISBN | Acces |
|---|---|---|---|---|---|---|
| I | Handbook of Self-Regulation of Learning and Performance | Barry J. Zimmerman (ed.), Dale H. Schunk (ed.) | ediția I (2011); ediția a II-a (2017/2018) are alți editori: Schunk și Greene (2011) | Routledge | 9780415871112 | doar metadate |
| I | How Learning Works: Seven Research-Based Principles for Smart Teaching | Susan A. Ambrose, Michael W. Bridges, Michele DiPietro, Marsha C. Lovett, Marie K. Norman | ediția I (mai 2010); o ediție a II-a nu a putut fi confirmată (2010) | Jossey-Bass (Wiley) | 9780470484104 | doar metadate |
| I | Make It Stick: The Science of Successful Learning | Peter C. Brown, Henry L. Roediger III, Mark A. McDaniel | ediția I (aprilie 2014) (2014) | Belknap Press of Harvard University Press | 9780674729018 | doar metadate |
| I | Metacognition | John Dunlosky, Janet Metcalfe | ediția I (SAGE indică septembrie 2008; cataloagele: 2009) (2009) | SAGE Publications | 9781412939720 | doar metadate |
| I | Powerful Teaching: Unleash the Science of Learning | Pooja K. Agarwal, Patrice M. Bain | ediția I (copertă cartonată) (2019) | Jossey-Bass (Wiley) | 9781119521846 | doar metadate |
| I | The Cambridge Handbook of Cognition and Education | John Dunlosky (ed.), Katherine A. Rawson (ed.) | ediția I (februarie 2019) (2019) | Cambridge University Press | 9781108416016 | doar metadate |
| I | Understanding How We Learn: A Visual Guide | Yana Weinstein, Megan Sumeracki, Oliver Caviglioli | ediția I (2018) | Routledge | 9781138561724 | doar metadate |
| II | Noise: A Flaw in Human Judgment | Daniel Kahneman, Olivier Sibony, Cass R. Sunstein | ediția I (18 mai 2021) (2021) | Little, Brown Spark | 9780316451406 | doar metadate |
| II | Psychology of Intelligence Analysis | Richards J. Heuer Jr. | 1999 (1999) | Center for the Study of Intelligence, Central Intelligence Agency | 9781929667000 | text integral gratuit (nedescărcat) |
| II | Superforecasting: The Art and Science of Prediction | Philip E. Tetlock, Dan Gardner | ediția I (2015) | Crown Publishers | 9780804136693 | doar metadate |
| II | The Intelligence Trap: Why Smart People Make Dumb Mistakes | David Robson | prima ediție americană (august 2019); ediția britanică Hodder are alt subtitlu (2019) | W. W. Norton | 9780393651423 | doar metadate |
| II | The Scout Mindset: Why Some People See Things Clearly and Others Don't | Julia Galef | ediția I (13 aprilie 2021) (2021) | Portfolio (Penguin) | 9780735217553 | doar metadate |
| II | Thinking and Deciding | Jonathan Baron | ediția a IV-a (2008) | Cambridge University Press | 9780521862073 | doar metadate |
| II | Thinking, Fast and Slow | Daniel Kahneman | ediția I (copertă cartonată) (2011) | Farrar, Straus and Giroux | 9780374275631 | doar metadate |
| III | Made to Stick: Why Some Ideas Survive and Others Die | Chip Heath, Dan Heath | ediția I (2 ianuarie 2007) (2007) | Random House | 9781400064281 | doar metadate |
| III | On Writing Well: The Classic Guide to Writing Nonfiction (30th Anniversary Edition) | William Zinsser | ediția aniversară 30 de ani (2006; retipăriri ulterioare) (2006) | Harper Perennial (HarperCollins) | 9780060891541 | doar metadate |
| III | Thank You for Arguing: What Aristotle, Lincoln, and Homer Simpson Can Teach Us About the Art of Persuasion | Jay Heinrichs | ediția revizuită (august 2013); ediția a IV-a: 2020 (2013) | Three Rivers Press | 9780385347754 | doar metadate |
| III | The Craft of Research | Wayne C. Booth, Gregory G. Colomb, Joseph M. Williams, Joseph Bizup, William T. FitzGerald | ediția a IV-a (2016); există o ediție a V-a mai nouă (2016) | University of Chicago Press | 9780226239736 | doar metadate |
| III | The Elements of Eloquence: How to Turn the Perfect English Phrase | Mark Forsyth | ediția I (copertă cartonată) (2013) | Icon Books | 9781848316218 | doar metadate |
| III | The Pyramid Principle: Logic in Writing and Thinking | Barbara Minto | ediția a III-a (retipărire 2008); există tiraje din 2002, 2021 și 2026 cu același număr de ediție (2008) | Financial Times Prentice Hall | 9780273710516 | doar metadate |
| III | The Sense of Style: The Thinking Person's Guide to Writing in the 21st Century | Steven Pinker | ediția I (copertă cartonată) (2014) | Viking | 9780670025855 | doar metadate |
| IV | Beyond Reason: Using Emotions as You Negotiate | Roger Fisher, Daniel Shapiro | ediția I (copertă cartonată) (2005) | Viking | 9780670034505 | doar metadate |
| IV | Crucial Conversations: Tools for Talking When Stakes Are High | Kerry Patterson, Joseph Grenny, Ron McMillan, Al Switzler | ediția a II-a (2011/2012); sursele dau ISBN-uri diferite pentru formate (2012) | McGraw-Hill | 9780071771320 | doar metadate |
| IV | Difficult Conversations: How to Discuss What Matters Most | Douglas Stone, Bruce Patton, Sheila Heen | ediția aniversară 10 ani (a II-a, 2010); există o ediție a III-a (2010) | Penguin Books | 9780143118442 | doar metadate |
| IV | Getting to Yes: Negotiating Agreement Without Giving In | Roger Fisher, William Ury, Bruce Patton | ediția a III-a (mai 2011) (2011) | Penguin Books | 9780143118756 | doar metadate |
| IV | Influence: Science and Practice | Robert B. Cialdini | ediția a V-a (© 2009) (2009) | Pearson (Allyn & Bacon) | 9780205609994 | doar metadate |
| IV | Negotiation Genius: How to Overcome Obstacles and Achieve Brilliant Results at the Bargaining Table and Beyond | Deepak Malhotra, Max H. Bazerman | ediția I (octombrie 2007) (2007) | Bantam Books | 9780553804881 | doar metadate |
| IV | The Mind and Heart of the Negotiator | Leigh L. Thompson | ediția a VI-a (august 2014); există ediția a VII-a (2014) | Pearson | 9780133571776 | doar metadate |
| V | Good Strategy Bad Strategy: The Difference and Why It Matters | Richard P. Rumelt | ediția I (2011) (2011) | Crown Business | 9780307886231 | doar metadate |
| V | Leadership in Organizations | Gary A. Yukl, William L. Gardner III | ediția a 9-a (2020, ediția SUA) (2020) | Pearson | 9780134895130 | doar metadate |
| V | Organizational Behavior | Stephen P. Robbins, Timothy A. Judge | ediția a 18-a (© 2019; ediția SUA) (2019) | Pearson | 9780136879619 | doar metadate |
| V | The Effective Executive: The Definitive Guide to Getting the Right Things Done | Peter F. Drucker | ediția HarperBusiness Essentials (2006); prima ediție: 1967 (2006) | HarperBusiness (HarperCollins) | 9780060833459 | doar metadate |
| V | The Fearless Organization: Creating Psychological Safety in the Workplace for Learning, Innovation, and Growth | Amy C. Edmondson | ediția I (noiembrie 2018) (2018) | John Wiley & Sons | 9781119477242 | doar metadate |
| V | The Fifth Discipline: The Art and Practice of the Learning Organization | Peter M. Senge | ediția revizuită și actualizată (2006); prima ediție: 1990 (2006) | Currency/Doubleday | 9780385517256 | doar metadate |
| V | The Practice of Adaptive Leadership: Tools and Tactics for Changing Your Organization and the World | Ronald A. Heifetz, Alexander Grashow, Marty Linsky | ediția I (aprilie 2009) (2009) | Harvard Business Press | 9781422105764 | doar metadate |
| V | Thinking in Systems: A Primer | Donella H. Meadows, Diana Wright (ed.) | ediția I (decembrie 2008; postumă, editată de Diana Wright) (2008) | Chelsea Green Publishing | 9781603580557 | doar metadate |

## 7. Lucrările științifice

- **82 de lucrări** în registru, fiecare cu DOI verificat în OpenAlex (titlu, autori, an, revistă). 12 nu au rezumat disponibil în OpenAlex sau PubMed și **nu susțin nicio afirmație de conținut** (excepție: Ranehill și colab. 2015, folosit doar pentru ce spune chiar titlul, cu încredere scăzută).
- **65 de lucrări** susțin afirmații în pachete.
- Cercetare recentă inclusă (2025–2026): Ruitenburg și colab. 2026 (strategii în clase reale), Mawson și Kang 2025 (practică distribuită în clase), Gereau și Mulligan 2026 (efectul testării, direct vs. „forward”), Gonçalves și colab. 2025, Kandemir 2026, Murray 2025.

## 8. Inventarul Google Drive (KnowledgeBase-v2)

75 de înregistrări (72 + 3) au fost inventariate și deduplicate în **34 de lucrări distincte**; maparea originală este păstrată în `content/library/src/drive.mjs`. Cinci înregistrări sunt ghiduri de curs scrise de AI (Gemini) și au fost **respinse ca surse** (un ghid generat de AI nu este o sursă). Materialele din Drive **nu au fost consultate pentru afirmații** în această sesiune: multe sunt videoclipuri YouTube sau texte clasice la care mediul de lucru nu a avut acces. Ele rămân în registru pentru etapa următoare.

## 9. Auditul dovezilor (G3), 2026-12-02

**Regula de eșantionare** (skillul `evidence-auditor`): toate afirmațiile cu cifre (34), toate cele cu formulări absolute (niciuna reală; potrivirile erau „siguranță psihologică”) și un eșantion aleator determinist de 10% din rest (15 afirmații). Pentru fiecare: rezumatul oficial a fost **recitit** prin OpenAlex în ziua auditului și comparat cu afirmația (populație, cifre, direcție, design).

**Rezultat:** 38 de lucrări recitite (inclusiv două verificate suplimentar pentru formulări asemănătoare: Kruger 2005, Morewedge 2015); 5 afirmații corectate, restul fără probleme.

| Afirmație | Problema | Corecția |
|---|---|---|
| `clm.v1-ruitenburg-classroom` | „efecte medii” se poate citi „efecte de mărime medie”; g = 0,20 este un efect mic | „în medie, efecte pozitive” (și în lecție, fișă, ghid) |
| `clm.v3-writing-instruction` | „gramatica izolată” — „izolat” nu apare în rezumat | „predarea gramaticii” (−0,32) |
| `clm.v3-writing-feedback` | „liceu și universitate” — sursa spune „învățământ secundar și universitar” | corectat |
| `clm.v4-social-motives` | omitea „sau necunoscută” | „ridicată (sau necunoscută), nu scăzută” |
| `clm.v3-long-words` | „în cinci experimente” — efectul vocabularului vine din experimentele 1–3; fonturile din experimentul 4 | „în trei experimente … într-un al patrulea” |

Verdicte după audit: 124 „susținut cu limite”, 3 „contestat” (afirmații care prezintă o idee populară ca fiind contestată: epuizarea voinței, posturile de putere, stilurile de învățare). Nicio afirmație „fără sursă”, „sursă inexistentă” sau „interpretare greșită” rămasă.

**Neverificat în acest audit:** 78 de afirmații fără cifre care nu au intrat în eșantion (printre ele, descrierile de cărți); din eșantionul aleator, cele 5 afirmații bazate pe textul integral Weinstein (2018) și una pe Soderstrom și Bjork (2015) nu au fost recitite azi, ci doar la scriere.

> Audit realizat de un model AI; nu înlocuiește recenzia academică independentă.

## 10. Limba română (G5)

`ro_lint.py` pe toate cele cinci pachete: **0 erori** (diacritice corecte cu virgulă, text normalizat). Avertismentele rămase sunt verificate: formulări absolute doar în exemple de afirmații slabe puse între ghilimele pentru a fi criticate („garantat”), ghilimele drepte doar în titluri originale în engleză, „deadline”/„meeting” doar ca termen de evitat sau ca identificator intern, și propoziții lungi în afirmații (care includ limitele) sau în textele de exercițiu care trebuie scurtate. Trei propoziții explicative prea lungi au fost împărțite.

## 11. Ce lipsește (onest)

- Nicio carte citită integral; ghidurile sunt hărți spre carte, nu rezumate ale ei.
- Recenzia independentă (expert uman) lipsește; aprobarea proprietarului acoperă doar uzul personal.
- Materialele din Drive nu sunt încă prelucrate în lecții.
- Pragurile de stăpânire și ordinea lecțiilor nu au fost calibrate pe date reale de la utilizator.
- Testat doar în Chromium emulat (Pixel 7), nu pe un telefon Android sau iPhone real.
