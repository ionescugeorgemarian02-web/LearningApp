# Contract de integrare v1 (acceptat doar ca material «neverificat academic»; succesor: docs/DATA_CONTRACT.md — v2, §10.5)
Catalogul este un obiect JSON cu version: 1 și patru liste: modules, sources, lessons, cards.
- modules: id, title, description.
- sources: id, title, author, license, url (opțional, doar HTTPS, fără utilizator/parolă).
- lessons: id, moduleId, title, minutes (1–180), sections (heading, text), references (sourceId, locator), questions (prompt, options: text, correct boolean, feedback; exact o opțiune corectă).
- cards: id, lessonId, front, back.
ID-uri stabile de max. 80 caractere, ASCII alfanumeric și . _ -. Unice în fiecare colecție. Toate referințele trebuie să indice entități existente. Text simplu, nu HTML. Câmpurile suplimentare nu sunt redate. Conținutul trebuie auditat separat; validatorul nu confirmă adevărul sau drepturile.
Formatul final KnowledgeBase-v2 va fi adaptat printr-un importator după inspecția datelor. Nu se includ lecții fictive sau date demonstrative.
Pentru publicare: doar material cu drepturi confirmate. Pentru import local: fișier JSON de maximum 20 MB, validat înainte de înlocuirea catalogului. Backup de progres separat de catalog. Identificatorii lecțiilor și fișelor trebuie menținuți pentru păstrarea progresului.
