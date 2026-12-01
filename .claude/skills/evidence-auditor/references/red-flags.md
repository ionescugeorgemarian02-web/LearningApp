# Red flags observed in LearningApp legacy material (audit 2026-12-01)

Each pattern below was found in the Gemini KnowledgeBase-v2 export. Check for it explicitly.

1. **Self-reported validation.** Batch reports claimed `jsonschema_library_used: true` while another report from the same pipeline stated no interpreter was available. Treat AI-written validation reports as claims, not evidence; rerun checks deterministically.
2. **Population overgeneralisation.** Example: Hupbach & Fieman (2012, doi:10.1037/a0030489) found enhanced recall under a cold-pressor stressor in men only; women's retrieval was unaffected. Legacy text generalised to "participants".
3. **Anachronistic reinterpretation.** Yerkes & Dodson (1908, doi:10.1002/cne.920180503) studied habit formation in mice under shock intensity; the "arousal–performance inverted U" is a later reformulation (Teigen 1994, doi:10.1177/0959354394044004). Attribute the modern model correctly.
4. **Second-hand numbers.** Figures quoted "via OpenStax" (e.g. percentages from Graham 1985, doi:10.1057/palgrave.jibs.8490443; Thomas & Schmidt 1976, doi:10.5465/255781) were not checked against the primary paper and titles were sometimes misquoted. Keep numbers out of learner text until checked at the primary source.
5. **Practitioner talk used as evidence.** YouTube talks (Voss, Greene, Willink, etc.) are `expert-practice` at most; they cannot support empirical claims.
6. **AI-authored guides listed as sources.** Internal AI study guides are not sources; any claim resting only on them is `fără-sursă`.
7. **Editorial notes inside learner text.** Strings like "Corecție epistemică față de v1" or "[unverified] Eliminată…" belong in audit metadata, not lessons.
8. **Absolute language.** "întotdeauna", "niciodată", "garantează", "100%", "control complet" — usually an overclaim.
9. **Unsourced specifics.** Precise durations or ranges ("10–21 de zile", "2–3 straturi") with no source.
10. **Correctly flagged controversies (keep the pattern).** Power posing (see Ranehill et al. 2015, doi:10.1177/0956797614553946), Stanford Prison Experiment, Mehrabian "7-38-55", "10,000 hours" were labelled disputed — good practice to preserve.
