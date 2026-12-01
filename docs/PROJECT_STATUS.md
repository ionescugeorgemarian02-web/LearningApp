# Starea proiectului

Ultima actualizare: 2026-12-01 · Faza curentă: **F1 încheiată (audit, arhitectură, standarde)** · Ramura: `claude/wonderful-brown-4xhgtn`

## Unde suntem

- **Aplicația:** PWA funcțională, dar goală (fără conținut). Are un defect critic de pierdere a progresului (D1) și progresul măsoară parcurgerea, nu stăpânirea. Detalii în `CURRENT_APP_AUDIT.md`.
- **Materialele Gemini:** schema este validă structural. Au însă 212 referințe rupte, nu au surse empirice primare, au licențe NC pentru o mare parte a lecțiilor și un curriculum incomplet (66/90). Nimic nu intră în catalog fără reconstrucție și porți. Detalii în `EXISTING_CONTENT_AUDIT.md`.
- **Standardele:** contractul de date v2, validatorul cu teste, protocolul de cercetare, porțile de calitate și cele 7 skilluri sunt create.
- **Neînceput** (conform condiției de oprire din F1): generarea lecțiilor, importul Gemini, rescrierea aplicației, redesignul, publicarea, merge în `main`.

## Decizii luate

1. Păstrăm aplicația și o refactorizăm incremental. Nu o rescriem și nu adoptăm un framework (`ARCHITECTURE.md` §3).
2. Repository public + pachete private importate local. GitHub Pages pe planul gratuit funcționează doar din repository public.
3. Contractul v2 cu drepturi, status și proveniență pe entitate. Catalogul activ acceptă doar conținut `approved`.
4. Progresul este stocat ca jurnal de evenimente în IndexedDB. Datele corupte merg în carantină, nu sunt suprascrise.
5. Progresul se calculează pe stăpânirea competențelor (retenție + transfer), nu pe timp.
6. Materialele Gemini sunt materie primă (`draft`). Simulările și scenariile se reconstruiesc. Ghidurile AI sunt respinse ca surse.

## Punctul exact de reluare

**Etapa F2:** fundația de date și siguranța progresului (`IMPLEMENTATION_ROADMAP.md`). Primul pas concret:

1. Creează ramura `feature/f2-storage` din `main`, după merge-ul PR-ului F1. Altfel, creeaz-o din ramura F1.
2. Scrie întâi testul de regresie pentru D1 (progres corupt → carantină, fără suprascriere). Apoi implementează `src/db.js` și migrarea din `localStorage`.
3. Rulează `npm test` și testele Python. Actualizează acest fișier.

## Ce așteaptă decizia proprietarului

- Revizuirea și aprobarea PR-ului F1 (merge în `main` doar de proprietar).
- Activarea skillurilor în aplicația Claude (opțional), din arhivele `.skill` primite.
- Activarea pluginului Frontend Design (opțional, util în F6).
- Alegerea modulului pilot pentru F7. Recomandare: „Învățare eficientă și metacogniție”.
