# Lansarea LearningApp 1.1

GitHub Pages servește deja ramura `main` din rădăcina repository-ului. Aplicația folosește rute hash, resurse relative și manifest cu `scope` și `start_url` relative pentru subcalea `/LearningApp/`. `.nojekyll` permite servirea directă a fișierelor. Titlul, descrierea și iconițele standard și maskable sunt declarate în manifest, iar pagina declară și iconița Apple.

## Publicare și revenire

1. Confirmă verificarea simulărilor de către un expert și acceptanța UX de către doi utilizatori, inclusiv instalarea pe Android și iOS.
2. Descarcă o copie din Profil → Setări → Exportă progresul, pe dispozitivul care conține datele de verificare.
3. Integrează PR-urile revizuite în ordinea fazelor. GitHub Pages publică din `main` după integrare. Verifică starea deploy-ului, pagina instalată și reîncărcarea offline la subcalea publică.
4. Pentru revenire, creează un PR care restaurează versiunea verificată. Schimbă versiunea cache-ului în `sw.js` odată cu shell-ul și verifică actualizarea după închiderea taburilor vechi. Verifică compatibilitatea datelor locale înainte de a reveni la o versiune anterioară migrării în IndexedDB. Păstrează backupul pentru restaurare în versiunea compatibilă.
5. Integrează catalogul oficial într-un PR separat, după auditul conținutului și verificarea drepturilor de publicare.

Instantele sesiunilor, răspunsurilor și recapitulărilor sunt stocate în format ISO UTC. Obiectivele zilnice, streak-ul și misiunile folosesc ziua calendaristică locală a dispozitivului. Programarea recapitulărilor folosește intervale de timp scurse și o comparație cu instantul curent.
