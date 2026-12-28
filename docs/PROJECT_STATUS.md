# Starea proiectului

## Punct de reluare (2026-12-19, după etapa H — pe `main`)

1. **Ce s-a schimbat:** aplicația devine unealta zilnică a șefului de schimb. Patru destinații: Astăzi · Învață · Echipa · Progres (Setările rămân în ⚙). „Echipa” citește pe telefon matricea de calificări și pontajul (Excel .xlsx sau CSV), propune repartizarea pe posturi și răspunde la „Am un blocaj” (lipsește cineva, un post fără om, un post oprit azi). „Învață” adună Biblioteca, Antrenamentul, Elocvența și Căutarea și permite alegerea „modulului meu de lucru”: lecțiile noi ale sesiunii zilnice vin întâi din el.
2. **De verificat pe telefon:** importul matricei reale și al pontajului (Echipa → Importă din Excel). Dacă un fișier nu este recunoscut, proprietarul trimite doar rândul de antet, fără nume. Apoi: propunerile pe echipa reală, cardul „Tura mea” de pe Astăzi, alegerea modulului de lucru din Învață.
3. **Datele echipei** stau în baza locală `learningapp.team.v1`, separată de progres și de bibliotecă. Nu intră în backupul învățării; se salvează explicit într-un fișier (Echipa → Datele echipei). Din pontaj se păstrează doar „lucrează / nu lucrează / schimbul”, nu motivul absenței.
4. **Următorii pași posibili:** observațiile proprietarului de pe telefonul real; textul repartizării pentru predarea turei; reguli de timp de odihnă configurabile (acum aplicația doar atenționează).
5. **28.12.2026:** nicio schimbare în aplicație. Antrenamentul personal al proprietarului se face într-o aplicație separată, privată, din afara acestui repository; nimic din ea nu se adaugă aici.

## Etapa H — unealta zilnică: Echipa, navigare simplificată, modulul de lucru (rezumat)

| Livrabil | Fișier | Ce face |
|---|---|---|
| Cititor de foi de calcul | `xlsx.js` (+ `tests/xlsx.test.js`) | .xlsx (arhiva ZIP citită cu `DecompressionStream`, șiruri partajate, celule îmbinate, date Excel) și CSV (separator detectat, UTF-8 sau Windows-1250), pe telefon, fără rețea și fără bibliotecă externă; limite de mărime; mesaje clare pentru .xls vechi, fișiere cu parolă sau deteriorate |
| Motorul echipei | `team.js` (+ `tests/team.test.js`) | Găsește matricea (oamenii pe rânduri, posturile pe coloane, rândul liniei de deasupra ca prefix, coloana de schimb; ignoră numărul curent, totalul, legenda și dublurile) și pontajul (zilele 1–31 sau date; luna din foaie, din numele fișierului sau din titlu) și alege între ele (`detectBook`). Niveluri ILUO 0–4. Repartizare cu cost minim (algoritmul maghiar): cine e „în instruire” nu lucrează singur, „cu sprijin” e semnalat, postul prioritar se acoperă primul, oamenii deja așezați rămân pe loc. Blocaj: cele mai puține mutări și opțiuni ordonate (liber, mutare în lanț, cu sprijin, din alt schimb). Riscuri de acoperire față de o țintă aleasă; propuneri de instruire |
| Stocarea echipei | `team-store.js` | Bază separată `learningapp.team.v1`; salvare atomică, cu versiunea anterioară păstrată („Anulează ultima modificare”); datele stricate sunt puse deoparte, nu șterse |
| Ecranele Echipa | `team-ui.js` | Tura de azi (zi, tură, prezenți, repartizare, fixare), „Cine e azi”, „Am un blocaj”, pagina omului și a postului (niveluri, necesar, prioritar, activ, ordinea priorității), instruire, adăugare manuală, import cu confirmare (posturi bifate, semnificația valorilor și a codurilor), salvare în fișier, ștergere; exemplu inventat (10 operatori, 6 posturi) |
| Navigare | `app.js`, `styles.css` | Patru destinații: Astăzi · Învață · Echipa · Progres; rutele Bibliotecii, Antrenamentului și Elocvenței rămân și evidențiază „Învață” |
| Modulul meu de lucru | `app.js` (`learnHub`), `session.js` (`focusTrackId`) | Alegi un volum (de exemplu un modul privat importat din fișier, care nu este în repository); lecțiile noi ale sesiunii zilnice vin întâi din el, restul păstrează ordinea catalogului |
| Astăzi | `today-ui.js`, `app.js` | Cardul „Tura mea”: prezenți, posturi neacoperite, riscuri, „Am un blocaj”; apare și înainte de instalarea bibliotecii |
| Offline | `sw.js` | Cache `v11`, cu modulele noi |

**Executat (2026-12-19):** `npm run check` OK; `npm test` 387/387; `npm run test:py` 23/23; `npm run test:e2e`: D1, F2 14/14, F3B 10/10, F3C 9/9, F4 7/7, F7 8/8, F8 8/8, G 8/8 (actualizat la patru destinații), **H 18/18** (Chromium; Pixel 7 emulat și desktop 1280 px; import .xlsx real generat în test, offline după reîncărcare). Date de test exclusiv inventate („Operator A”, „Linia 1 · Post 10”).

**Limitări H:** neverificat pe telefon real și pe fișierele reale ale proprietarului (detecția este testată pe tabele inventate cu structuri tipice); aplicația nu verifică timpul legal de odihnă, orele suplimentare sau regulile secției, doar atenționează; repartizarea este o propunere, decizia aparține șefului de schimb; fișierele .xls vechi și cele cu parolă trebuie salvate întâi ca .xlsx sau CSV; datele echipei nu se sincronizează între dispozitive; nu este „gata pentru producție”.

## Punct de reluare anterior (2026-12-02, după etapa G — integrată în `main` și publicată la cererea proprietarului; istoric)

1. **Publicat:** proprietarul a cerut publicarea; ramura a fost integrată în `main` (fast-forward, commit `bf0e2c4`). **Atenție:** integrarea retrage pachetele private de pe site (`content/library/packs/`); biblioteca deja instalată pe telefon rămâne, iar o instalare nouă se face din fișierul bibliotecii (`learningapp-biblioteca.json`, trimis separat).
2. **De verificat pe telefon (după integrare):** Astăzi ca ecran de pornire, cele cinci destinații, o lecție parcursă pas cu pas (înapoi, ieșire, reluare), antrenamentul pe capitole cu capitolele blocate dezactivate, Elocvența, Progres → Evaluări, Setările din iconița ⚙.
3. **Următorii pași de conținut:** foaia de parcurs pentru volumele VII–IX (`CURRICULUM_ARCHITECTURE.md` §5c); citirea cărților; decizia despre un repository privat pentru sursele conținutului.

## Etapa G — reorganizarea UX, lecții ghidate, acces unificat, Volumul VI (rezumat)

Detalii: `UX_SPECIFICATION.md` §0 (audit, arhitectură, fluxuri, politica de acces), `LIBRARY.md` (Volumul VI, drepturi), `CURRICULUM_ARCHITECTURE.md` §5b–§5c.

| Livrabil | Fișier | Ce face |
|---|---|---|
| Cinci destinații | `app.js`, `index.html` | Astăzi (implicit) · Bibliotecă · Antrenament · Elocvență · Progres; Setări din bara de sus (⚙); logo → Astăzi; rutele vechi (`home`, `train`, `articulation`) sunt aliasuri; fiecare rută secundară evidențiază destinația ei |
| Politica unică de acces | `access.js` (+ `tests/access.test.js`) | Conținutul nou dintr-un capitol blocat nu poate fi început (lecție, exercițiu nou, diagnostic, selector); ce ai început rămâne accesibil. Corectează ocolirea prin selectorul de capitole, transfer, competență și diagnostic |
| Lecția ghidată | `lesson-flow.js`, `lesson-ui.js` (+ `tests/lesson-flow.test.js`) | Ecran de deschidere (volum, capitol, durată, obiective, progres, Începe/Continuă) → o etapă pe ecran (segmente, înțelegere, aplicare, simulare, misiune, idei esențiale) → final cu marcare explicită și acțiuni (sesiunea de azi, lecția următoare, repetă greșelile, bibliotecă). Înapoi fără pierderi; reluare la etapa reținută; `/integral` păstrează vederea completă |
| Bibliotecă | `library-ui.js` | Volume → volum → capitole (obiectiv, competențe, stare de deblocare, lecții cu stare, recapitulare, diagnostic) → lecție; „Surse și bibliografie” (`#sources`), „Salvate” (`#saved`), căutare |
| Antrenament | `learn-ui.js`, `train-ui.js` | Patru grupuri fără duplicări: pe capitole · personalizat · practică profesională (simulări, misiuni) · recapitulare (fișe scadente); serii un exercițiu pe ecran, cu rezultat; cronometrul este unealtă secundară (`#focus`) |
| Elocvență | `learn-ui.js` | Destinație proprie (denumire în română), traseul în cinci etape, exercițiul zilei, istoric, vocabular (`#elocventa/vocabular`) |
| Progres | `progress-ui.js` | File: Rezumat (cele șase noțiuni separate, volume și capitole, competențe, deblocare) · Evaluări (diagnostice) · Istoric (exerciții, serii, timp de concentrare) · Jurnal; fără serii gamificate |
| Design | `styles.css` (strat G) | Tipografie, spațiere, liste în loc de carduri imbricate, bară mobilă cu etichete de 12 px și ținte ≥ 44 px, text de lecție 17 px, pași fixați jos, focus vizibil, „mișcare redusă”, zone sigure |
| Drepturi | `build-library.mjs`, `train-ui.js` | Pachetele `private` nu mai sunt servite public: constructorul scrie `content/build/learningapp-biblioteca.json` (neversionat), aplicația îl instalează dintr-un fișier; de pe site se pot instala doar pachete `public` (niciunul acum). Test G7 în `learn.test.js` |
| Volumul VI | `content/library/src/vol6/` | 6 capitole × 3 lecții + 3 ghiduri, 104 exerciții (44% alegere unică, toate cele 8 tipuri), 2 simulări, 3 misiuni, 28 de fișe, 30 de afirmații, 24 de surse verificate |

**Executat (2026-12-02, pe ramură):** `npm run build:library` 6/6 valide; validatorul în mod „catalog” pe Volumul VI aprobat: valid; `ro_lint` Volumul VI: 0 erori; `npm run check` OK; `npm test` 362/362; `npm run test:py` 23/23; `npm run test:e2e`: D1, F2 14/14, F3B 10/10, F3C 9/9, F4 7/7, F7 8/8, F8 8/8, **G 8/8** (Chromium; Pixel 7 emulat și desktop 1280 px). Rezultatele finale sunt în raportul etapei.

**Limitări G:** neverificat pe telefon real; lecțiile încep cu explicația (nu cu o problemă); modelul de date nu leagă segmentele de exerciții, deci exercițiile vin după explicații; volumele nu au descriere proprie (se afișează competențele); textul conținutului rămâne vizibil în repository-ul public prin `content/library/src/` (vezi `LIBRARY.md` §5); FMEA, mentenanța predictivă și RCM nu au surse academice citite dincolo de rezumat sau descriere publică; nu este „gata pentru producție”.

## Punct de reluare anterior (2026-12-02, după F8 — istoric)

1. **Proprietarul:** deschide aplicația publicată, apasă „Instalează și începe” (cardul de pe Acasă), apoi lucrează din „Astăzi” sau din Training → „Alege secțiunile”. Verifică pe telefonul real și spune ce nu merge.
2. **Publicare:** proprietarul a confirmat (2026-12-02) că GitHub Pages servește din `main` / `(root)`; orice push pe `main` ajunge pe site. `gh-pages` nu a fost modificată. Site-ul nu a putut fi deschis din sesiune (rețea blocată), deci verificarea live o face proprietarul.
3. **Conținut, sesiunea următoare:** citirea cărților cumpărate și ghiduri cu trimitere la capitole; materialele din Drive; diagnostic pentru modulele care nu au; maparea pe planul anual. La orice schimbare de conținut se crește versiunea volumului.
4. Comenzi: `npm run build:library`, `npm run check`, `npm test`, `npm run test:py`, `npm run test:e2e`.

## F8 — instalare dintr-un pas, sesiuni continue, antrenament pe secțiuni (rezumat)

| Livrabil | Fișier | Ce face |
|---|---|---|
| Biblioteca publicată cu aplicația | `content/library/packs/` (generat de `build-library.mjs`) | Cele 5 volume + `index.json` (versiune, amprentă). Constructorul se oprește dacă conținutul se schimbă fără creșterea versiunii |
| Instalare dintr-un pas | `train-ui.js` (`bundleCard`), `app.js` (`installBundle`) | Card pe Acasă, Astăzi, Bibliotecă și Setări: spune ce instalezi, cere numele, aplică aprobarea pentru uz personal, revalidează și instalează prin importatorul existent; apoi deschide „Astăzi”. Detectează versiuni noi |
| Sesiunea de azi continuă | `today-ui.js`, `app.js` (`lesson/<id>/sesiune`) | Lecția se deschide în modul sesiune; „Marchează ca parcursă și continuă sesiunea” te întoarce automat la următoarea activitate. Orice activitate se poate sări și relua. Rezumatul final: activități, corecte, acuratețe, pe volume, progres total (lecții, exerciții, competențe stăpânite) |
| Antrenament pe secțiuni | `train-ui.js`, `learn.js` (`sectionItems`, `seriesSummary`) | Bifezi volume/capitole, alegi tipul (toate, neîncercate, greșite, transfer, scrise) și numărul (10–50). Un exercițiu pe ecran, trecere la următorul după feedback, „Sari peste”, „Oprește”; rezultat pe secțiuni; „Repetă greșelile”. Se reia după închiderea aplicației |
| Modurile vechi de antrenament | `learn-ui.js` | Greșeli, transfer, mixt, capitol, competență rulează la fel, pe rând, cu rezultat la final |
| Progres pe secțiuni | `learn.js` (`sectionProgress`), ecranul Progres | Pe volum și capitol: lecții parcurse, exerciții încercate, corecte; calculat din răspunsurile salvate |
| Registrul complet de surse | `learn-ui.js` (Bibliotecă) | Toate cele 152 de surse, grupate după statut (folosite, verificate dar nefolosite, din Drive neprelucrate) |
| Offline | `sw.js` | Cache `v9` (inclusiv `train-ui.js` și registrul de surse) |

Preferințele de dispozitiv (seria în curs, activitățile sărite azi, ultima alegere de secțiuni, numele) stau în `localStorage` (`learningapp.prefs.v1`). Pierderea lor nu pierde progres: răspunsurile sunt în baza de progres și în backup.

**Executat (2026-12-02):** `npm run check` OK; `npm test` 350/350; `npm run test:py` 23/23; `npm run test:e2e` complet (D1, F2 14/14, F3B 10/10, F3C 9/9, F4 7/7, F7 8/8, **F8 8/8**), Chromium cu telefon emulat (Pixel 7).

**Limitări F8:** trecerea la exercițiul următor se face cu butonul de după feedback (nu automat, ca să poți citi explicația); preferințele de dispozitiv nu intră în backup; aprobarea instalează toate volumele odată (nu pe rând); neverificat pe telefon real; nu este „gata pentru producție”.

## F7 — biblioteca de conținut (rezumat)

Detalii complete, cifre și lista de achiziție: **`LIBRARY.md`**. Raportul de porți: `QUALITY_GATES.md` (secțiunea F7).

| Livrabil | Fișier | Ce face |
|---|---|---|
| Registrul de surse | `content/library/src/books.mjs`, `papers.mjs`, `drive.mjs` → `content/library/sources-master.json` | 152 de surse: 36 de cărți (ediție, editură, ISBN verificate prin căutare web), 82 de lucrări (DOI verificat în OpenAlex), 34 de lucrări din Drive (75 de înregistrări deduplicate, 5 ghiduri AI respinse) |
| Conținutul | `content/library/src/vol1…vol5/` | 5 volume, 35 de module (5 capitole editoriale + ghiduri pe volum; Articulation are 5 module), 97 de lecții (36 ghiduri de carte), 317 exerciții, 127 de afirmații cu sursă și limită, 51 de concepte, 57 de fișe, 15 termeni de vocabular, 16 rubrici, 5 simulări, 5 misiuni |
| Constructorul | `tools/content/build-library.mjs` (`npm run build:library`) | Construiește pachetele private în `content/build/` (exclus din git), le validează și scrie registrul și `manifest.json` |
| Aprobarea proprietarului | `owner-review.js`, cardul din Setări (`learn-ui.js`) | Pachetul „în lucru” nu intră în bibliotecă fără nume și frază exactă; aprobarea adaugă recenzia proprietarului pe fiecare element și revalidează în modul catalog; valabilă doar pentru uz personal |
| Bibliotecă pe volume | `learn-ui.js`, `app.js` | Volume → capitole → lecții (✓ parcurs, 🔒 blocat), recapitulare și diagnostic pe capitol, lista cărților cu statutul lecturii, lucrările consultate |
| Ghiduri de carte | lecții cu `guideFor` | Banner „GHID DE CARTE”, avertismentul că nu e rezumatul cărții, salvarea unei secțiuni ca fișă personală (fără dubluri) |
| Antrenament | `learn.js`, `learn-ui.js` | Greșelile mele, transfer, mixt (alternează capitolele), pe capitol, pe competență, vocabular activ; fără puncte, clasamente sau serii |
| Articulation Training | ecranul `#articulation` | Exercițiul zilei (scris), traseul în 5 etape, comparare cu exemple bune și slabe, autoevaluare pe rubrică, istoricul cu prima și ultima variantă; fără microfon și fără evaluator automat al sensului |
| Căutare globală | `#search` | Volume, capitole, lecții, ghiduri, concepte, vocabular, surse, exerciții; fără diacritice |
| Offline | `sw.js` | Cache `v8` cu modulele noi |

**Executat (2026-12-02):**
- `npm run build:library`: 5/5 pachete valide (mod „în lucru”), 0 erori.
- `node tools/content/validate.mjs` pe fiecare pachet: valid în modul „în lucru”; după aprobarea proprietarului (copie de test): valid în modul „catalog”. Controlul negativ: pachetul neaprobat este respins în catalog (756 de erori la Volumul I).
- `ro_lint.py` pe cele 5 pachete: 0 erori.
- Audit de dovezi (G3, `evidence-auditor`): 34 de afirmații cu cifre + 15 aleatoare, rezumatele recitite în OpenAlex; 5 formulări corectate. **Audit AI, nu recenzie independentă.**
- `npm run check`: OK. `npm test`: **346/346**. `npm run test:py`: 23/23.
- `npm run test:e2e`: D1 + F2 (14/14) + F3B (10/10) + F3C (9/9) + F4 (7/7) + **F7 (8/8)**, Chromium cu telefon emulat (Pixel 7).

**Limitări F7:**
1. **Nicio carte citită integral.** Ghidurile se bazează pe descrierea editorului și pe cercetarea din domeniu și spun asta explicit. Au 3–6 secțiuni, nu cele 10 cerute: secțiunile care cer conținutul cărții se adaugă doar după lectură.
2. **64 de lucrări consultate doar prin rezumat**; un singur articol prin text integral (Weinstein și colab., 2018).
3. **Auditul este făcut de un model AI** și nu este independent; pentru publicare e nevoie de un expert uman.
4. **Materialele din Drive nu au fost prelucrate** (multe sunt video sau texte clasice inaccesibile din mediul de lucru).
5. **Rețeaua sesiunii** a blocat paginile editurilor, Crossref și Open Library; datele cărților vin din rezumatele căutării web.
6. **Colecțiile** sunt limitate la marcaje și fișe de idei; nu există colecții cu nume sau evidențiere în text.
7. **Deblocarea strictă pe capitole:** capitolele avansate rămân blocate până la stăpânirea celor anterioare (regula F4).
8. **Neverificat pe telefon real.** Nu este „gata pentru producție”.

> **F2–F4 și F7 sunt în `main`.** F4 (motorul pedagogic) este implementată și testată automat. Nu este declarată terminată până la verificarea pe un telefon Android real și calibrarea pragurilor pe date reale. Secțiunile F3B și F3C de mai jos sunt istorice.

Ultima actualizare: 2026-12-02 · Faza curentă: **G (reorganizare UX, lecții ghidate, acces unificat, Volumul VI) integrată în `main` și publicată; verificarea pe telefon real în așteptare** · Ramura de lucru: `main` (decizia proprietarului: commit direct, fără PR)

## F4 — motorul pedagogic (rezumat)

Fluxul complet funcționează în aplicație:
1. utilizatorul deschide **Astăzi**;
2. primește o sesiune compusă din activitatea reală;
3. rezolvă activitățile, iar încercările se salvează, legate de revizii;
4. programarea recapitulărilor se recalculează din încercări;
5. stăpânirea pe competențe se calculează din dovezi;
6. modulele se deblochează după prerechizite;
7. ecranul arată ce urmează și un rezumat la final.

| Livrabil | Fișier | Ce face |
|---|---|---|
| Repetare spațiată | `scheduler.js` | Program recalculat din încercări (nestocat). Ease 2,3 (minim 1,3), eșec → 1 zi, reînvățare de la 4 eșecuri, plafon 180 de zile. Răspunsurile dinainte de scadență nu cresc intervalul. Maximum 20 de recapitulări pe zi, cele mai vechi primele, restul amânate. Competențele alternează. |
| Stăpânire și deblocare | `mastery.js` | Ponderi 0,5 / 1,5 / 2 / 1, înjumătățire la 30 de zile, regula anti-umflare (o dovadă pe item pe zi, cel mult 3 zile pe item), autoevaluări plafonate la 25%. Stări: „Dovezi insuficiente”, „În curs”, „Stăpânit”, „Consolidat”, cu explicația calculului. Deblocare pe stăpânirea prerechizitelor; cicluri și module lipsă explicate. |
| Sesiunea zilnică | `session.js` | Ordinea recapitulări → nou → aplicare → elocvență → misiune. Maximum 8 itemi noi pe zi. Planul salvat permite reluarea exactă; rezultatele se citesc din încercări. O sesiune mai scurtă decât durata aleasă este explicată, fără umplutură. |
| Diagnostic pe module | `diagnostic.js` | Doar `diagnosticItemIds` aprobați și evaluați automat. Fără feedback până la raport. Raportul separă competențele cu și fără dovezi suficiente și recomandă lecții de recuperare. Diagnosticul nu deblochează module și nu sare peste conținut. |
| Ecrane | `today-ui.js`, `app.js`, `exercise-ui.js` | „Astăzi” (următoarea activitate, motivul, competența, timpul estimat, progres, plan, rezumat), `#diagnostic/<modul>`, modulele blocate în Bibliotecă și Progres, stăpânirea în Progres. |
| Date | `core.js`, `store.js`, `backup.js` | Progres **v3**: `diagnostics[]` și `dailyPlan` (migrare 2→3 strict aditivă, verificată prin recitire, cu instantaneu și recuperare la eșec). Backupurile F2 și F3C se restaurează fără pierderi. |
| Offline | `sw.js` | Cache `v7` cu toate modulele F4; testat cu rețeaua oprită. |

Formulele și diferențele față de arhitectura inițială: `CURRICULUM_ARCHITECTURE.md` §4.8. Formatul datelor: `DATA_CONTRACT.md` §12.

**Executat (2026-12-02):**
- `npm run check`: OK.
- `npm test`: **328/328** (55 de teste noi F4).
- `npm run test:py`: 23/23.
- `npm run validate`: fără argument afișează utilizarea și iese cu codul 2. Pe fixture-ul F4 (mod catalog) și pe fixture-ul minim (mod authoring): VALID.
- `npm run test:e2e`: D1 + F2 + F3B + F3C + **F4 (7/7)**, în Chromium cu ecran de telefon emulat (Pixel 7).
- Pe codul de dinainte de F4, cele 7 scenarii F4 eșuează toate, deci testele detectează lipsa funcțiilor.
- Verificare prin mutație (manuală): regulile principale ale motorului au fost stricate pe rând, iar testele au prins fiecare modificare.

**Limitări F4 (rămase):**
1. **Neverificat pe Android/iOS reale.** Testele de browser emulează telefonul.
2. **Pragurile sunt euristici necalibrate** (ponderi, praguri, 24 h, 14 zile, 25%). Calibrarea cere date reale.
3. **Încrederea înainte de răspuns nu este colectată.** Bonusul de ease pentru încredere mare nu există, iar aplicația nu inventează valori.
4. **Trecerea accelerată pe baza diagnosticului, evaluarea de modul la ≥ 2 zile și recapitularea trimestrială nu sunt implementate.** Diagnosticul doar recomandă.
5. **Stăpânirea cere conținut potrivit:** fără un item de transfer evaluat automat, o competență nu poate fi confirmată, iar aplicația explică asta. La data F4, biblioteca reală era goală; conținutul a venit în F7.
6. Lecțiile v1 (format vechi) și fișele intră în sesiune doar ca fișe scadente; lecțiile v1 nu au itemi cu revizii, deci nu produc dovezi de stăpânire.
7. Recalculul are loc la fiecare afișare. Este testat rapid pe 2000–3000 de itemi și 20 000–30 000 de încercări (Node); pe telefon va fi mai lent.
8. Backupurile noi (progres v3) sunt refuzate de versiunile mai vechi ale aplicației cu mesajul „versiune mai nouă”.

**Nu am modificat** `gh-pages`, setările GitHub Pages sau datele utilizatorului. Migrarea 2→3 rulează local, pe dispozitiv, la prima deschidere, și doar adaugă câmpuri goale.

## Integrare (istoric, după F3C)

- Ramura `main` conține codul F2, F3A, F3B și F3C. Verificarea din repository confirmă modulele F3C în `app.js`, testele F3B/F3C în `package.json` și implementarea progresului v2.
- Ramura `gh-pages` și setarea GitHub Pages nu au fost modificate de această integrare. Setarea reală de publicare nu a putut fi verificată prin API.
- Testele de browser raportate în secțiunile de mai jos folosesc Chromium cu viewport de telefon emulat; nu înlocuiesc verificarea pe Android/iOS reale.
- Datele personale locale nu sunt modificate de schimbările de cod. Migrarea F3C este descrisă în secțiunea de mai jos.

## Ce s-a livrat în F3B

| # | Obiectiv | Realizare | Dovadă |
|---|---|---|---|
| 1 | Același validator în importator | `library.js` apelează `validatePack(…, {mode:'catalog'})` din `tools/content/contract.mjs`; `core.js` folosește regulile comune de text/URL din `integrity.mjs`. Un test verifică lipsa unei implementări paralele | `library.test.js` |
| 2 | Doar pachete conforme în catalog | `authoring`, incomplete, referințe sau tipuri invalide, recenzii expirate, verdict G3 blocant, HTML, caractere ascunse: respinse cu mesaj și cale | `library.test.js`, e2e |
| 3 | Import atomic | validare → plan (fără scriere) → o singură tranzacție (`v2:library` + `v2:library.previous`), verificare `revision` (două file), recitire; eroare de cotă/abort/commit lasă totul neatins | `library.test.js`, e2e (cotă simulată în browser) |
| 4 | Fără pierdere de informație | pachetul se stochează **verbatim**; interfața folosește o proiecție separată (`catalog-view.js`); tipurile de itemi nerandate, simulările, misiunile și rubricile se păstrează și sunt numărate | `library.test.js`, e2e (comparație JSON) |
| 5 | Compatibilitate v1 | catalogul v1 se importă ca înainte, dar este marcat „neverificat academic”, cu validare întărită; identificatori v1/v2 nu se pot ciocni | `library.test.js`, `import-security.test.js`, e2e |
| 6 | Progres la actualizare | progresul nu se rescrie; ids retrase se citesc ca înlocuitorul (`progress-alias.js`); reguli de actualizare (versiune, `rev`, dispariții, reîntoarceri, înlocuitor schimbat) | `library.test.js`, e2e |
| 7 | Securitate importator | URL doar https fără credențiale; caractere de control/BiDi/invizibile respinse în orice șir; chei `__proto__`; CSP în `index.html`; injecția de script blocată (verificat în Chromium) | `import-security.test.js`, e2e |
| 8 | `main` vs `gh-pages` | vezi secțiunea de mai jos | `published.test.js`, e2e |
| 9 | Backup complet | `backupVersion: 2` (progres + bibliotecă v2 + catalog v1 + înregistrări publicate); F2 rămâne compatibil; restaurare cu rollback al bibliotecii dacă progresul eșuează | `full-backup.test.js`, e2e |
| 10 | Offline | validarea și importul nu folosesc rețea; modulele noi și validatorul sunt în cache-ul SW (v4); import și restaurare verificate cu rețeaua oprită | e2e |

### `main` față de `gh-pages` (constatări)

- `gh-pages` (cache `v11`, 41 de fișiere diferite) este o **linie separată de dezvoltare**: ecrane pentru plan de studiu, practică, fișe personale, simulări, note și semne de carte. Ghidul din acea ramură spune că Pages se publică de acolo (`Settings → Pages → gh-pages`). **Nu am putut verifica setarea reală din GitHub** (API-ul Pages nu este accesibil din sesiune); presupun că versiunea publicată este `gh-pages`.
- Acea ramură nu are `manifest.webmanifest` și nici iconițele PNG (instalarea ca aplicație diferă) și nu are CSP.
- **Defect găsit:** acea versiune ține progresul în `learningapp.library.v1` / `packs` / cheile `state` și `learning` și șterge copia din localStorage după prima rulare. Codul F2 nu citea acea bază, deci după schimbarea sursei Pages către acest cod progresul ar fi fost **invizibil** (nu șters). În plus, obiectivul de 10 minute al acelei versiuni nu trece de `validateState` din F2.
- **Remediere:** `published.js` citește (doar citire) acele înregistrări și le oferă ca sursă veche; obiectivul 10 devine 15; câmpurile fără ecran încă (note, semne de carte, misiuni, simulări, teme, fișe personale) rămân în înregistrările originale, nemodificate, și intră în backupul complet. Utilizatorul este anunțat.
- **Nu am schimbat sursa Pages și nu am publicat nimic.** (Istoric: funcțiile din `gh-pages` — plan de studiu, simulări, note, marcaje, misiuni, fișe personale — au fost preluate ulterior în F3C.)

## Teste (executate pe starea livrată)

Vezi `docs/TEST_STRATEGY.md`. `npm run check`, `npm test`, `npm run test:py`, `npm run test:e2e` (regresia D1 + F2 + F3B). **Verificare prin mutație (manuală):** reguli stricate pe rând; vezi raportul din PR. Browser: Chromium cu viewport emulat de telefon, nu dispozitive reale.

## Limitări rămase (F3B — istoric; 1, 2 și 7 au fost rezolvate în F3C)

1. **Interfața afișează doar ce randa înainte:** segmente text, întrebări cu răspuns unic, fișe. Itemii de alte tipuri (rewrite, open-response, ordering…), simulările, misiunile și rubricile sunt **stocate și păstrate**, dar nu au ecrane (F4 sau un pas ulterior). Lecția cu zero întrebări randabile poate fi bifată fără întrebări.
2. **Progresul nu înregistrează încercările pe itemi și nici `rev`-ul parcurs.** Migrarea `data.version` 1→2 pentru încercări nu s-a făcut: nu există încă consumator (motorul pedagogic). Rămâne la F4.
3. **Validarea la citire** respinge biblioteca dacă un pachet stocat nu mai trece de un validator mai strict într-o versiune viitoare a aplicației; ar cere un migrator de bibliotecă.
4. **Recenziile rămân declarative și nesemnate** (limitarea 1 din F3A): aplicația verifică că pachetul respectă procesul, nu că recenzenții există sau au dreptate. Un pachet fals-aprobat pe care proprietarul îl importă este acceptat.
5. **CSP prin `<meta>`:** fără `frame-ancestors`, `report-uri` sau antete (GitHub Pages nu permite antete). Protecția la încadrare în alt site nu este asigurată.
6. **O singură dată de referință** (ceasul telefonului) pentru „nu în viitor”; la citire se folosește data importului.
7. **Date din versiunea publicată:** doar jurnalul, sesiunile, lecțiile, recapitulările, tema și obiectivul sunt mapate; restul este păstrat, nu afișat. Nu am testat cu date reale ale proprietarului, ci cu date sintetice generate cu codul acelei ramuri.
8. **Cota IndexedDB** este simulată (injectare de erori), nu o cotă reală de dispozitiv. Neverificat pe Android/iOS reale; testul F2 pe telefon încă neconfirmat de proprietar.
9. **Backup complet mare:** biblioteca se serializează în același fișier; limita rămâne 20 MB. Un backup peste limită este refuzat la restaurare (exportă doar progresul).
10. **Concurență:** două file care importă simultan sunt protejate de `revision`; a doua este refuzată cu mesaj, nu reîncercată automat.

## Punctul de reluare după F3B (istoric)

**F4 (motorul pedagogic) sau un pas intermediar „F3C”** (decide proprietarul): randarea tuturor tipurilor de itemi și persistența încercărilor (cu migrarea `data.version` 1→2), peste biblioteca v2 deja importabilă. Înainte de F4:

1. Proprietarul integrează #12, apoi #13, apoi PR-ul F3B (doar proprietarul face merge). Dacă se integrează în altă ordine, rebazează.
2. Decizia despre `gh-pages`: dacă site-ul rămâne pe acea linie, F2/F3A/F3B nu sunt publicate; dacă Pages trece pe acest cod, se aplică migrarea din `published.js` (testată cu date sintetice).
3. Test pe telefon: reflecție, backup complet, restaurare, import de pachet de test, redeschidere, mod avion.

## Ce aștepta decizia proprietarului după F3B (istoric)

- Revizuirea și integrarea PR-urilor #12, #13 și F3B, în ordine.
- Care ramură este sursa reală Pages și dacă funcțiile din `gh-pages` (plan de studiu, simulări, note) se reiau peste noua bază.
- **Test pe telefon pentru F2/F3B**: încă neconfirmat.
- Decizia despre recenzia de drepturi pentru orice distribuție comercială (rol `legal` sau `external-expert`).
- Alegerea modulului pilot pentru F7 (recomandare: „Învățare eficientă și metacogniție”).

## F3C — progres (actualizat după fiecare componentă)

- [x] **1. Stare v2 + migrare 1→2** (`core.js`, `store.js`, `published.js`): `attempts`, `simulationRuns`, `completed[].rev`, plus preluarea completă a datelor din `gh-pages` (note, semne de carte, misiuni, simulări, teme, fișe personale, date vechi de recapitulare). Migrarea e aditivă, cu instantaneu `pre-migration`; testată cu eșec de scriere. Backupurile F2 (progres v1) se citesc și se ridică la v2. Teste: `state-v2.test.js`, `published.test.js`.
- [x] **2. Motor de exerciții și progres pedagogic** (`exercises.js`, `pedagogy.js`, proiecția `index` din `catalog-view.js`): evaluare automată pentru `single-choice`, `multi-choice`, `error-spotting`, `ordering`, `matching`, `cloze`; `rewrite` și `open-response` **doar prin autoevaluare cu rubrică** (nu se evaluează niciodată automat); simulări ramificate cu reluare; cele șase noțiuni derivate distinct (parcursă / încercat / corect / promovată / retenție / competență exersată), cu încercările la revizii vechi excluse din promovare. Teste: `exercises.test.js` (12), `pedagogy.test.js` (12); mutații: 24 prinse, 0 supraviețuitori reali (un tipar nepotrivit). **Notă despre schemă:** contractul v2 nu definește tipuri separate pentru «analiza conversațiilor», «compararea strategiilor» sau «studii de caz»; ele se exprimă prin tipurile existente (de ex. `open-response` sau `multi-choice` cu un scenariu în enunț) și prin simulări; nu am inventat tipuri.
- [x] **3. Interfețe, plan, practică, notițe, fișe** (`exercise-ui.js`, `studyplan.js`, `app.js`): toate cele 8 tipuri de exerciții în browser (verificare, feedback pe variante, încercare repetată); autoevaluare ghidată pe rubrică cu exemple (fără evaluare semantică); simulări salvate la fiecare pas și reluate; misiuni cu limite de siguranță; plan de studiu (următoarea lecție, marcaje, săptămână); notițe și marcaje pe lecție; fișe personale în recapitularea spațiată; ecran „Practică”; „Progres pedagogic” cu cele șase noțiuni; cache SW `v6`. Teste: `phase3c.e2e.cjs` (8) + suita completă.

## F3C — rezumat final

**Executat pe starea livrată:** `npm run check` OK · `npm test` **273/273** (36 noi față de F3B) · `npm run test:py` 23/23 · `npm run test:e2e`: D1 + 14 (F2) + 10 (F3B) + **8 (F3C)** în Chromium emulat (nu telefoane reale), toate trecute. Pe codul F3B, 7 din 8 scenarii F3C eșuează.

**Lanț PR:** #12 (F2) → #13 (F3A) → #14 (F3B) → F3C. Se integrează în această ordine, doar de proprietar.

**Limitări F3C**
1. **Fără evaluare semantică:** răspunsurile deschise și reformulările sunt evaluate doar prin autoevaluare pe rubrică; scorul reflectă judecata utilizatorului. Nu există evaluator real (uman sau extern) în aplicație.
2. **Tipuri din schema reală:** contractul v2 nu definește «analiza conversațiilor», «compararea strategiilor» sau «studiul de caz» ca tipuri; nu au fost inventate. Se pot exprima prin `open-response`, `multi-choice` sau simulări, în conținut (F7).
3. **Pragurile pedagogice** (≥ 2 itemi automați, `masteryThreshold` al modulului, 24 h pentru retenție) sunt alegeri conservatoare ale aplicației, nu dovezi de stăpânire; ajustarea lor și planificarea recapitulărilor la nivel de item aparțin motorului pedagogic (F4).
4. **Legacy:** lecțiile v1 păstrează testul vechi, nesalvat ca încercări (nu au `rev` și itemi cu identificatori).
5. **Date din `gh-pages`:** simulările vechi (scoruri pe cheile acelei versiuni) și `legacyLearning` sunt păstrate și incluse în backup, dar nu au ecran; misiunile, notițele, marcajele, planul și fișele personale sunt funcționale. Verificat doar cu date sintetice generate cu codul acelei ramuri; nu am schimbat sursa Pages.
6. **Progres vechi fără `rev`:** `completed[].rev` lipsește la lecțiile parcurse înainte de F3C; pentru ele nu se afirmă că lecția a fost revizuită.
7. **Backupurile noi (progres v2) nu se pot citi în F2** (mesaj «versiune mai nouă»); backupurile F2 se restaurează în aplicația nouă.
8. Neverificat pe Android/iOS reale; testul pe telefon rămâne neconfirmat; mărimea stării crește cu încercările (limita 50 000 de încercări, 20 MB la backup).
9. Navigarea exercițiilor: fiecare item are acțiunea „Următorul exercițiu” după salvarea încercării; ultimul item duce la starea lecției. După marcarea lecției ca parcursă, apare acțiunea către următoarea lecție sau către plan.

## Punctul de reluare după F3C (istoric)

F3C a fost integrată în `main`; F4 a urmat (vezi rezumatul F4 de la început).

## Punctul exact de reluare (actual)

1. **Test pe telefon Android real**, cu un pachet sintetic de test. Pașii:
   - importă pachetul;
   - deschide Astăzi;
   - parcurge lecția și exercițiile;
   - fă diagnosticul unui modul;
   - închide aplicația la jumătatea sesiunii și redeschide-o;
   - activează modul avion;
   - exportă un backup complet și restaurează-l.
2. Apoi **F5** (elocvență și simulări) sau **F7** (primul modul pilot de conținut). Decide proprietarul. Fără conținut real, F4 nu poate fi calibrată.
3. Opțional, înainte de calibrare: colectarea încrederii înainte de răspuns (o modificare de interfață, cu teste), dacă proprietarul o dorește.
