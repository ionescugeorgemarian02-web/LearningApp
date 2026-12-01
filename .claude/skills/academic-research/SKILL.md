---
name: academic-research
description: Find and verify academic sources for LearningApp content (leadership, management, psychology, negotiation, rhetoric, learning science) and record them as source entries with DOI, locator, access level, evidence type and reuse rights. Use this whenever a lesson, claim, concept or curriculum decision needs a source, whenever someone cites a study, book or author, or asks "is there evidence for X" — even if they do not say "research". Not for judging whether a sentence follows from a source (use evidence-auditor).
---

# Academic research for LearningApp

Goal: every important factual statement in the app can be traced to a source that was actually consulted. Research serves learning: collect the few strongest sources that answer the question, not a bibliography.

## Workflow

1. **Frame the question** as a checkable proposition ("Does spaced practice improve delayed recall compared with massed practice in adults?"). Note population, outcome and setting relevant to industrial teams and managers.
2. **Search in this order**, stopping when the question is answered with adequate evidence:
   - OpenAlex MCP `search_works` with `search_in: "title"` for known titles; keyword mode for topics (author names are not matched in keyword mode — put the title words in the query). Prefer `types: ["review"]` for syntheses.
   - PubMed MCP for biomedical/psychological topics (stress, sleep, emotion, health).
   - Official publisher/university pages, OpenStax, Wikisource/Perseus for classics, via web search when connectors cannot answer.
3. **Prefer evidence in this order**: meta-analysis / systematic review → large or replicated primary studies → university textbooks (consensus summaries) → original books → practitioner talks (expert practice only) → historical/philosophical texts (classified separately, never as experimental evidence).
4. **Read what you cite.** Abstract-only access supports only what the abstract states; mark `access: "abstract-only"`. Never invent pages, quotes, percentages, sample sizes or results. If a number matters and you cannot see it in the source, write "neverificat la sursa primară" and keep it out of learner-facing text.
5. **Record each source** in the content contract (`docs/DATA_CONTRACT.md`, collection `sources`): authors, original title, year, DOI (bare `10.x/...`), https URL, kind, access, sections consulted, method (for empirical work), limitations, `rights.licenseId` (license of the cited work), `reuse`, `verifiedAt` (today). A source that is `unavailable`, has no consulted sections, or whose consulted sections do not include the claim's `locator` cannot support a claim declared verified.
6. **Check metadata deterministically** when you hold a Crossref/OpenAlex record: `python3 -I scripts/doi_check.py <source.json> <record.json>` (or `.claude/skills/academic-research/scripts/doi_check.py` in the repo). Exit 0 only when title, year and first author (and DOI, if the source has one) were present on both sides and agree; 1 = mismatch; 4 = **incomplete** (a field is missing on either side: say "verificare incompletă", never "consistent"); 3 = not run (offline); 2 = unreadable input.

## Rights (decide before using content)

- OpenStax *Organizational Behavior* and *Principles of Management* are CC BY-NC-SA 4.0 (verified 2026-12-01): `reuse: "adapt-noncommercial"`; never adapt them into a commercial pack. Link and paraphrase ideas in original wording instead.
- Copyrighted books and talks: `link-only` or `quote-short`; summarise ideas in your own words, attribute, avoid close paraphrase of structure.
- Public-domain originals (e.g. Epictetus, Aristotle): the original is free; a modern translation may not be — record the translation's license.

## Output

Return a short table: proposition → best sources (with DOI/URL) → what each actually supports → limits → evidence type. Flag gaps honestly ("nu am găsit meta-analize; doar studii primare mici").

## Limits of this skill

A source existing does not confirm the claim; hand the claim + sources to `evidence-auditor`. Same-model checking is not independent academic review.
