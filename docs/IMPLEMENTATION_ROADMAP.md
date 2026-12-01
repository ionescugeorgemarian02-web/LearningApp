# Planul de implementare

Fiecare etapă se livrează pe o ramură separată, cu un PR draft. Merge-ul în `main` îl face doar proprietarul. Fiecare etapă se încheie cu un raport de porți (`QUALITY_GATES.md`).

| Etapa | Obiectiv | Livrabile | Criteriu de ieșire | Depinde de |
|---|---|---|---|---|
| **F1 (curentă)** | Audit, arhitectură, standarde, skilluri | `docs/*`, `tools/*`, `.claude/skills/*`, teste | Documentație și teste trecute; PR draft | — |
| **F2** | Fundația de date și siguranța progresului | `src/db.js` (IndexedDB versionat, carantină, `persist()`), `src/backup.js` (hash, restaurare verificată), migrarea progresului din `localStorage`, corectarea D1–D3 și D6–D8, CSP | Testele din `TEST_STRATEGY.md` §3 (1, 2, 4, 10) trec; date existente migrate fără pierderi | F1 |
| **F3** | Contract v2 în aplicație | Importator v2 atomic (mai multe pachete), randarea segmentelor și a tipurilor de itemi, persistența încercărilor | Fixture-ul v2 importat și parcurs complet în Playwright | F2 |
| **F4** | Motorul pedagogic | `scheduler.js`, `mastery.js`, `session.js`, ecranul „Astăzi”, diagnostic, deblocare pe stăpânire | Testele unitare ale motorului; sesiune completă offline | F3 |
| **F5** | Elocvență și simulări | Exerciții de scriere cu rubrici și exemple, metrici de suprafață, motorul de simulări, vocabular | Teste pentru simulări și rubrici; verificare manuală pe telefon | F4 |
| **F6** | Redesign UX | Navigarea nouă, accesibilitate (D9–D11), notițe și marcaje, căutare în text | A2–A5 trecute; axe fără încălcări serioase | F3 (paralel cu F4–F5) |
| **F7** | Primul modul pilot de conținut | 1 modul complet (recomandat: „Învățare eficientă și metacogniție”, fiind transversal și verificabil), cercetat după `RESEARCH_PROTOCOL.md` | G1–G6 trecute; recenzie a proprietarului (uz privat) | F3, skilluri |
| **F8** | Migrarea selectivă a materialelor Gemini | Importator KnowledgeBase-v2 → v2 (`draft`), reconstrucția modulelor prioritare după decizia din `EXISTING_CONTENT_AUDIT.md` | Fiecare modul trece porțile înainte de activare | F7 |
| **F9** | Publicare GitHub Pages | Activare Pages din `main`, test pe dispozitive reale | Checklistul manual al proprietarului | F2–F6 |

**Ordinea recomandată:** F2 → F3 → F4 ∥ F6 → F5 → F7 → F8 → F9. Conținutul vine după siguranța datelor și motor, pentru că un conținut bun pe o aplicație care pierde progresul își pierde valoarea.

**Estimare de efort:** neprecizată în ore. Depinde de cota disponibilă și de reviziile proprietarului. Etapele sunt dimensionate să încapă în câte o sesiune sau câteva sesiuni Claude Code.
