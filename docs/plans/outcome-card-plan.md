# Outcome-card plan: one description per outcome card, and one source for the skin rules text

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `outcome.show(outcome, status, extra?, arcEnd?, arcCard?)` takes five positional arguments, three of which only occur in four combinations, and its branching is untested DOM code. It takes one `OutcomeCard` value, and what it decides moves into a pure, tested function. The skin skirmish's rules text, restated in `skinScreen.ts` (help lines, intro card, legend), gets one named source.

**Architecture:** (a) `src/app/skinModel.ts` (pure, already holds the skin view model) gains the skin rules strings as named constants plus the small builders that compose them: the help lines, the intro paragraph and the legend. `skinScreen.ts` builds from them. (b) `src/ui/outcome.ts` gains `type OutcomeCard = {kind:"standalone"} | {kind:"week", extra} | {kind:"arc", label, card?}` and a pure `outcomeCardView(outcome, status, card)`, beside the existing pure `skirmishCard`. `createOutcomeOverlay().show(outcome, status, card)` only paints the view. `battleScreen.ts` builds the `OutcomeCard`.

**Tech Stack:** TypeScript, three.js, Vite, vitest, plain DOM. Run everything through `mise` (`mise exec -- npx vitest run <file>`, then `mise run check`).

**Spec:** the grilling decisions below (no separate spec). Terms are in `GLOSSARY.md`. Candidate 6 of the architecture review of 2026-12-01.

## Decisions settled with Tracy

1. Two small pieces, one commit each: the skin rules text first (Task 1), then the outcome card (Task 2). `hud.ts`, `help.ts` and `showSkirmish` are out of scope; `showSkirmish(outcome, extra)` is already narrow and keeps its own method.
2. `show(outcome, status, card: OutcomeCard)`. The union makes the combinations that never occur (`extra` with `arcCard`) unwritable. `battleScreen.ts` builds the value.
3. What `show` decides moves into pure `outcomeCardView(outcome, status, card)`: title and summary, the reason lines, which buttons show and the Next label, whether the compare table and carry rows show, and the stats line. The overlay only paints it. The compare table, carry rows and "meaning" box stay DOM code in the overlay.
4. The skin rules text: named string constants in `skinModel.ts`, built into the help lines, the intro and the legend. **No player-facing wording changes.** Only the bursting sentence is word-for-word shared today; it becomes one constant. The goal, move and inflamed sentences stay as worded in each place (each is its own constant).
5. **Strings are named constants, and tests import the constant, never a string literal** (Tracy's rule: better for tests and for a future i18n pass). Because a constant compared with itself cannot catch rewording, Task 1 also diffs the old text against what the new code builds, once, by hand, and the report says so.
6. Order: the skin rules text, then the outcome card. Each ends with `mise run check` run alone.

## Global Constraints

- Branch `refactor/outcome-card` (main is the default branch). Conventional commits, one commit per task. No tag, no version bump, no push. No worktrees.
- Behaviour is unchanged: every card shows the same text, the same buttons and the same stats line as before; every skin screen shows the same words. Existing tests stay green; change one only where a task says so. `src/sim` is untouched.
- No module imports `three`. Test files may not import three (lint). `skinModel.ts` and the new view function stay pure (no `window`, no `document`).
- Player-facing text says "disease", never "character". No screen is monochrome.
- There is no DOM test environment. Logic goes in pure functions with unit tests; wiring is checked by eye and the report says exactly what was and was not checked. Never skip a test for lack of a test file: create it.
- Run Prettier only on files you edit (`mise exec -- npx prettier --write <files>`, unquoted list), never `mise run format`. Run `mise run check` alone before each commit.

## Review Focus

1. Every skin string the player sees is character-for-character what it was: help lines, intro paragraph (including the name interpolation), legend (Task 1). Compare old against new text by hand.
2. Tests import the named constants and assert the screens' builders use them; no copied string literals (Task 1, Task 2).
3. `outcomeCardView` returns, for each of the four combinations (standalone, week, arc, arc with card), exactly what the old `show` set: title, summary, reasons, carry rows shown or not, Next/again/fresh visibility and Next label, stats text and its visibility (Task 2).
4. The caller maps the old arguments to the same combination: `extra` set is a week (it won the Next label before, so it wins here); else `arcEnd` set is an arc, with a card only for the tutorial; else standalone. Confirm `extra` and `arcEnd` are never both set in `battleScreen.ts` (Task 2).
5. By eye: a standalone `?mode=battle` outcome, a campaign fight's outcome with Next, and Arc 1 Part B's table and its Finish button; the skin intro, its help, and its legend (Tasks 1 and 2).

---

### Task 1: The skin rules text

**Files:**
- Modify: `src/app/skinModel.ts`, `src/app/skinScreen.ts`, `src/app/skinModel.test.ts` (create it only if it does not exist)

- [ ] **Step 1: Capture the old text.** Before editing, copy the exact strings from `skinScreen.ts` (`SKIN_HELP`, the intro paragraph at the `intro.show` call, the legend) into your notes. You will compare against them at Step 5.
- [ ] **Step 2: Write the failing tests.** Export from `skinModel.ts` named string constants for each rule sentence (goal, move, bursting, inflamed, and the sentences the intro uses) and three builders: `skinHelpLines()` (the four `[label, text]` pairs), `skinIntroParagraph(acnesName)` and `skinLegend(acnesShort)`. Tests import the constants and assert: each help line's text is the constant; the bursting constant appears in both the help lines and the intro paragraph; the legend and intro take the organism names they are given. No string literal copied from the old text appears in the tests.
- [ ] **Step 3: Run** `mise exec -- npx vitest run src/app/skinModel.test.ts`. Expect failure.
- [ ] **Step 4: Implement.** Move the text, unchanged, into the constants and builders; `skinScreen.ts` calls the builders (`createHelp(ui, { lines: skinHelpLines() })`, the intro's paragraph, the legend) and loses its inline copies. Do not change a word.
- [ ] **Step 5: Prove the wording is unchanged.** Write a throwaway script or test (not committed) that prints the old strings from Step 1 beside what the new builders return (with the real organism names) and shows they are equal. Report that you did it.
- [ ] **Step 6: Run** the test file, then `mise run check`.
- [ ] **Step 7: Commit** `refactor(app): the skin rules text has one named source`.

---

### Task 2: `OutcomeCard` and `outcomeCardView`

**Files:**
- Modify: `src/ui/outcome.ts`, `src/ui/outcome.test.ts`, `src/app/battleScreen.ts`

- [ ] **Step 1: Write the failing tests** in `outcome.test.ts` for `outcomeCardView(outcome, status, card)` for each combination: standalone (again and fresh show, Next hidden), week (Next shows with `extra.nextLabel`, again and fresh hidden, the stats line carries "You start next with N energy" unless `lastWeek`), arc without a card (Next shows with the arc's label), arc with a card (summary from the card, carry rows and stats hidden). Also the backup heading (`reason: "backup"`), the reason lines (`ENDED` and `BACKUP_REASON`), and the unharmed and tissue-lost stats. Assert against the exported named constants (`GRADE`, `ENDED`, `BACKUP_REASON`, `outcomeHeading`); export `ENDED` and `BACKUP_REASON` if needed. Never a copied string literal.
- [ ] **Step 2: Run** the file. Expect failure.
- [ ] **Step 3: Implement.** Add the `OutcomeCard` union and `outcomeCardView`, copying `show`'s logic exactly (title, summary, reasons, carry rows shown, next, again and fresh, replay always shown, the stats line and whether it shows). `show(outcome, status, card)` calls the view and paints it; the compare table, carry rows and meaning box stay DOM code. Update `battleScreen.ts`'s one call to build the `OutcomeCard` (`extra` wins, then `arcEnd`, with the tutorial's card). Name any new string as a constant.
- [ ] **Step 4: Run** the test file, then `mise run check`.
- [ ] **Step 5: By eye** (`pitchfork start web`, `http://localhost:5199/`): `?mode=battle` to an outcome card; a campaign fight's outcome with Next; Arc 1 Part B's table and Finish button; the skin intro, help and legend. Report what you saw and what you could not check.
- [ ] **Step 6: Commit** `refactor(ui): an outcome card is one described value, decided by a tested function`.

---

### Task 3: Backlog

- [ ] Add a "Outcome card and skin rules (after the narrowing)" section to `docs/backlog.md` with what Tasks 1 and 2 left (wording of the skin help, intro and legend still differs between places; other screens' copy is still inline; anything the by-eye pass could not reach). Commit `docs: log what the outcome-card work left`.
