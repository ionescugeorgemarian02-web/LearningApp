---
name: learning-science
description: Design LearningApp curriculum, lessons, exercises, reviews and progression using evidence from learning science (retrieval practice, spacing, interleaving, worked examples, feedback, transfer, deliberate practice, metacognition). Use whenever planning modules or a year-long training path, choosing exercise types, setting review intervals or mastery thresholds, writing feedback, or deciding how progress is measured — even when the request sounds like "make a lesson about X". Not for checking whether domain claims are true (evidence-auditor) or for the eloquence drills catalogue (articulation-training).
---

# Learning science for LearningApp

The app trains adults (industrial managers) daily, offline, without an LLM at runtime. Design for durable, transferable competence, not for time spent or streaks.

## Design rules and their reasons

1. **Retrieval before re-reading.** Every lesson ends with retrieval items, and reviews are mostly retrieval, because practice testing improves long-term retention more than restudy (Roediger & Karpicke 2006, doi:10.1111/j.1467-9280.2006.01693.x; Adesope et al. 2017, doi:10.3102/0034654316689306; Dunlosky et al. 2013, doi:10.1177/1529100612453266).
2. **Space reviews**, expanding after success and contracting after failure (Cepeda et al. 2006, doi:10.1037/0033-2909.132.3.354). Cap daily reviews so the habit survives.
3. **Interleave related but confusable topics** in review sessions (e.g. negotiation tactics vs manipulation tactics); the benefit depends on similarity between categories (Brunmair & Richter 2019, doi:10.1037/bul0000209). Do not interleave during first exposure to a new concept.
4. **Worked examples first, then fading** for novices; switch to problems as competence grows (Atkinson et al. 2000, doi:10.3102/00346543070002181).
5. **Explanatory feedback on every option**, about the task and the process, not the person (Hattie & Timperley 2007, doi:10.3102/003465430298487).
6. **Train transfer explicitly**: each module needs items set in a different context than the lesson (other department, other hierarchy level), because far transfer is not automatic (Barnett & Ceci 2002, doi:10.1037/0033-2909.128.4.612).
7. **Deliberate practice is useful but not magic.** Its share of performance variance differs by domain and is modest in professions (Macnamara et al. 2014, doi:10.1177/0956797614535810). Never promise mastery from hours.
8. **Counter fluency illusions.** Learners misjudge learning after easy re-reading (Bjork, Dunlosky & Kornell, doi:10.1146/annurev-psych-113011-143823). Ask for a confidence rating before showing the answer and compare it with correctness.
9. **Habits take variable time** (Lally et al. 2009, doi:10.1002/ejsp.674): do not promise "21 days"; tie missions to stable cues in the work routine.

## Progress model (what the engine computes)

- Mastery per competency comes from scored objective items, weighted toward recent attempts and retention checks (≥ 1 day later), plus transfer items. Time-on-app is displayed but never used for promotion.
- A module unlocks when prerequisite competencies reach the module's `masteryThreshold` on retention + transfer items, not on lesson completion.
- Open answers (rewrites, arguments) are self-assessed against a rubric with strong and weak exemplars. The app never claims to grade them semantically.

## Item-type choice

Read `references/item-design.md` before writing items: it maps learning goals to the contract's item types and lists the checks each item needs.

## Daily session template (≈ 20–30 min, adjustable)

1. Due reviews (cap 15–20 cards/items, interleaved).
2. One new segment or worked example + 3–5 retrieval items.
3. One applied drill (scenario, simulation step or eloquence drill).
4. Optional: mission check-in or journal prompt tied to the competency.
