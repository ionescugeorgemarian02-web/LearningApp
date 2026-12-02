# LearningApp
Aplicație local-first, în română, fără cont, API, framework sau pachete externe. Repository-ul nu include textul lecțiilor bibliotecii: pachetele se construiesc local și se importă pe telefon (vezi „Biblioteca”).
## Rulare
Servește rădăcina repository-ului prin HTTPS (GitHub Pages: Settings → Pages → Deploy from a branch → main / root, Save). Nu este configurată publicarea de această implementare. Pentru dezvoltare locală: python3 -m http.server 8000, apoi http://localhost:8000. Nu deschide index.html prin file://.
## Funcții
Astăzi (sesiune zilnică cu repetare spațiată și stăpânire pe competențe), bibliotecă pe volume și capitole, ghiduri de carte, antrenament (greșeli, transfer, recapitulare mixtă, pe capitol, vocabular), Articulation Training în scris, căutare globală, simulări ramificate, misiuni, import de pachete locale, player generic, quiz cu opțiuni amestecate, fișe de recapitulare, timer de concentrare, jurnal local, statistici, trei teme, backup progres și export catalog. Stocare: IndexedDB pentru catalog și pentru progres (o salvare = o tranzacție atomică, cu copii automate). Datele ilizibile se păstrează izolat, iar aplicația cere o decizie explicită înainte să continue. Importul de conținut nu trimite date către server. Browserul poate elimina stocarea locală, iar un backup păstrat pe același telefon nu protejează împotriva pierderii dispozitivului: exportă periodic un backup și păstrează-l în afara telefonului. Backupul nu este criptat și nu include biblioteca importată. Nu se sincronizează între dispozitive.
## Integrare
content/catalog.json este intenționat gol. Contractul pachetelor: docs/DATA_CONTRACT.md. Nu adăuga texte fără drept de publicare în repo-ul public. Pachetele personale se pot importa local.
## Biblioteca
Registrul de surse (152: cărți, lucrări, inventarul Drive) și sursele celor cinci volume sunt în content/library/. `npm run build:library` construiește pachetele în content/build/ (exclus din git, pentru că sunt private). Pe telefon: Setări → Import pachet → aprobare cu fraza „APROB PENTRU UZ PERSONAL”. Conținutul este scris de un model AI, cu surse verificate, dar fără recenzie independentă; cărțile nu au fost citite integral. Detalii: docs/LIBRARY.md.
## Verificare
Node: `npm run check`, `npm test`, `npm run test:py`; teste de browser: `npm run test:e2e` (necesită Playwright). Nu necesită npm install. Verificarea manuală pe Android/iOS, offline și accesibilitatea rămân necesare. Pentru modificări ale shell-ului, actualizează versiunea cache din sw.js. Timerul funcționează în timpul sesiunii deschise și nu promite notificări în fundal.
## Publicare ulterioară
PWA înaintea unui wrapper nativ. Publicarea comercială în magazine implică cerințe, taxe și verificări suplimentare, neincluse aici. Nu sunt implementate conturi, plăți, sincronizare cloud sau evaluare AI. Jurnalul nu reprezintă un test psihologic.
## Documentație de proiect
Starea curentă și punctul de reluare: `docs/PROJECT_STATUS.md`. Audit, arhitectură, contractul de date v2, curriculum, protocol de cercetare, porți de calitate, UX, plan și teste: `docs/`. Validatoare: `tools/`. Skilluri Claude de proiect: `.claude/skills/`.
