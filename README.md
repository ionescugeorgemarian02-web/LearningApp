# LearningApp
Aplicație local-first, în română, fără cont, API, framework sau pachete externe. Biblioteca pornește goală și oferă un traseu opțional cu trei lecții originale de comunicare.
## Rulare
Ramura `gh-pages` conține versiunea de test pentru rulare directă în browser. Pentru dezvoltare locală, rulează `python3 -m http.server 8000` și deschide `http://localhost:8000`. Pentru lansare, vezi [procedura de publicare și rollback](docs/release-v1.1.md).
## Funcții
Onboarding, plan zilnic, calendar săptămânal, bibliotecă cu filtre, quizuri reluabile, practică pe greșeli, fișe personale, simulări ramificate, misiuni practice, notițe, jurnal, trei teme și backup complet. Datele sunt stocate în IndexedDB, iar progresul din versiunea precedentă este migrat din localStorage. Importul de conținut nu trimite date către server. Browserul poate elimina stocarea locală; exportă periodic backup. Nu este criptată și nu se sincronizează între dispozitive.
## Integrare
content/catalog.json este intenționat gol. Vezi docs/content-contract.md. Schema normalizată a aplicației este provizorie, independentă de formatul final Gemini. Conversia și auditul celor 72 de surse nu sunt incluse. Nu adăuga texte fără drept de publicare în repo-ul public. Pachetele personale se pot importa local.
## Verificare
Node: npm run check și npm test. Nu necesită npm install. Pentru testul offline, deschide aplicația cu rețeaua pornită și caută „Offline pregătit” în Profil → Setări. Oprește conexiunea și reîncarcă pagina. În Bibliotecă poți încărca traseul de start și poți verifica quizul și recapitularea. Vezi [analiza concurenței](docs/competitori.md). Pentru modificări ale shell-ului, actualizează versiunea cache din sw.js. Timerul funcționează în timpul sesiunii deschise și nu promite notificări în fundal.
