# LearningApp
Aplicație local-first, în română, fără cont, API, framework sau pachete externe. Repository-ul nu include lecții, cărți sau scoruri demonstrative.
## Rulare
GitHub Pages publică din rădăcina ramurii `main`. Pentru dezvoltare locală, rulează `python3 -m http.server 8000` și deschide `http://localhost:8000`. Pentru lansare, vezi [procedura de publicare și rollback](docs/release-v1.1.md).
## Funcții
Onboarding, obiective zilnice, bibliotecă, quizuri, recapitulări, simulări ramificate, misiuni practice, citire audio când browserul o permite, notițe, jurnal, trei teme și backup complet. Datele sunt stocate în IndexedDB, iar progresul din versiunea precedentă este migrat din localStorage. Importul de conținut nu trimite date către server. Browserul poate elimina stocarea locală; exportă periodic backup. Nu este criptată și nu se sincronizează între dispozitive.
## Integrare
content/catalog.json este intenționat gol. Vezi docs/content-contract.md. Schema normalizată a aplicației este provizorie, independentă de formatul final Gemini. Conversia și auditul celor 72 de surse nu sunt incluse. Nu adăuga texte fără drept de publicare în repo-ul public. Pachetele personale se pot importa local.
## Verificare
Node: npm run check și npm test. Nu necesită npm install. Verificarea manuală pe Android/iOS, offline și accesibilitatea rămân necesare. Pentru modificări ale shell-ului, actualizează versiunea cache din sw.js. Timerul funcționează în timpul sesiunii deschise și nu promite notificări în fundal.
## Publicare ulterioară
PWA înaintea unui wrapper nativ. Publicarea comercială în magazine implică cerințe, taxe și verificări suplimentare, neincluse aici. Nu sunt implementate conturi, plăți, sincronizare cloud, evaluare AI. Jurnalul nu reprezintă un test psihologic.
