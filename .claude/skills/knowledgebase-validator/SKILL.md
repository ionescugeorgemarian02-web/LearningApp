---
name: knowledgebase-validator
description: Run LearningApp's deterministic data validators — the content-contract v2 validator for content packs (structure, references, G3 evidence gate, review binding, rights/licensing, retirement, authoring-vs-catalog boundary) and the read-only audit of the legacy Gemini KnowledgeBase-v2 export — and interpret their reports. Use before any import, merge, catalog publication or content review, whenever JSON content is created or changed, or when someone asks whether the knowledge base is "valid", "complete", "approved" or "ready". Never use an LLM judgement where these scripts can decide.
---

# Knowledge-base validator

## Which tool

| Situation | Command (repo) | Command (packaged skill) |
|---|---|---|
| Pack in progress (`pack.channel: "authoring"`) | `node tools/content/validate.mjs <pack.json> --mode authoring` | `node scripts/validate.mjs ...` |
| Pack that may enter the active catalog (`channel: "catalog"`) | `node tools/content/validate.mjs <pack.json>` (default mode is `catalog`) | same |
| Fingerprints to quote in review records | `node tools/content/validate.mjs <pack.json> --fingerprints` | same |
| Legacy Gemini export (folder mirror) | `python3 -I tools/legacy_kb_audit.py <kb_dir> --out report.json` | `python3 -I scripts/legacy_kb_audit.py ...` |

Exit codes: 0 valid, 1 invalid, 2 usage error. The legacy audit exits 0 when it ran; read its `summary`. `--today YYYY-MM-DD` fixes the date used for "not in the future" checks (tests, reproducible runs).

## What "valid" means here (and what it does not)

Valid = every rule below passed. It never means "true": the validator checks that the *process* for truth was followed and recorded.

1. **Boundary:** an unknown mode is rejected; the pack's declared channel must equal the mode (an authoring pack cannot be validated as catalog, or the reverse). In `catalog` every entity is `approved` (or a `retired` tombstone), and may only reference `approved` entities.
2. **G3 (claims):** a claim that is `reviewed`/`approved` needs a current `evidence-audit` review with verdict `susținut`, `susținut-cu-limite` or `contestat`; any other verdict blocks it. Abstract-only evidence allows only `susținut-cu-limite` and confidence below `high`.
3. **Usable evidence:** sources behind a verified claim must not be `unavailable`, must list consulted sections that include the claim's `locator`, and must carry a real, not-future `verifiedAt`.
4. **Reviews are bound** to `targetId` + `targetRev` + `fingerprint` (content *and* supporting sources) and carry date, reviewer (kind + role), outcome, `independent` and a justification. Any change to content or evidence makes the review stale; the latest decision per kind wins. AI-created content needs an independent *human* review; public needs domain/external expert; commercial needs an external expert plus a human `rights` review.
5. **Rights:** `licenseId` from the known table, no contradiction between license text and id, `derivedFrom` for adapted/quoted content, source `reuse` sufficient for the chosen distribution, NC/ND/ShareAlike/attribution respected, documented `permission` to override. Commercial distribution is blocked otherwise.
6. **Retirement:** every `retired` entity has an entry; `replacedBy` is an existing, active, same-collection entity, not self/chained/circular, able to inherit progress (same item type, shared competency/concept…); in catalog it must be `approved`.
7. **Never throws:** malformed input of any shape yields errors; an `eroare internă` in a report is a validator bug to report, not something to ignore.

Field-level details: `docs/DATA_CONTRACT.md` §9.

## The app uses the same validator (F3B)

The app's importer (`library.js`) calls this exact `validatePack(pack, {mode: 'catalog'})` on the owner's phone, offline, and additionally enforces update rules against the installed version (version must grow, `rev` cannot fall, entities cannot vanish or come back from `retired`, ids cannot clash with other packs or v1 material; `docs/DATA_CONTRACT.md` §10.2). So running `validate.mjs <pack> --mode catalog` before delivering a pack predicts the in-app result for a first import; an update can still be refused by the update rules. Never fork or re-implement these rules in the app: change `tools/content/` and its tests.

## How to report

1. Quote exact counts and the first errors per rule; group by cause and name the smallest fix.
2. Keep **automated result (complete coverage)** and **manual/academic sample (partial)** separate.
3. If a script could not run, say "NEEXECUTAT" and why. A test not executed is not a test passed.
4. Never edit content silently to make validation pass: change the content, bump `rev`, obtain a new review (the fingerprints will tell you what is stale).

Do not modify or delete original legacy files; work on a copy.
