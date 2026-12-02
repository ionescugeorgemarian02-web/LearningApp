# Specificația experienței (UX)

> **Versiunea G (2026-12-02, ramura `claude/wonderful-brown-4xhgtn`).** §0 este auditul și arhitectura implementată în etapa G; §1–§7 sunt specificația inițială (F1), păstrată ca istoric. Unde diferă, §0 are prioritate.

## 0. Etapa G: audit, arhitectura informației, fluxuri

### 0.1 Probleme găsite în aplicație (înainte de etapa G)

| # | Problemă | Unde | Efect |
|---|---|---|---|
| 1 | „Astăzi” nu era în meniu; ecranul implicit era „Acasă” | `route()`, `nav` în `app.js` | Centrul activității zilnice era la două atingeri distanță |
| 2 | „Începe o sesiune” din Acasă ducea la Training (cronometru), nu la sesiunea zilnică | `home0()` | Utilizatorul pornea un cronometru în loc de sesiune |
| 3 | Training amesteca cronometrul, fișele scadente și jurnalul; antrenamentul real era sub „Mai mult” | `train()`, `train0()` | Ierarhie neclară |
| 4 | Modurile de antrenament apăreau de două ori (butoane și carduri) | `practiceHub()` | Redundanță |
| 5 | Lecția era o pagină lungă cu toate secțiunile și exercițiile, iar antrenamentul arăta câte un exercițiu | `lesson()` | Două modele de interacțiune diferite |
| 6 | Rute fără destinație în meniu: `plan`, `cards`, `journal`, `articulation`, `search` | `buildNav()` | Ecrane greu de găsit, meniu activ greșit |
| 7 | „Astăzi” afișa și lista diagnosticelor și starea tuturor modulelor | `todayView()` | Ecran aglomerat |
| 8 | **Selectorul de secțiuni permitea capitole blocate** (doar le marca cu 🔒); la fel transfer, competență și diagnostic | `sectionChooser`, `sectionItems`, `transferItems`, `competencyItems`, `diagnosticView` | Ocolirea regulii de deblocare |
| 9 | Diferențe față de §3–§4: lecția nu era segmentată, Elocvența nu avea destinație proprie, Setările erau în meniul mobil | — | — |
| 10 | Pe Acasă: „Zile consecutive” (serie gamificată, interzisă de §2.4) și „minute studiate” ca indicatori principali | `home0()` | Contrar principiilor |
| 11 | Cardul de instalare a bibliotecii apărea pe patru ecrane | `bundleNode()` | Zgomot |
| 12 | Iconițele Training și Setări erau aproape identice (D11); etichetele barei mobile aveau ~10 px (D10) | `icons`, `styles.css` | Lizibilitate |
| 13 | **Drepturi:** pachetele marcate `distribution: private`, `channel: authoring` erau servite public din `content/library/packs/` (GitHub Pages din `main`); justificările de audit conțin citate scurte în engleză din rezumate | `build-library.mjs`, `content/library/packs/` | Contradicție între etichetă și publicare |
| 14 | Logo-ul ducea la Acasă; butonul „◐” ducea la Setări cu eticheta „Setări aspect” | `index.html` | Inconsecvență |
| 15 | Rezultatele diagnosticelor nu aveau un loc în Progres | `diagnosticView()` | Evaluările erau greu de regăsit |

### 0.2 Arhitectura informației (implementată)

Bara de jos (mobil) și bara laterală (desktop) au aceleași cinci destinații. Setările se deschid din iconița ⚙ din bara de sus. Logo-ul duce la Astăzi.

| Destinație | Rută | Conținut |
|---|---|---|
| **Astăzi** (implicit) | `#today` | Sesiunea zilnică: activitatea următoare cu motivul ei și butonul de pornire, starea sesiunii, seria de antrenament întreruptă (dacă există), planul pliat, rezultatul la final. Dacă biblioteca e goală: un singur traseu de instalare. Cronometrul de concentrare este o unealtă secundară (link discret) |
| **Bibliotecă** | `#library` | Volume → capitole → lecții, cu obiective, progres, competențe, stare de deblocare, recapitulare și diagnostic pe capitol; căutare globală; „Salvate” (lecții marcate, fișe personale); „Surse și bibliografie” separat (`#sources`) |
| **Antrenament** | `#practice` | A. Pe capitole (selector care respectă deblocarea) · B. Personalizat (greșeli, mixt, competență, transfer) · C. Practică profesională (simulări, misiuni) · D. Recapitulare (fișe scadente, fișele mele) |
| **Elocvență** | `#elocventa` | Traseul în cinci etape, exercițiul zilei, exemple, autoevaluare pe rubrici, istoric prima/ultima variantă, vocabular activ |
| **Progres** | `#progress` | Rezumat, pe volume și capitole, competențe (dovezi de retenție și transfer), evaluări și diagnostice, istoricul exercițiilor, sesiuni, jurnal |
| Setări (bara de sus) | `#settings` | Aspect, bibliotecă (instalare, actualizare, import), backup și restaurare, preferințe, accesibilitate, despre |

Rute vechi păstrate ca aliasuri: `home` → `today`; `train` → `practice`; `articulation` → `elocventa`; `cards` → `practice/fise` (ecranul vechi rămâne la `cards`); `journal`, `plan`, `search`, `lesson/<id>`, `lesson/<id>/sesiune`, `practice/...`, `diagnostic/<modul>` funcționează ca înainte. Fiecare rută secundară evidențiază în meniu destinația ei principală.

### 0.3 Fluxuri

1. **Deschidere:** Astăzi → „Începe” pe activitatea următoare. Lecția se deschide în modul sesiune; la final „Marchează ca parcursă și continuă sesiunea” readuce la Astăzi.
2. **Lecție ghidată** (`#lesson/<id>`): ecran de deschidere (volum, capitol, durată, obiective, progres, „Începe lecția” / „Continuă lecția”) → câte o etapă pe ecran (segmentele în ordinea din pachet, apoi exercițiile lecției, câte unul, apoi simulările și misiunea) → rezumat cu acțiunile „Continuă sesiunea de azi”, „Următoarea lecție”, „Repetă exercițiile greșite”, „Înapoi la bibliotecă”. Înapoi/înainte fără pierderea răspunsurilor; poziția se reține pe dispozitiv; încercările sunt în baza de progres. Lecția se marchează parcursă doar prin butonul de la final. `#lesson/<id>/integral` păstrează vederea pe o singură pagină (notițe, marcaj, referințe).
3. **Antrenament pe capitole:** selector (capitolele blocate sunt dezactivate, cu explicația) → serie, un exercițiu pe ecran → rezultat pe capitole, corecte / de revizuit, „Repetă greșelile”.
4. **Diagnostic:** din capitol (Bibliotecă) → fără feedback până la final → raportul apare în Progres → Evaluări.

### 0.4 Politica de acces (unică: `access.js`)

- Conținutul **nou** dintr-un modul blocat nu poate fi început: lecție, exerciții noi în antrenament, diagnostic, capitol în selector.
- Ce ai **început deja** rămâne accesibil: o lecție parcursă sau cu încercări, un exercițiu încercat (greșelile mele, recapitulare mixtă, recapitulările programate), un diagnostic pornit.
- Istoricul și progresul nu se șterg niciodată.
- Deblocarea se bazează pe dovezi (stăpânirea competențelor prealabile, `mastery.js`), nu pe lecții deschise.

### 0.5 Teste de acceptanță

Automate în `tests/access.test.js`, `tests/lesson-flow.test.js` și `tests/e2e/g-redesign.e2e.cjs`: Astăzi implicit; cele cinci destinații și meniul activ; logo → Astăzi; Setări din bara de sus; aliasurile vechi; lecția pas cu pas, înapoi fără pierderi, reluare după închidere, fără dublarea progresului, finalul duce la pasul următor; selectorul nu permite capitole blocate; diagnosticul unui modul blocat nu pornește; rezultatele diagnosticului apar în Progres; mobil fără depășire orizontală, ținte ≥ 44 px; offline.


## 1. Analiza critică a competitorilor

Surse publice consultate pe 2026-12-01 prin căutare web. Majoritatea sunt pagini de marketing sau ale magazinelor de aplicații, deci descriu ce declară companiile, nu eficiența dovedită. Nu am testat aplicațiile.

| Produs | Ce oferă (conform surselor publice) | Ce preluăm (ca principiu) | Ce evităm |
|---|---|---|---|
| Headway | Sesiune zilnică de idei scurte; idei transformate în fișe în secțiunea „Spaced Repetition”; acces offline la rezumate descărcate ([App Store](https://apps.apple.com/app/id1457185832); [Wikipedia](https://en.wikipedia.org/wiki/Headway_(app))) | Fișe create de utilizator dintr-un pasaj; sesiune zilnică scurtă | Rezumatul ca substitut al învățării; recitirea pasivă |
| Blinkist | Rezumate de ~15 minute, citite sau ascultate (descriere preluată din comparația Shortform; nu am consultat surse Blinkist directe) | Segmente scurte, potrivite pe telefon | Superficialitatea; lipsa exercițiului |
| Shortform | Ghiduri detaliate, context, elemente interactive; poziționare „profunzime vs. viteză” ([shortform.com](https://www.shortform.com/blog/shortform-vs-blinkist/), sursă a companiei) | Legarea ideilor de context și de critici; comparații între autori | Volum mare de text fără practică |
| Brilliant | Lecții ca secvențe de probleme interactive, feedback instantaneu, lecții de 5–15 minute; potrivire mai slabă pentru subiecte bazate pe scris ([brilliant.org](https://brilliant.org/help/why-brilliant/); recenzie independentă) | „Învăț prin a face”: fiecare concept este însoțit de o problemă | Nimic esențial; adaptăm la competențe textuale |
| Duolingo | Repetiție spațiată personalizată prin modelul „half-life regression” (Settles & Meeder, ACL 2016; [blog Duolingo](https://blog.duolingo.com/how-we-learn-how-you-learn)) | Planificare pe item, recalibrată din date | Gamificarea cu serii, ligi și presiune socială (cerința proiectului) |
| RiseGuide | Funcția „Speech Analyzer”: înregistrare de până la 60 s, analiză AI pe patru parametri, pentru abonații premium ([TechRound](https://techround.co.uk/tech/riseguide-speech-analyzer-app-solo-speech-practice-structured-personalised-feedback/)) | Doar ideea de practică zilnică scurtă a exprimării | Audio, analiza vocii, pretenția de a evalua fluența |

**Concluzie:** niciun produs analizat nu combină competențe manageriale, surse verificabile, exerciții de transfer, simulări ramificate și funcționare offline în română. Avantajul nostru este rigoarea și practica, nu volumul de rezumate.

## 2. Principii de design

1. **Utilitatea educațională înaintea aspectului.** Fiecare ecran răspunde la întrebarea „ce exersez acum și de ce”.
2. **Sesiunea zilnică este ecranul principal**, nu biblioteca.
3. **Transparența progresului.** Stăpânirea pe competențe este afișată împreună cu dovezile din spatele ei: câte încercări, de retenție, de transfer.
4. **Fără gamificare artificială.** Fără serii afișate cu presiune, fără puncte, ligi sau animații de recompensă. Calendarul de activitate rămâne disponibil discret în Progres.
5. **Sursele sunt la un gest distanță.** Fiecare afirmație are o iconiță discretă care deschide sursa, tipul dovezii și limitele.
6. **Fictivul este marcat vizibil** (etichetă „Scenariu fictiv”).

## 3. Navigare (mobil, bară inferioară cu 5 destinații)

| Destinație | Conținut |
|---|---|
| **Astăzi** | Sesiunea zilnică (durata aleasă), progresul sesiunii, „continuă de unde ai rămas” |
| **Antrenament** | Recapitulare liberă, practică alternată, simulări, misiuni active |
| **Elocvență** | Exercițiul zilei, istoricul textelor proprii („atunci vs. acum”), vocabular activ |
| **Bibliotecă** | Trasee → module → lecții; căutare în titluri, concepte și text; notițe și marcaje |
| **Progres** | Competențe (nivel, dovezi), istoricul evaluărilor, jurnal, backup |

**Setările** (temă, durată, backup, pachete, accesibilitate) se deschid dintr-o iconiță distinctă în bara de sus. Defectul D11 (iconițe identice) se corectează.

## 4. Ecrane-cheie

- **Lecție segmentată:** câte un segment pe ecran, cu progres „3/7”. Exemplele lucrate sunt pliabile. Itemii de recuperare apar intercalați, nu doar la final. Marcajele și notițele se adaugă printr-o apăsare lungă sau prin butonul „Notiță”.
- **Item:** enunț → încredere (opțional: „sigur / nesigur”) → răspuns → feedback explicativ pe opțiunea aleasă și pe cea corectă → „De ce contează” (link la segment).
- **Exercițiu de scriere:** enunț, cronometru opțional, câmp text, apoi exemplu puternic și exemplu slab, autoevaluare pe rubrică și metrici de suprafață etichetate ca atare.
- **Simulare:** narațiune, 2–4 opțiuni, feedback după alegere, indicatori discreți ai variabilelor, debriefing la final cu calea parcursă.
- **Progres pe competență:** nivel, ultimele dovezi, următoarea recapitulare și recomandarea „ce să exersezi”.

## 5. Vizual

- **Teme întunecate:** se păstrează Midnight, Obsidian și Aurora (contrast verificat 6,9–12,2:1).
- **Tipografie:** fontul sistemului (fără fonturi externe). Corp de minimum 16 px pentru lecții, interlinie 1,6–1,75, lungime de rând ≤ 70 de caractere.
- **Ținte tactile** ≥ 44 px. Etichetele barei inferioare ≥ 12 px (corecție D10).
- **Animații:** doar tranziții scurte (≤ 150 ms) pentru stare, dezactivate la `prefers-reduced-motion`.

## 6. Accesibilitate

- Focusul trece pe titlul ecranului sau pe feedback după fiecare randare (corecție D9).
- Regiune `aria-live` pentru feedback și notificări.
- Toate controalele au etichete. Ordinea tastaturii este logică. Funcționează cu mărirea textului la 200%.
- Limbă declarată (`lang="ro"`). Termenii străini sunt marcați cu `lang="en"`, unde este posibil.

## 7. Funcționalități viitoare opționale (nu se implementează acum)

- Citirea audio a lecțiilor prin `speechSynthesis` din browser, dacă există voce română pe dispozitiv. Doar ieșire audio; niciodată microfon.
- Sincronizare între dispozitive. Necesită backend, deci costuri.
