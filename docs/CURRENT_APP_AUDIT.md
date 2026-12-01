# Auditul aplicației existente

Data: 2026-12-01 · Ramura auditată: `claude/wonderful-brown-4xhgtn` (identică cu `main` la commit `d0ac7ea`) · Auditor: Claude (model AI). Acesta nu este un audit de securitate independent.

## 0. Stare după Faza 2 (2026-12-01)

| ID | Stare | Dovadă |
|---|---|---|
| D1 | **Corectat** | Reprodus înainte de corecție (`tests/e2e/regression-d1.e2e.cjs`, commit `4cd618f`, eșuat). Acum: datele corupte merg în carantină, salvarea este blocată, originalul rămâne neatins și exportabil; 9 variante de corupere în `tests/store.test.js`, 2 scenarii în browser |
| D2 | **Corectat, cu limite** | `store.js` `requestPersistence()` după prima salvare și manual din Setări; refuzul și lipsa suportului sunt tratate. Nu garantează păstrarea datelor, iar textul din aplicație spune acest lucru |
| D3 | **Corectat** | Sondă pe versiunea veche: cu `localStorage` plin (~5,1 MB), salvarea eșua cu mesaj brut în engleză. Progresul este acum în IndexedDB; test permanent în `phase2.e2e.cjs`. Rămâne riscul amplificării scrierilor la stări foarte mari |
| D12 (parțial) | Parțial | Mesajele de eroare ale importurilor sunt integral în română; validatorul catalogului tot nu indică câmpul |
| D6, D7, D8, D9, D10, D11, D13, D14, D15 | **Nemodificate** | Nu fac parte din F2. D7 observat din nou: Service Worker-ul nou se activează abia după închiderea filelor |

Defecte noi observate în F2 și înregistrate pentru etapele următoare:

- **N1.** Înlocuirea catalogului importat nu păstrează o copie a celui vechi (doar confirmare). De rezolvat în F3 odată cu importatorul v2.
- **N2.** `validateState` elimină câmpurile necunoscute la citire. Compatibilitatea înainte este asigurată doar prin refuzul versiunilor mai noi, nu prin păstrarea câmpurilor.
- **N3.** O filă veche rămasă deschisă după actualizare poate scrie în cheia veche din `localStorage`; versiunea nouă o ignoră. Efect: acea modificare nu ajunge în noua stocare.

## 1. Ce s-a executat efectiv

| Verificare | Rezultat |
|---|---|
| Inventar complet (16 fișiere, ~38 KB cod) | citit integral: `app.js`, `core.js`, `storage.js`, `sw.js`, `index.html`, `styles.css`, manifest, teste |
| `npm run check` (sintaxă) | trecut |
| `npm test` (6 teste existente) | 6/6 trecute |
| Sonde suplimentare pe validator și planificator (scratchpad, fără modificarea codului) | 10 cazuri: validatorul respinge corect referințele lipsă, URL `javascript:`, două răspunsuri corecte |
| Test end-to-end Playwright, viewport Pixel 7 | încărcare, Service Worker activ, reîncărcare offline, import catalog, lecție, recapitulare: funcționale; 0 erori în consolă |
| Test XSS (payload `<img onerror>` în text de lecție) | 0 elemente injectate: randarea folosește `textContent` |
| Scenariu cu progres local corupt | **defect confirmat** (vezi D1) |
| Contrast WCAG, 3 teme | 6,9:1 – 12,2:1 pentru textul secundar și butoane (peste pragul AA de 4,5:1) |

Neexecutat: test pe iOS/Android real, cititor de ecran (TalkBack/VoiceOver), Lighthouse, test de performanță pe dispozitiv slab, instalare PWA reală.

## 2. Ce funcționează (de păstrat)

- Arhitectura statică fără dependențe, potrivită pentru GitHub Pages și pentru un proprietar care lucrează de pe telefon.
- Randare sigură exclusiv prin `textContent` (`app.js:6`). Linkurile externe folosesc `rel="noopener noreferrer"` (`app.js:26`).
- Validarea catalogului înainte de salvare (`app.js:34`, `core.js:7-18`), cu confirmare înaintea înlocuirii.
- Separarea catalogului (IndexedDB, `storage.js:8-12`) de progres (`storage.js:2-7`).
- Service Worker cu listă albă de resurse și verificarea originii (`sw.js:4`); aplicația pornește offline după prima încărcare (confirmat).
- Export și restaurare de backup cu validare (`app.js:34`, `core.js:20-26`).
- Textele interfeței sunt sobre: aplicația nu afișează scoruri psihologice inventate (`app.js:31`).
- Navigare mobilă cu bară inferioară, `safe-area-inset`, link „Sari la conținut”, focus vizibil (`styles.css:4`).

## 3. Defecte și riscuri (cu dovezi)

| ID | Severitate | Constatare | Dovadă |
|---|---|---|---|
| D1 | **Critică** | Progresul invalid este înlocuit tăcut cu stare goală. Prima acțiune (de exemplu schimbarea temei) **suprascrie definitiv** jurnalul și progresul vechi. Mesajul cere exportul, dar nu există nicio cale de a exporta datele brute. | `storage.js:4-5`, `storage.js:7`, `app.js:15`; reprodus în Playwright |
| D2 | Ridicată | Browserul nu primește cererea de stocare persistentă (`navigator.storage.persist()`). Datele pot fi șterse de browser, mai ales pe iOS. | `persisted() = false` în test; absent din cod |
| D3 | Ridicată | Progresul este stocat în `localStorage` (cotă tipică de ordinul MB), deși limitele permit 10.000 de intrări × 10.000 de caractere în jurnal. La depășire, salvarea eșuează. | `core.js:23-24`, `storage.js:7` |
| D4 | Ridicată (pedagogic) | Răspunsurile la întrebări nu sunt salvate. Lecția devine „parcursă” după ce se răspunde la toate întrebările, chiar greșit. Progresul măsoară parcurgerea, nu stăpânirea. | `app.js:35` |
| D5 | Medie | Planificatorul de recapitulare are intervale fixe (1–90 de zile), autoevaluare în 3 trepte, nicio limită zilnică și resetare completă la „Repetă”. Toate fișele unei lecții devin scadente simultan. | `core.js:32-34` |
| D6 | Medie | Cronometrul există doar în memorie: se pierde la reîncărcare sau la închiderea aplicației de către sistemul mobil. Intervalul de 250 ms rulează permanent. | `app.js:27-29`, `app.js:39` |
| D7 | Medie | Service Worker fără mecanism de actualizare vizibil (lipsesc `skipWaiting` și mesajul „versiune nouă”). Pe mobil, aplicația instalată poate rămâne mult timp pe versiunea veche. | `sw.js:2-3` |
| D8 | Medie | Lipsește politica de securitate a conținutului (CSP) în `index.html`. Codul permite deja `default-src 'self'`. | `index.html:4-7` |
| D9 | Medie (a11y) | `render()` reconstruiește tot conținutul după fiecare răspuns, iar focusul se pierde. Feedbackul nu este anunțat cititoarelor de ecran. Neverificat cu cititor de ecran real. | `app.js:35-36` |
| D10 | Mică (a11y) | Etichetele barei mobile au 9,9 px, sub pragul de lizibilitate. | `styles.css:5` (`.62rem`), măsurat |
| D11 | Mică | Iconițele „Training” și „Setări” sunt aproape identice. Glifa butonului de temă `◐` se afișează trunchiat. | `app.js:5`, `index.html:11`, captură de ecran |
| D12 | Mică | Mesajele de eroare ale validatorului nu indică câmpul („Lecție invalidă: l1”). Câmpurile necunoscute sunt păstrate tăcut în IndexedDB. | `core.js:13-16`; sondă |
| D13 | Mică | Căutarea acoperă doar titlurile, nu și conținutul lecțiilor. | `app.js:26` |
| D14 | Risc neverificat | Descărcarea backupului prin `a.download` și blob poate eșua în modul PWA instalat pe iOS. Necesită test pe dispozitiv. | `storage.js:13` |
| D15 | Informativ | „Zile consecutive” este o metrică de tip gamificare. Trebuie redusă ca importanță, conform cerinței „fără gamificare artificială”. | `core.js:30`, `app.js:23` |

## 4. Incomplet sau absent (de construit)

Contractul de conținut v1 (`docs/content-contract.md`) acceptă doar lecții cu secțiuni, întrebări cu un singur răspuns corect și fișe. Lipsesc complet:

- afirmațiile cu surse;
- conceptele și competențele;
- dependențele și testele diagnostice;
- tipurile de exerciții deschise, cu rubrici;
- simulările ramificate și misiunile;
- vocabularul și modulul de elocvență;
- drepturile pe entitate, versionarea conținutului și migrarea progresului;
- importul pachetelor multiple.

Testele acoperă doar `core.js`. Nu există teste pentru stocare, UI sau Service Worker.

## 5. Decizie

**Păstrare și refactorizare incrementală, fără rescriere.** Baza tehnică este corectă și sigură pentru dimensiunea ei. Defectele sunt localizate și se corectează fără schimbarea tehnologiei.

| Componentă | Decizie |
|---|---|
| `index.html`, `styles.css`, tema vizuală, navigarea | Se păstrează și se ajustează (D10, D11, CSP) |
| `core.js` (validare v1, metrici, planificator) | Se refactorizează: validatorul este înlocuit de `tools/content/contract.mjs` (v2), planificatorul de modelul din `CURRICULUM_ARCHITECTURE.md` |
| `storage.js` | Se reconstruiește: IndexedDB cu versiuni și migrări, carantină pentru date corupte, `persist()`, backup verificat cu sumă de control |
| `app.js` (un fișier de 41 de linii foarte lungi) | Se împarte pe ecrane (module ES), cu gestionarea focusului și persistența încercărilor |
| `sw.js` | Se păstrează strategia; se adaugă mesaj de actualizare și versiune generată |
| Teste | Se extind conform `TEST_STRATEGY.md` |
