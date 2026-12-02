# Porți de calitate (criterii obligatorii de acceptare)

Regula de bază: **un material care nu trece toate porțile obligatorii nu intră în catalogul activ.** Un test neexecutat nu este un test trecut. Un audit realizat de același model nu este o validare academică independentă.

## Porți pentru conținut

| # | Poartă | Cum se verifică | Automat? | Criteriu de trecere |
|---|---|---|---|---|
| G1 | Integritatea datelor | `node tools/content/validate.mjs pack.json` (mod `catalog`) | Da | 0 erori |
| G2 | Integritatea referințelor | Același validator: ID-uri, colecții, cicluri, grafuri de simulare | Da | 0 erori |
| G3 | Acuratețe academică | `evidence-auditor` pe 100% din afirmațiile cu cifre, studii numite sau mecanisme, plus 10% aleator; recenzie independentă. **Aplicat de validator** (`DATA_CONTRACT.md` §9.2): verdict aprobator, dovezi utilizabile și recenzii legate de revizia și amprenta exactă | Parțial (validatorul verifică procesul; adevărul îl stabilește omul) | Niciun verdict „sursă inexistentă”, „interpretare greșită” sau „fără sursă” nerezolvat; recenzie independentă `approved` pentru distribuție publică sau comercială |
| G4 | Calitate pedagogică | Checklist din `learning-science/references/item-design.md`: obiective ↔ itemi, feedback pe opțiuni, item de transfer, exemple puternic/slab | Parțial (validatorul verifică structura) | Toate punctele bifate |
| G5 | Limba română | `ro_lint.py` + lectură (`romanian-editor`) | Parțial | 0 erori de lint; avertismentele justificate sau corectate |
| G6 | Drepturi de autor | `rights` per entitate, `reuse` per sursă, potrivire cu `pack.distribution`. **Aplicat de validator** (§9.3): licențe incompatibile, drepturi insuficiente sau contradictorii blochează distribuția comercială | Parțial | Nicio entitate NC sau `link-only` adaptată într-un pachet public sau comercial; nicio citare peste limita `quote-short` |
| G7 | Separarea privat/public | Verificare de repository: niciun material privat (date personale, text protejat copiat din cărți sau cursuri) în repository. **Decizia proprietarului (2026-12-02):** cele cinci volume ale bibliotecii se publică în `content/library/packs/` pentru instalarea din aplicație; ele conțin doar text original scris cu ajutorul unui model AI și metadate bibliografice, iar statutul lor rămâne „uz personal” (aprobarea se face pe dispozitiv) | Parțial (testul `learn.test.js` verifică doar că pachetele publicate corespund surselor) | 0 fișiere cu date personale sau text protejat |

## Porți pentru aplicație

| # | Poartă | Cum se verifică | Criteriu |
|---|---|---|---|
| A1 | Securitate | Teste: fără `innerHTML` cu date, CSP prezent, URL-uri doar https, import validat înainte de scriere. **Automat** (`tests/import-security.test.js`, `tests/e2e/phase3b.e2e.cjs`) | Toate testele trec; niciun `innerHTML`/`eval` în module; injecția de script este blocată de CSP în Chromium |
| A2 | Offline | Playwright: încărcare → offline → reîncărcare → sesiune completă | Sesiunea rulează fără rețea |
| A3 | Compatibilitate mobilă | Playwright cu Pixel 7 și iPhone 13: fără overflow orizontal, ținte ≥ 44 px, text ≥ 14 px | 0 încălcări |
| A4 | Accesibilitate | axe-core în Playwright (dependență de dezvoltare, nu de rulare) + verificare manuală TalkBack/VoiceOver | 0 încălcări „serious” sau „critical”; verificarea manuală documentată |
| A5 | Performanță | Mărimea shell-ului < 150 KB necomprimat; prima randare < 2 s pe profilul „Slow 4G” emulat; import 5 MB < 3 s | Măsurat și raportat |
| A6 | Migrarea datelor | Teste: backup v1 → v2 → v3 (F2 și F3C), pachet `rev` nou, `retired → replacedBy`, progres păstrat, date din versiunea publicată (`gh-pages`). **Automat** (`library`, `published`, `full-backup`, `phase3b.e2e`) | Toate trec |
| A8 | Motorul pedagogic (F4) | Teste unitare: `scheduler`, `mastery` (inclusiv deblocare), `session`, `diagnostic`, `state-v3`; Playwright `phase4.e2e` (Astăzi, sesiune, încercare salvată, reluare, diagnostic fără feedback, deblocare, offline). **Automat** | Toate trec; pragurile sunt documentate ca euristici (`CURRICULUM_ARCHITECTURE.md` §4.8); niciun termen „stăpânit” fără criterii îndeplinite |
| A9 | Biblioteca și antrenamentul (F7) | Teste unitare `owner-review` (8) și `learn` (10); Playwright `f7-library.e2e` (8 scenarii: aprobarea proprietarului cu frază greșită/corectă, volume și capitole, ghid de carte și salvarea unei idei, antrenament pe capitol/greșeli/transfer, Articulation cu istoric, vocabular și căutare fără diacritice, Astăzi, offline). **Automat** | Toate trec; niciun pachet „în lucru” nu intră în bibliotecă fără fraza exactă |
| A10 | Sesiuni și antrenament pe secțiuni (F8) | Unitare `learn` (secțiuni, rezultat de serie, progres pe secțiuni, pachete publicate = surse); Playwright `f8-session.e2e` (instalare dintr-un pas, revenire automată din lecție, activitate sărită, serie pe două capitole cu reluare după închidere, moduri vechi pe rând, progres și registru, offline). **Automat** | Toate trec |
| A7 | Backup și restaurare | Teste: export → ștergere → import → stare identică (hash); backup corupt respins; date corupte puse în carantină, nu suprascrise | Toate trec |

## Stări și cine le schimbă

`draft` (oricine) → `validated` (G1, G2, G5 automat) → `reviewed` (G3, G4, G6 făcute de auditor) → `approved` (recenzie independentă pentru public/comercial; proprietarul pentru privat) → `retired`.

## Declarația „gata pentru producție”

Se face doar cu un raport care listează fiecare poartă, comanda rulată, data și rezultatul. În lipsa raportului, starea este „în dezvoltare”.

## Raport de porți: biblioteca F7 (2026-12-02)

Cinci pachete construite de `tools/content/build-library.mjs` (detalii în `LIBRARY.md`). Rezultatele de mai jos sunt ale comenzilor rulate în această sesiune.

| Poartă | Comandă / metodă | Rezultat |
|---|---|---|
| G1, G2 (mod „în lucru”) | `node tools/content/validate.mjs content/build/<pachet>.json --mode authoring` | 5/5 valide, 0 erori; 3 avertismente (formulări absolute din exemple de afirmații slabe, intenționate) |
| G1, G2 (mod „catalog”, după aprobarea proprietarului) | `approveForPersonalUse` pe o copie de test + `validate.mjs --mode catalog` | 5/5 valide, 0 erori |
| Control negativ | același pachet **neaprobat**, în modul „catalog” | respins (756 de erori la Volumul I: nimic nu intră fără aprobare) |
| G3 | `evidence-auditor`: toate cele 34 de afirmații cu cifre + 15 aleatoare; rezumatele recitite în OpenAlex | 5 formulări corectate; 124 „susținut cu limite”, 3 „contestat”; **audit AI, nu recenzie independentă** |
| G4 | Structură verificată de validator (obiective, itemi, feedback); numărare prin script: toate cele 35 de module au itemi de recuperare și de transfer (la „Volumul V · Capitolul 5” itemul de recuperare a fost adăugat după această numărare), 16 au diagnostic (capitolele de fundamente, mecanisme și dovezi din primele volume și trei module Articulation) | Parțial: 19 module fără diagnostic (capitolele de aplicații, integrare și ghidurile; un diagnostic este opțional în motor, iar deblocarea lor depinde de capitolele anterioare); checklistul complet din `item-design.md` nu a fost bifat manual item cu item |
| G5 | `ro_lint.py` pe cele 5 pachete | 0 erori; avertismentele analizate (`LIBRARY.md` §10) |
| G6 | `rights` pe fiecare entitate, `reuse` pe fiecare sursă; distribuție `private` | Validat automat; textele sunt originale (nicio citare lungă din cărți); pachetele nu pot fi publicate fără recenzie de drepturi |
| G7 | `content/build/` în `.gitignore` (copia de lucru) | Trecut la 2026-12-02; ulterior, la cererea proprietarului, volumele au fost publicate în `content/library/packs/` (vezi rândul G7 din tabelul porților) |

Starea conținutului: **„în dezvoltare”**. Nu este „gata pentru producție”.
