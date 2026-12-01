# Contract de integrare v1 (provizoriu)
Catalogul este un obiect JSON cu version: 1 și patru liste: modules, sources, lessons, cards.
- modules: id, title, description.
- sources: id, title, author, license, url (opțional, HTTP/HTTPS).
- lessons: id, moduleId, title, minutes (1–180), sections (heading, text), references (sourceId, locator), questions (prompt, options: text, correct boolean, feedback; exact o opțiune corectă).
- cards: id, lessonId, front, back.
ID-uri stabile de max. 80 caractere, ASCII alfanumeric și . _ -. Unice în fiecare colecție. Toate referințele trebuie să indice entități existente. Text simplu, nu HTML. Câmpurile suplimentare nu sunt redate. Conținutul trebuie auditat separat; validatorul nu confirmă adevărul sau drepturile.
Catalogul distribuit pornește gol. Formatul final KnowledgeBase-v2 trebuie confirmat pe pachetul oficial.
Pentru publicare: doar material cu drepturi confirmate. Pentru import local: fișier JSON de maximum 20 MB, validat înainte de înlocuirea catalogului. Backupul complet include catalogul importat. Identificatorii lecțiilor și fișelor trebuie menținuți pentru păstrarea progresului.

## Import incremental din KnowledgeBase-v2

În Profil → Setări, selectează rădăcina dosarului KnowledgeBase-v2. Importatorul citește fișierele enumerate de `manifest.json`, validează catalogul rezultat și aplică actualizarea catalogului local într-o tranzacție IndexedDB. Elementele existente cu același ID sunt actualizate. Modulul, lecțiile, sursele și fișele cu alte ID-uri sunt păstrate, împreună cu progresul, notițele și programările. Sursele apar în Bibliotecă, inclusiv atunci când încă nu au lecții asociate.

Formatul acceptat în această implementare este un contract provizoriu până când pachetul oficial poate fi inspectat:

- `manifest.json` enumeră căi relative prin `files`, fie într-o listă, fie grupate în `sources`, `concepts` și `lessons`. Căile pot fi șiruri sau obiecte cu `path`. Fiecare JSON poate conține un document sau o listă de documente.
- Sursele conțin `id`, `title`, `author`, `license` și, opțional, `url`. Lecțiile folosesc ID-uri stabile, `category`, un `conceptId` opțional, `title`, `sections` sau `text`, `references` și, opțional, `minutes`, `questions` și `cards`. Un concept cu text devine lecție dacă pachetul nu îl asociază deja cu o lecție.
- O referință indică `sourceId` și `locator`. Dovezile din concept sau lecție pot furniza referințe și explicații pentru întrebările cu `evidenceId`.
- Câmpurile din `localized.ro` sau `translations.ro` au prioritate. Un material fără traducere își păstrează textul original. Declară limba prin `language`, astfel încât cititorul să o poată indica și să aleagă o voce compatibilă.
- Verifică ID-urile la actualizări. Pentru întrebări, o cheie `id` stabilă păstrează programarea atunci când ordinea lor se schimbă.

Pentru conversie locală, rulează `npm run import:knowledge -- /cale/KnowledgeBase-v2 /cale/catalog.json`. Scriptul scrie într-un fișier nou. Pentru browser, folosește folderul direct pentru import incremental sau importă catalogul JSON rezultat ca înlocuitor.

Verificarea automată a folosit date sintetice. Pachetul oficial cu cele 72 de surse, drepturile de publicare și acuratețea materialelor se verifică separat înainte de publicare.
