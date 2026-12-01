# Lansarea LearningApp 1.1

GitHub Pages servește versiunea de test din rădăcina ramurii `gh-pages`, la subcalea `/LearningApp/`. Aplicația folosește rute hash și resurse relative. `.nojekyll` permite servirea directă a fișierelor.

## Verificare în browser

1. Deschide aplicația online și așteaptă mesajul „Offline pregătit” din Setări.
2. Oprește conexiunea și reîncarcă pagina. Verifică navigarea, lecțiile din catalogul local, quizurile, simulările și exportul backupului.
3. Păstrează un backup înainte de înlocuirea datelor. Pentru revenirea la o versiune anterioară, publică pe `gh-pages` un commit care restaurează fișierele verificate și actualizează versiunea cache-ului în `sw.js`.

Confirmarea simulărilor de către un expert și acceptanța UX de către doi utilizatori rămân pași pentru lansarea editorială. Integrarea catalogului oficial se face separat, după auditul conținutului și verificarea drepturilor de publicare.

Instantele sesiunilor, răspunsurilor și recapitulărilor sunt stocate în format ISO UTC. Obiectivele zilnice, streak-ul și misiunile folosesc ziua calendaristică locală a dispozitivului. Programarea recapitulărilor folosește intervale de timp scurse și o comparație cu instantul curent.
