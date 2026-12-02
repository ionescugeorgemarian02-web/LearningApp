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
| G7 | Separarea privat/public | Verificare de repository: niciun pachet `private` în `content/public/` sau în istoricul git | Da (test planificat) | 0 fișiere private |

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
| A7 | Backup și restaurare | Teste: export → ștergere → import → stare identică (hash); backup corupt respins; date corupte puse în carantină, nu suprascrise | Toate trec |

## Stări și cine le schimbă

`draft` (oricine) → `validated` (G1, G2, G5 automat) → `reviewed` (G3, G4, G6 făcute de auditor) → `approved` (recenzie independentă pentru public/comercial; proprietarul pentru privat) → `retired`.

## Declarația „gata pentru producție”

Se face doar cu un raport care listează fiecare poartă, comanda rulată, data și rezultatul. În lipsa raportului, starea este „în dezvoltare”.
