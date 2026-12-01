---
name: learningapp-engineering
description: Architecture, implementation, UI, offline/PWA, storage, import, security and release rules for the LearningApp repository (vanilla JS PWA on GitHub Pages, IndexedDB, content packs). Use for any code change, refactor, bug fix, design implementation, service-worker or storage change, test, or deployment question in this repo — even small ones — so changes respect the project's no-framework, no-server, offline-first, phone-only-owner constraints.
---

# LearningApp engineering

Read `docs/ARCHITECTURE.md` and `docs/PROJECT_RULES.md` before structural changes; `docs/CURRENT_APP_AUDIT.md` lists known defects with file:line references.

## Constraints (and why)

- **Static, no build step, no runtime dependencies.** The owner works only from a phone and has no server; GitHub Pages must serve files as committed. Dev-only tools must run with plain `node`/`python3`.
- **Offline-first.** Everything needed for a training session is cached by `sw.js` or stored in IndexedDB. Bump the cache version in `sw.js` whenever a shell file changes, and add new shell files to `ASSETS`.
- **No private content in the repo.** The repo and the Pages site are public. Private packs are imported locally from a file; never commit them, never add them to the cache list.
- **Never break progress.** Progress is keyed by stable content ids; schema changes require a migration function with tests and a backup before migration. Corrupt data is quarantined, not overwritten.
- **No LLM at runtime** and no network calls except fetching the app's own static files.
- **Security**: render text with `textContent` only (no `innerHTML` with content), validate every imported file before storing it (`tools/content/contract.mjs`), allow only https links opened with `rel="noopener noreferrer"`, keep a strict meta CSP (`default-src 'self'`).
- **Branches**: never commit to `main` directly; work on a feature branch and open a draft PR.

## Before you finish any change

1. `npm run check` and `npm test` (Node ≥ 20) and `python3 -I -m unittest discover -s tests -p 'test_*.py'`.
2. For UI changes, run the app (`python3 -m http.server 8000`) and a Playwright smoke test at a phone viewport (e.g. Pixel 7): no console errors, no horizontal overflow, works offline after first load.
3. Check accessibility basics: focus visible, labels on inputs, touch targets ≥ 44 px, text ≥ 14 px on mobile, contrast ≥ 4.5:1.
4. Report what was executed and what was not; never declare "production-ready" without evidence.
