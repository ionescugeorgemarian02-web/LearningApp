# LearningApp — instrucțiuni pentru sesiuni Claude Code

Citește întâi `docs/PROJECT_STATUS.md` (punctul de reluare) și `docs/PROJECT_RULES.md` (constrângeri absolute).

- Comunicarea cu proprietarul: în română, fără jargon neexplicat. Proprietarul lucrează doar de pe telefon.
- Nu lucra pe `main`. Folosește o ramură nouă și deschide un PR draft.
- Nu adăuga materiale private în repository; repository-ul și site-ul sunt publice.
- Verificări înainte de a raporta: `npm run check`, `npm test`, `npm run test:py`, iar pentru schimbări de stocare sau UI `npm run test:e2e` (Playwright, Chromium emulat). Nu raporta testarea pe Android sau iOS reale dacă nu ai făcut-o.
- Skilluri de proiect: `.claude/skills/` (academic-research, evidence-auditor, learning-science, articulation-training, romanian-editor, knowledgebase-validator, learningapp-engineering).
- Actualizează `docs/PROJECT_STATUS.md` la finalul fiecărei sesiuni de lucru.
