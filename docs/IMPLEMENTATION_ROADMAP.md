# Planul de implementare

Până la F3C, fiecare etapă s-a livrat pe o ramură separată, cu un PR draft. De la integrarea F3C, proprietarul a decis lucrul direct pe `main` (commit și push direct, fără PR). Fiecare etapă se încheie cu un raport de porți (`QUALITY_GATES.md`).

| Etapa | Obiectiv | Livrabile | Criteriu de ieșire | Depinde de |
|---|---|---|---|---|
| **F1 (făcută, integrată: PR #11)** | Audit, arhitectură, standarde, skilluri | `docs/*`, `tools/*`, `.claude/skills/*`, teste | Documentație și teste trecute; PR draft | — |
| **F2 (făcută, integrată)** | Fundația de date și siguranța progresului | `store.js`, `idb.js`, `backup.js`, `safety-ui.js` (IndexedDB atomic, carantină, recuperare, `persist()`, backup verificat), migrarea progresului din `localStorage`, corectarea D1–D3. **Rămase pentru etapele următoare:** D6–D8 și CSP | Testele din `TEST_STRATEGY.md` §3 (1, 2, 4) trec; date existente migrate fără pierderi (verificat în browser, de la versiunea veche) | F1 |
| **F3 (făcută, integrată: F3A, F3B, F3C)** | Contract v2 în aplicație | Validator comun (F3A); importator v2 atomic, mai multe pachete (F3B); randarea tuturor celor 8 tipuri de itemi, persistența încercărilor legate de revizii, simulări ramificate, misiuni, autoevaluare pe rubrică, progres v2 (F3C) | Fixture-ul v2 importat și parcurs complet în Playwright | F2 |
| **F4 (implementată pe `main`; validare pe telefon real în așteptare)** | Motorul pedagogic | `scheduler.js`, `mastery.js`, `session.js`, `diagnostic.js`, `today-ui.js`; ecranul „Astăzi”, diagnostic pe module, deblocare pe stăpânire; progres v3 | Testele unitare ale motorului; sesiune completă offline (Playwright, telefon emulat) — trecute. Rămâne: verificare pe Android real și calibrarea pragurilor pe date reale | F3 |
| **F5** | Elocvență și simulări | Exerciții de scriere cu rubrici și exemple, metrici de suprafață, motorul de simulări, vocabular | Teste pentru simulări și rubrici; verificare manuală pe telefon | F4 |
| **F6** | Redesign UX | Navigarea nouă, accesibilitate (D9–D11), notițe și marcaje, căutare în text | A2–A5 trecute; axe fără încălcări serioase | F3 (paralel cu F4–F5) |
| **F7** | Primul modul pilot de conținut | 1 modul complet (recomandat: „Învățare eficientă și metacogniție”, fiind transversal și verificabil), cercetat după `RESEARCH_PROTOCOL.md` | G1–G6 trecute; recenzie a proprietarului (uz privat) | F3, skilluri |
| **F8** | Migrarea selectivă a materialelor Gemini | Importator KnowledgeBase-v2 → v2 (`draft`), reconstrucția modulelor prioritare după decizia din `EXISTING_CONTENT_AUDIT.md` | Fiecare modul trece porțile înainte de activare | F7 |
| **F9** | Publicare GitHub Pages | Activare Pages din `main`, test pe dispozitive reale | Checklistul manual al proprietarului | F2–F6 |

**Ordinea recomandată:** F2 → F3 → F4 ∥ F6 → F5 → F7 → F8 → F9. Conținutul vine după siguranța datelor și motor, pentru că un conținut bun pe o aplicație care pierde progresul își pierde valoarea.

**Estimare de efort:** neprecizată în ore. Depinde de cota disponibilă și de reviziile proprietarului. Etapele sunt dimensionate să încapă în câte o sesiune sau câteva sesiuni Claude Code.
