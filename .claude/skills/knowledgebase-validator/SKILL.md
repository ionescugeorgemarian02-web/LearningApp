---
name: knowledgebase-validator
description: Run LearningApp's deterministic data validators — the content-contract v2 validator for content packs and the read-only audit of the legacy Gemini KnowledgeBase-v2 export — and interpret their reports (schema, identifiers, duplicates, broken references, dependency cycles, simulation graphs, rights, diacritics). Use before any import, merge, catalog publication or content review, whenever JSON content is created or changed, or when someone asks whether the knowledge base is "valid", "complete" or "ready". Never use an LLM judgement where these scripts can decide.
---

# Knowledge-base validator

## Which tool

| Situation | Command (repo) | Command (packaged skill) |
|---|---|---|
| A content pack in the v2 contract | `node tools/content/validate.mjs <pack.json> --mode authoring` | `node scripts/validate.mjs <pack.json> --mode authoring` |
| Before the pack can enter the active catalog | `node tools/content/validate.mjs <pack.json>` (mode `catalog`) | same with `scripts/` |
| Legacy Gemini export (folder mirror) | `python3 -I tools/legacy_kb_audit.py <kb_dir> --out report.json` | `python3 -I scripts/legacy_kb_audit.py ...` |

Exit codes: 0 valid, 1 invalid, 2 usage error. The legacy audit always exits 0 when it ran; read its `summary`.

## How to report

1. Quote the exact counts from the script output; never round "0 errors" into "valid content" — the validator checks structure, not truth.
2. Group errors by cause (e.g. "86 lessons reference missions that do not exist") and name the smallest fix.
3. Separate clearly: **automated result (complete coverage)** vs **manual/academic sample (partial)**.
4. If a script could not run (missing Node/Python/jsonschema), say "NEEXECUTAT" and why. A test not executed is not a test passed.

## Rules the validator enforces (contract v2)

Stable typed ids (`src.`, `clm.`, `con.`, `cmp.`, `trk.`, `mod.`, `les.`, `itm.`, `crd.`, `sim.`, `mis.`, `rub.`, `trm.`); every reference resolves to the right collection; no cycles in prerequisites; single-choice has exactly one correct option and every option has feedback; open answers are never auto-graded and need strong + weak exemplars; explanatory lesson segments link claims; fiction never carries claims; simulations are fictional, reachable, acyclic, with ≥ 2 endings; rights distribution of each entity is at least the pack's; AI-created content cannot be `approved` without an independent approved review; Romanian text uses ș/ț, NFC, no HTML.

Details and field definitions: `docs/DATA_CONTRACT.md`.

## Never

Do not modify or delete the original legacy files; work on a copy. Do not "fix" data silently to make validation pass — report and fix at the source with a revision bump (`rev`).
