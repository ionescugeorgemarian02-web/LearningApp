---
name: romanian-editor
description: Check and correct Romanian text in LearningApp (lessons, exercises, feedback, UI strings, documentation) for correct diacritics (ș, ț with comma below), Romanian quotation marks, natural professional register, consistent management terminology, unnecessary anglicisms, overlong sentences and absolute claims. Use whenever Romanian content is written, imported, translated or reviewed, including Gemini/AI output, even if the user only asks to "fix the text" or "translate". Does not judge factual accuracy (evidence-auditor).
---

# Romanian editor

## Steps

1. Run the deterministic linter first (it is cheap and catches what eyes miss):
   `python3 -I scripts/ro_lint.py <file.json|file.md|file.txt> [--json]`
   (in the repo: `.claude/skills/romanian-editor/scripts/ro_lint.py`). For JSON it checks every string value.
   Errors: cedilla diacritics (the wrong code points U+015E, U+015F, U+0162, U+0163), non-NFC text, mojibake. Warnings: straight quotes in prose, double spaces, sentences > 35 words, anglicisms from `references/terminology.md`, absolute words.
2. Fix errors mechanically; review warnings with judgement — some English management terms are standard (keep them in parentheses after the Romanian term on first use).
3. Read for register: clear, direct, respectful professional Romanian; second person singular for learner instructions ("Formulează…"), no bureaucratic padding, no calques ("a face sens" → "are sens"; "a adresa o problemă" → "a aborda/trata o problemă").
4. Keep original book/study titles, author names and bibliography in the original language.
5. Report changes as a short list (before → after) for anything beyond mechanical fixes.

## Why these rules

Cedilla characters are a different Unicode code point and break search and sorting; NFC normalisation keeps identical-looking strings comparable; long sentences and anglicisms raise the reading load on a phone screen without adding meaning.
