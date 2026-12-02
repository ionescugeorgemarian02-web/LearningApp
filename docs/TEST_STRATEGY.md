# Strategia de testare

Principiu: **orice verificare care poate fi deterministă se face prin cod**, nu prin LLM. Fiecare raport de testare listează comenzile rulate și rezultatul. Un test neexecutat este raportat ca „NEEXECUTAT”.

## 1. Comenzi (rulează în Claude Code Cloud; nu necesită `npm install`)

| Comandă | Ce verifică | Stare la 2026-12-02 (după F7) |
|---|---|---|
| `npm run check` | Sintaxa JS a shell-ului | trecut |
| `npm test` | `core` (6) + `contract` (30) + `contract-integrity` (79) + `backup` (14) + `store` (41) + `catalog-store` (5) + `library` (32) + `published` (12) + `full-backup` (9) + `import-security` (10) + `state-v2` (11) + `exercises` (12) + `pedagogy` (12) + `state-v3` (8) + `scheduler` (12) + `mastery` (18, inclusiv deblocarea) + `session` (12) + `diagnostic` (5) + `owner-review` (8) + `learn` (15) + `access` (6) + `lesson-flow` (5) | 362/362 trecute |
| `npm run test:e2e` | Chromium real: regresia D1 (3 verificări) + 14 scenarii F2 + 10 scenarii F3B + 7 scenarii F4 (Astăzi cu bibliotecă goală, sesiune generată, încercare salvată și continuare, întrerupere și reluare, diagnostic fără feedback, deblocarea unui modul, offline) + 9 scenarii F3C (toate cele 8 tipuri de exerciții în browser, parcurgere vs. promovare, simulare întreruptă și reluată, actualizare de catalog, misiuni/notițe/plan/fișe, date `gh-pages`, migrare 1→2 de la F2 și offline, backup complet cu încercări) + 8 scenarii F7 (aprobarea proprietarului, volume și capitole, ghid de carte și idee salvată, antrenament, Articulation cu istoric, vocabular și căutare, Astăzi cu conținut real, offline) + 8 scenarii F8 (instalare dintr-un pas, revenire din lecție, activitate sărită, serie pe secțiuni cu reluare, moduri pe rând, progres și registru, offline) + 8 scenarii G (cinci destinații și aliasuri, lecția ghidată cu înapoi și reluare, acces unificat, diagnostic → Evaluări, Antrenament fără duplicări, desktop 1280 px) | 3 verificări D1 + 64 de scenarii (14 + 10 + 9 + 7 + 8 + 8 + 8) |
| `python3 -I -m unittest discover -s tests -p 'test_*.py'` | auditul bazei vechi (6) + `ro_lint` (6) + `doi_check` (11) | 23/23 trecute |
| `node tools/content/validate.mjs <pack>` | validarea unui pachet de conținut | folosit pe fixture și pe cele 5 pachete ale bibliotecii (ambele moduri) |
| `npm run build:library` | construiește cele 5 pachete în `content/build/` și registrul de surse; oprește la orice eroare de validare | 5/5 valide |
| `tools/package-skills.sh <out> <skill-creator-dir>` | împachetarea skillurilor | 7 arhive create |

## 2. Niveluri

| Nivel | Ce acoperă | Unelte | Când |
|---|---|---|---|
| Unitar | Validator, planificator, stăpânire, migrări, backup (hash), compunerea sesiunii | `node:test` | La fiecare commit |
| Contract | Fixture minim valid + câte un test negativ pentru fiecare regulă | `node:test`, fixture sintetic în `tests/fixtures/` | La fiecare schimbare de contract |
| Date | Validarea fiecărui pachet înainte de import sau publicare | `validate.mjs`, `ro_lint.py` | Înainte de catalog |
| Integrare | IndexedDB (în browser): import atomic, carantină, restaurare | Playwright, pagini de test | Pentru schimbările de stocare |
| End-to-end | Sesiune completă, offline, mobil, accesibilitate | Playwright (Chromium preinstalat în mediul cloud), axe-core ca dependență doar de test | Înainte de fiecare PR de UI |
| Manual pe dispozitiv | Instalare PWA, backup pe iOS/Android, TalkBack/VoiceOver | Proprietarul, cu checklist | Înainte de publicare |

## 2.1 Teste de siguranță a datelor (F2)

- **Backend în memorie cu injecție de erori** (`tests/helpers/memory-backend.js`): scriere eșuată, cotă, abandonare la commit, concurență, indisponibil. Este o dublură: nu dovedește comportamentul IndexedDB real, de aceea scenariile esențiale rulează și în browser.
- **Verificare prin mutație:** 14 apărări din `store.js` au fost stricate pe rând; suita le-a prins pe toate 14. Rularea a fost manuală, nu este automatizată.
- **Browser:** `tests/e2e/phase2.e2e.cjs`. Rulat și pe versiunea veche (`APP_ROOT`): 9 din cele 12 teste de atunci au eșuat, deci pot detecta regresii. Cele 3 care au trecut descriu comportament existent (reflecții persistente, offline) sau pornesc oricum de la versiunea nouă.
- Playwright nu este dependență a repository-ului; rulează în mediul cloud unde este preinstalat.

## 2.2 Teste F3B (importator v2, backup complet, date publicate, securitate)

- **`library.test.js`:** import conform (pachetul stocat este identic cu cel importat), respingeri (authoring, referințe, tipuri, URL, BiDi, HTML, recenzie expirată, verdict G3), erori de stocare (cotă, abort, commit, indisponibil, concurență), reguli de actualizare, retrageri și alias-uri de progres, rollback, proiecție. Fiecare respingere verifică și că instantaneul stocării este neschimbat.
- **`published.test.js`:** date generate cu codul ramurii `gh-pages` (`tests/fixtures/published-gh-pages.json`, sintetice): mapare, citire doar-citire, migrare prin `ProgressStore`, prioritate F2, date ilizibile, eșec de scriere.
- **`full-backup.test.js`:** export/restaurare pe dispozitiv gol, compatibilitate F2, deteriorare, eșec la bibliotecă sau la progres (rollback al bibliotecii).
- **`import-security.test.js`:** URL, text ascuns, chei periculoase, CSP, absența `innerHTML`/`eval`, lista offline a SW.
- **Verificare prin mutație (manuală, nu automatizată):** 36 de reguli din `library.js`, `catalog-view.js`, `progress-alias.js`, `published.js`, `full-backup.js`, `backup.js`, `integrity.mjs`, `contract.mjs` și `core.js` au fost stricate pe rând; prima rulare a lăsat 7 supraviețuitori reali, pentru care s-au adăugat teste, și 2 tipare nepotrivite, corectate. La reluare 11 din 12 au fost prinse; supraviețuitorul rămas (`seen.has(cur)` în `libraryAliases`) este un mutant echivalent (ieșire timpurie; rezultatul este protejat de regula „nu urma o legătură intermediară”).
- **Browser:** `tests/e2e/phase3b.e2e.cjs` (IndexedDB și Service Worker reale; cota simulată prin înlocuirea `IDBObjectStore.put`).

## 2.3 Teste F3C (progres v2, exerciții, simulări, stare pedagogică)

- **`state-v2.test.js`:** migrare aditivă, plic v1 → v2 cu instantaneu `pre-migration`, eșec de scriere în migrare, copie `localStorage`, versiune mai nouă, backup F2.
- **`exercises.test.js`:** pachet cu **toate** tipurile de itemi, validat de contract; evaluare pozitivă și negativă pentru fiecare tip; autoevaluare; simulări cu reluare și detectarea parcurgerilor alterate.
- **`pedagogy.test.js`:** cele șase noțiuni sunt distincte; încercările la revizii vechi nu transferă promovarea.
- **Verificare prin mutație (manuală):** 24 de reguli din `exercises.js` și `pedagogy.js` stricate pe rând; 4 supraviețuitori reali la prima rulare au primit teste; la reluare toate prinse (un tipar nepotrivit).
- **Browser:** `tests/e2e/phase3c.e2e.cjs`. Rulat pe codul F3B (`APP_ROOT`): 7 din 8 scenarii eșuează.

## 2.4 Teste F7 (biblioteca, aprobarea proprietarului, antrenament)

- **`owner-review.test.js`:** pachetele construite sunt valide în modul „în lucru” și respinse la import direct; fiecare afirmație are un audit AI (rol „model”, niciodată independent) legat de amprentă; fără nume și frază exactă nu se aprobă nimic; aprobarea refuză pachetele publice sau invalide; aprobarea reușită dă un catalog valid cu recenzie umană pe fiecare element și păstrează auditul AI; orice modificare după aprobare invalidează recenzia; pachetul aprobat trece prin importatorul existent; rezumatul spune onest ce a fost citit.
- **`learn.test.js`:** pe pachetele reale aprobate: cele 5 volume + Articulation, cel puțin 100 de surse, 36 de cărți fiecare cu ghid și niciuna declarată citită integral; greșelile (doar ultima încercare la revizia curentă), transfer, capitol, competență, recapitulare mixtă (alternează capitolele); exercițiul zilei (scris, se rotește); istoricul păstrează prima și ultima variantă; căutarea fără diacritice; fișa de idee respectă limitele și nu se dublează.
- **Browser:** `tests/e2e/f7-library.e2e.cjs` (Pixel 7 emulat, IndexedDB și Service Worker reale): construiește pachetele din `content/library/src`, le importă prin interfață, verifică aprobarea, navigarea, salvarea încercărilor, istoricul scris, căutarea și funcționarea offline (cache `v8`).

## 2.5 Teste G (reorganizare)

- **`access.test.js`:** politica unică de acces pe biblioteca reală: lecție nouă blocată / începută deschisă; exerciții noi excluse, cele încercate păstrate; capitol neselectabil, apoi parțial după o încercare; diagnostic blocat / unul început se termină; materialele v1 nerestricționate.
- **`lesson-flow.test.js`:** fiecare segment și exercițiu apare o singură dată; ordinea vine din date; etapa reținută se limitează la lecția curentă; răspunsurile anterioare doar la revizia curentă; lecția următoare în volum.
- **`learn.test.js` (G):** niciun pachet privat publicat sau versionat; cerințele Volumului VI (18 lecții, 4–6 exerciții, transfer, alegere unică ≤ 60%, 8 tipuri, simulări și misiuni).
- **Browser:** `tests/e2e/g-redesign.e2e.cjs`; testele vechi folosesc `lesson/<id>/integral` acolo unde verifică stocarea, nu interfața lecției.

## 3. Cazuri obligatorii (de implementat odată cu codul)

1. Date de progres corupte → carantină + export brut, **fără suprascriere** (regresie D1). **Făcut în F2.**
2. Import invalid → nimic scris, catalogul anterior intact. **Făcut în F2.**
3. Import cu `retired → replacedBy` → evenimentele de progres mutate pe ID-ul nou.
4. Backup → restaurare; backup cu sumă de control greșită → respins. **Făcut în F2** (egalitatea datelor restaurate este verificată direct, nu printr-un hash separat).
5. Planificator: plafon zilnic respectat; alternare fără concepte consecutive identice; restanțele distribuite.
6. Stăpânire: fără dovezi de retenție și de transfer, competența nu devine „stăpânit”.
7. Simulare: toate căile duc la un final; efectele sunt aplicate corect.
8. Offline: reîncărcare fără rețea → sesiune completă.
9. Mobil: fără overflow orizontal la 360 px; ținte ≥ 44 px.
10. Securitate: payload HTML în orice câmp text → nicio injecție.

## 4. Limite cunoscute ale mediului

- Crossref și API-ul REST OpenAlex sunt blocate de politica de rețea a containerului (proxy 403). Verificarea surselor folosește conectorii MCP.
- Testele pe iOS/Android reale nu pot fi rulate în cloud. Emularea Playwright nu înlocuiește dispozitivul.
