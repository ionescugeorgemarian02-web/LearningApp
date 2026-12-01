# Starea proiectului

> **F3C implementat și verificat** (ramura `claude/phase3c-exercises`, PR draft dependent de F3B/PR #14). Rezultate și limitări în secțiunea „F3C — rezumat final” de la sfârșit.

Ultima actualizare: 2026-12-02 · Faza curentă: **F3B încheiată (contractul v2 în aplicație), în revizuire** · Ramura: `claude/phase3b-integration`

## Lanțul de PR-uri (de integrat în ordine; doar proprietarul face merge)

| PR | Conținut | Stare |
|---|---|---|
| #11 (F1) | audit, arhitectură, standarde | integrat în `main` |
| #12 (F2) | siguranța datelor | draft, neintegrat |
| #13 (F3A) | validator academic, contract v2 | draft, bazat pe ramura F2 |
| F3B (acest PR) | importator v2, backup complet, migrare din versiunea publicată, CSP | draft, **bazat pe ramura F3A** (`claude/phase3a-contract-hardening`): depinde de #13 și, prin el, de #12 |

Dacă un PR dependent se integrează înaintea celui pe care se sprijină, ramura următoare se rebazează pe `main`. F3B atinge fișiere noi și `app.js`, `core.js`, `backup.js`, `safety-ui.js`, `sw.js`, `index.html`, `package.json`; F3A nu le modifică (doar `tools/`, `tests/`, skilluri, documentație), deci conflictele așteptate sunt în documentație.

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
- **Nu am schimbat sursa Pages și nu am publicat nimic.** `main` și `gh-pages` rămân neintegrate; funcțiile din `gh-pages` (plan de studiu, simulări etc.) nu sunt preluate: decizia este a proprietarului.

## Teste (executate pe starea livrată)

Vezi `docs/TEST_STRATEGY.md`. `npm run check`, `npm test`, `npm run test:py`, `npm run test:e2e` (regresia D1 + F2 + F3B). **Verificare prin mutație (manuală):** reguli stricate pe rând; vezi raportul din PR. Browser: Chromium cu viewport emulat de telefon, nu dispozitive reale.

## Limitări rămase (F3B)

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

## Punctul exact de reluare

**F4 (motorul pedagogic) sau un pas intermediar „F3C”** (decide proprietarul): randarea tuturor tipurilor de itemi și persistența încercărilor (cu migrarea `data.version` 1→2), peste biblioteca v2 deja importabilă. Înainte de F4:

1. Proprietarul integrează #12, apoi #13, apoi PR-ul F3B (doar proprietarul face merge). Dacă se integrează în altă ordine, rebazează.
2. Decizia despre `gh-pages`: dacă site-ul rămâne pe acea linie, F2/F3A/F3B nu sunt publicate; dacă Pages trece pe acest cod, se aplică migrarea din `published.js` (testată cu date sintetice).
3. Test pe telefon: reflecție, backup complet, restaurare, import de pachet de test, redeschidere, mod avion.

## Ce așteaptă decizia proprietarului

- Revizuirea și integrarea PR-urilor #12, #13 și F3B, în ordine.
- Care ramură este sursa reală Pages și dacă funcțiile din `gh-pages` (plan de studiu, simulări, note) se reiau peste noua bază.
- **Test pe telefon pentru F2/F3B**: încă neconfirmat.
- Decizia despre recenzia de drepturi pentru orice distribuție comercială (rol `legal` sau `external-expert`).
- Alegerea modulului pilot pentru F7 (recomandare: „Învățare eficientă și metacogniție”).

## F3C — progres (actualizat după fiecare componentă)

- [x] **1. Stare v2 + migrare 1→2** (`core.js`, `store.js`, `published.js`): `attempts`, `simulationRuns`, `completed[].rev`, plus preluarea completă a datelor din `gh-pages` (note, semne de carte, misiuni, simulări, teme, fișe personale, date vechi de recapitulare). Migrarea e aditivă, cu instantaneu `pre-migration`; testată cu eșec de scriere. Backupurile F2 (progres v1) se citesc și se ridică la v2. Teste: `state-v2.test.js`, `published.test.js`.
- [x] **2. Motor de exerciții și progres pedagogic** (`exercises.js`, `pedagogy.js`, proiecția `index` din `catalog-view.js`): evaluare automată pentru `single-choice`, `multi-choice`, `error-spotting`, `ordering`, `matching`, `cloze`; `rewrite` și `open-response` **doar prin autoevaluare cu rubrică** (nu se evaluează niciodată automat); simulări ramificate cu reluare; cele șase noțiuni derivate distinct (parcursă / încercat / corect / promovată / retenție / competență exersată), cu încercările la revizii vechi excluse din promovare. Teste: `exercises.test.js` (12), `pedagogy.test.js` (12); mutații: 24 prinse, 0 supraviețuitori reali (un tipar nepotrivit). **Notă despre schemă:** contractul v2 nu definește tipuri separate pentru «analiza conversațiilor», «compararea strategiilor» sau «studii de caz»; ele se exprimă prin tipurile existente (de ex. `open-response` sau `multi-choice` cu un scenariu în enunț) și prin simulări; nu am inventat tipuri.
- [x] **3. Interfețe, plan, practică, notițe, fișe** (`exercise-ui.js`, `studyplan.js`, `app.js`): toate cele 8 tipuri de exerciții în browser (verificare, feedback pe variante, încercare repetată); autoevaluare ghidată pe rubrică cu exemple (fără evaluare semantică); simulări salvate la fiecare pas și reluate; misiuni cu limite de siguranță; plan de studiu (următoarea lecție, marcaje, săptămână); notițe și marcaje pe lecție; fișe personale în recapitularea spațiată; ecran „Practică”; „Progres pedagogic” cu cele șase noțiuni; cache SW `v5`. Teste: `phase3c.e2e.cjs` (8) + suita completă.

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
9. Navigarea: Plan, Practică și Fișele mele sunt accesibile din Acasă, Training și lecții, nu din bara principală (fără redesign, F6).

## Punctul exact de reluare

Decizia proprietarului: integrarea lanțului de PR-uri (#12 → #13 → #14 → F3C) și testul pe telefon (reflecție, import pachet de test, exerciții, simulare întreruptă și reluată, backup complet, restaurare, mod avion). Apoi **F4 (motorul pedagogic)**: planificare, deblocare pe stăpânire, ecranul «Astăzi», pe baza stării v2 deja înregistrate. F4 **nu a fost început**.
