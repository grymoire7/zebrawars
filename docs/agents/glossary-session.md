# Glossary session prompt

A reusable prompt for populating `GLOSSARY.md` one cluster of terms per session. Clear context between clusters; `GLOSSARY.md` is the only memory that carries over. Fill in the two bracketed lines and paste everything below the rule.

---

/grill-with-docs

I'm populating GLOSSARY.md for this brown-field repo, one cluster of terms per session. I clear context between clusters, so GLOSSARY.md is the only memory that carries over.

**This session's cluster:** [CLUSTER NAME]
**Terms to start from:** [TERM, TERM, TERM]

Before you ask me anything:

1. Read GLOSSARY.md (what's already settled), CLAUDE.md, and .codesight/wiki/index.md for orientation.
2. For each starting term, plus any related terms you find, search the code in src/ (identifiers, types, UI strings) and docs/specs, docs/internal, GLOSSARY.md and CHANGELOG.md. For each term, report where it's used, in what sense, and what synonyms or competing words appear.
3. Present that as a short table of candidates and conflicts. A conflict is one word with several meanings, several words for one meaning, or code that disagrees with the docs or the glossary. Don't write anything to GLOSSARY.md yet.

Then grill me:

- One question at a time, with your recommended answer. Facts you can find in the repo are your job; only ask me for decisions.
- Be opinionated. Pick one canonical term and put the others under `_Avoid_`.
- Stay inside this cluster. If a term from another cluster comes up, note it and park it under "Parked for later" in your final summary.
- As each term is resolved, update GLOSSARY.md immediately, in the existing format. Keep definitions to one or two sentences, with no implementation details and no general programming terms.
- Player-facing text says "disease" and never "character". "Character" stays only as an internal term, so record that as a glossary decision.
- Don't change code or specs. Log any rename the code needs in docs/backlog.md under a "Glossary alignment" heading, with the file locations. Don't fix it now.
- Offer an ADR only if a decision is hard to reverse, surprising without context, and a real trade-off. Expect few or none.

When we're done, summarize: terms added or changed, conflicts resolved, renames logged in the backlog, and terms parked for later clusters. Don't commit unless I ask. When I do ask, use a conventional commit such as `docs: glossary for [cluster]`.

---

## Clusters

- Disease vs. character, and turn vs. round vs. week (terms: disease, character, pathogen, turn, round, week, phase)
- Immune cells and pathogens
- Battle mechanics: tissue, energy, board, danger meter
- Campaign and life phases: activity, doctor visit, outcome, grade
- Clinical terms
