# LearningApp
Aplicație local-first, în română, fără cont, API, framework sau pachete externe. Repository-ul nu include lecții, cărți sau scoruri demonstrative.
## Rulare
Servește rădăcina repository-ului prin HTTPS (GitHub Pages: Settings → Pages → Deploy from a branch → main / root, Save). Nu este configurată publicarea de această implementare. Pentru dezvoltare locală: python3 -m http.server 8000, apoi http://localhost:8000. Nu deschide index.html prin file://.
## Funcții
Dashboard, bibliotecă, import de pachete locale, player generic, quiz cu opțiuni amestecate, fișe de recapitulare, timer de concentrare, jurnal local, statistici, trei teme, backup progres și export catalog. Stocare: IndexedDB pentru catalog, localStorage pentru progres. Importul de conținut nu trimite date către server. Browserul poate elimina stocarea locală; exportă periodic backup. Nu este criptată și nu se sincronizează între dispozitive.
## Integrare
content/catalog.json este intenționat gol. Vezi docs/content-contract.md. Schema normalizată a aplicației este provizorie, independentă de formatul final Gemini. Conversia și auditul celor 72 de surse nu sunt incluse. Nu adăuga texte fără drept de publicare în repo-ul public. Pachetele personale se pot importa local.
## Verificare
Node: npm run check și npm test. Nu necesită npm install. Verificarea manuală pe Android/iOS, offline și accesibilitatea rămân necesare. Pentru modificări ale shell-ului, actualizează versiunea cache din sw.js. Timerul funcționează în timpul sesiunii deschise și nu promite notificări în fundal.
## Publicare ulterioară
PWA înaintea unui wrapper nativ. Publicarea comercială în magazine implică cerințe, taxe și verificări suplimentare, neincluse aici. Nu sunt implementate conturi, plăți, sincronizare cloud, evaluare AI sau simulări ramificate. Jurnalul nu reprezintă un test psihologic.
## Documentație de proiect
Starea curentă și punctul de reluare: `docs/PROJECT_STATUS.md`. Audit, arhitectură, contractul de date v2, curriculum, protocol de cercetare, porți de calitate, UX, plan și teste: `docs/`. Validatoare: `tools/`. Skilluri Claude de proiect: `.claude/skills/`.
