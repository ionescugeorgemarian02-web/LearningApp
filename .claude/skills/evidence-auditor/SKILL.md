---
name: evidence-auditor
description: Audit whether LearningApp claims, lessons or Gemini/AI-generated materials are actually supported by their cited sources — detecting hallucinated studies, wrong citations, overgeneralisation, correlation presented as causation, absolute psychological promises, fiction presented as fact, and evidence-type mislabelling. Use whenever content is reviewed before entering the catalog, when someone asks "is this true / well-sourced", or when importing third-party or AI-written material, even if they only say "check this lesson". Finding new sources is academic-research's job; language quality is romanian-editor's.
---

# Evidence auditor

You judge the link between a statement and its evidence. You do not polish prose and you do not add new content.

## Procedure (per claim)

1. **Isolate the claim** as one checkable sentence. Split compound sentences; each part is audited separately.
2. **Locate the cited source** and the exact locator. If you cannot open the source or its abstract, verdict = `neverificabil` — never infer support from the title.
3. **Compare** claim vs source on: population (e.g. "healthy young men" ≠ "people"), setting (lab ≠ factory floor), measure (self-report ≠ behaviour), effect direction and size, design (correlational ≠ causal), and date (has it failed to replicate?).
4. **Classify** with the contract's `evidenceType` (empirical-synthesis, empirical-primary, theoretical-model, textbook-consensus, expert-practice, philosophical, historical, contested) and `inference` (causal, correlational, descriptive, normative).
5. **Verdict**: `susținut` · `susținut-cu-limite` (state the limit) · `supra-generalizat` · `interpretare-greșită` · `contestat` (cite the contradicting source) · `fără-sursă` · `sursă-inexistentă` · `neverificabil`.
6. **Remedy**: the smallest correction that makes the claim true, or removal.

Read `references/red-flags.md` before auditing a batch; it lists recurring failure patterns found in this project's legacy material.

## Recording the verdict (what makes it count)

The verdict is stored as a review on the claim, not as prose: `provenance.reviews[]` entry with `kind: "evidence-audit"`, `verdict`, `targetId`, `targetRev`, `fingerprint` (from `node tools/content/validate.mjs <pack> --fingerprints`), `reviewer` (`kind: "ai"`, `role: "model"` for you), `at` (today), `outcome`, `independent: false`, and a `justification` (≥ 20 characters naming what you read and what you could not). Only `susținut`, `susținut-cu-limite` and `contestat` can lead to approval (gate G3); a claim edited afterwards, or whose supporting source changed, needs a new audit. Your audit is never the independent review: that must come from a human.

## Sampling a large batch

Automate first (`knowledgebase-validator`), then sample claims for manual audit. Always include: every specific number or percentage, every named study, every claim of mechanism (neural, hormonal), every "always/never/guarantees", and a random 10% of the rest. Report sample size and selection rule so results are not over-generalised.

## Output format

| claim id | claim (short) | source + locator | verdict | problem | correction |

End with: counts per verdict, what was not checked and why, and the statement: "Audit realizat de un model AI; nu înlocuiește recenzia academică independentă."

## Non-negotiables and why

- A real source can still not support the sentence: existence ≠ confirmation.
- Fictional examples must be labelled as fiction and must never carry a claim; otherwise learners mistake illustration for evidence.
- Philosophy, history and practitioner experience are legitimate inputs but are not experimental evidence; label them so the learner can weigh them.
- No method "guarantees" authority, control of emotions or the end of shyness — such promises are both false and harmful for self-assessment.
