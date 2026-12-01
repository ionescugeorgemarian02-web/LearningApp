# Specificația experienței (UX) și analiza competitorilor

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
