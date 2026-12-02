# Life-model plan: split `lifeModel` by concept and test the panel assembly

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `src/app/lifeModel.ts` (930 lines, 49 exports) is split into four modules by concept, and `lifeScreen.model()` (about 135 lines of untested panel assembly) becomes a pure, tested function. The battle, outcome, summary and tutorial models stop depending on "the life model" for the odds and medication wording they share with it.

**Architecture:** Four modules replace `lifeModel.ts`, which is deleted (no barrel file): (a) `lifeOdds.ts`, the odds and medication wording (`weekOdds`, `weekOddsWith`, `exposureShift`, `oddsLabel`, `oddsText`, `luckLine`, `stillHardLine`, `medTone`, `medStateWord`, `medDoses`, `chargesText`, and what only they use); (b) `lifePlan.ts`, planning and picking (`placementCheck`, `energyAdvice`, `friendlyProblem`, `earliestDoctorSlot`, the pending-pick functions and types, `blockedTitle`, the card lines); (c) `lifeWeek.ts`, week play and week end (`lifeBeats`, `weekSummary`, `weekPlayStops`, `stopBanner`, `weekEndText`, `eventBanner`, `scoreLine`, `SkirmishPick`); (d) `lifeStatus.ts`, `lifeStatusModel`. Then `lifePanelModel.ts` exports a pure `lifePanelModel(input)` that returns the `LifePanelModel` the panel renders; `lifeScreen` calls it. The panel's types stay in `src/ui/lifePanel.ts` and `src/ui/statusStrip.ts`, and the app keeps importing them.

**Tech Stack:** TypeScript, three.js, Vite, vitest, plain DOM. Run everything through `mise` (`mise exec -- npx vitest run <file>`, then `mise run check`).

**Spec:** the grilling decisions below (no separate spec). Terms are in `GLOSSARY.md`. Candidate 4 of the architecture review of 2026-12-01.

## Decisions settled with Tracy

1. `lifeModel.ts` splits into four modules by concept (a to d above) and is deleted. No barrel file re-exports from it. The assignments above are the starting point; each function's final home follows from what uses it, and anything that does not fit cleanly is reported, not forced.
2. Shared helpers (`slotName`, `pct`, `particleCount`, the file-level constants) go in the module that uses them most; if two modules need one and that would make an import cycle, it goes in a small `lifeFormat.ts` instead. Say where each ended up.
3. `lifePanelModel(input)` is a pure function in its own module. Its input is the life state plus what the screen owns: the pending pick, the message, the banner, the beats, `standalone`, and the skirmish pick (plus anything else `model()` closes over; list it in the report). The screen's closures (`selOf`, `pickCard`, `placed`, `here`, `canBookBanner`) become derived values inside it or inputs.
4. The panel's types stay in `src/ui/lifePanel.ts` and `src/ui/statusStrip.ts`. The app builds to them; nothing moves to invert that.
5. `lifeModel.test.ts` is split to follow the modules, moving cases rather than rewriting them. New tests cover `lifePanelModel`: slot targets with a pick pending, the week-over summary, skirmish choices null when standalone, and the hint text.
6. Order: the four splits first, one commit each and no behaviour change; the panel model last.

## Global Constraints

- Branch `refactor/life-model` (main is the default branch). Conventional commits, one commit per task. No tag, no version bump, no push. No worktrees.
- Splits change no behaviour: every function keeps its body and signature. Existing tests move; none is weakened or deleted. `src/sim` is untouched.
- `lifeModel.test.ts` has `?raw` source-scanning tests (it reads `lifePanel.ts` and `lifeScreen.ts` as text). Keep each with the topic it checks, and make sure it still scans the file that now holds that code. After Task 5 `lifeScreen.ts` no longer builds the panel model, so any test scanning it for that must follow the code to `lifePanelModel.ts`.
- No module imports `three`. Test files may not import three (lint).
- Player-facing text says "disease", never "character". No screen is monochrome.
- There is no DOM test environment. Logic goes in pure functions with unit tests; wiring is checked by eye and the report says exactly what was and was not checked. Never skip a test for lack of a test file: create it.
- Run Prettier only on files you edit (`mise exec -- npx prettier --write <files>`, unquoted list), never `mise run format`. Run `mise run check` alone before each commit.

## Review Focus

1. Every moved function's body and signature are identical to the old one (diff the moved text); nothing was reworded (Tasks 1 to 4).
2. Every moved test still passes, and none was dropped or loosened; the count of cases before and after matches (Tasks 1 to 4).
3. No import cycle between the new modules; nothing outside the life screen imports a module for something that is not its concept (Tasks 1 to 4).
4. The `?raw` tests still scan the file that holds the code they check (Tasks 1 to 5).
5. `lifePanelModel` returns exactly what `model()` returned for the same state: compare the old `model()` against the new function line by line (Task 5, by eye on the life screen).

---

### Task 1: `lifeOdds.ts`, the odds and medication wording

**Files:**
- Create: `src/app/lifeOdds.ts`, `src/app/lifeOdds.test.ts`
- Modify: `src/app/lifeModel.ts`, `src/app/lifeModel.test.ts`, and every importer of the moved names (`battleModel.ts`, `outcomeExtra.ts`, `summaryModel.ts`, `tutorialModel.ts`, `lifeScreen.ts`, `src/ui/lifePanel.ts` if it imports any)

- [ ] **Step 1:** Move the odds and medication functions and what only they use into `lifeOdds.ts`, bodies unchanged. Move their test cases (`oddsText`, `medTone`, `weekOdds`, `weekOddsWith and exposureShift`, `medStateWord and chargesText`, `luckLine`, `stillHardLine`, and any other describe that tests only these) into `lifeOdds.test.ts`. Update importers.
- [ ] **Step 2: Run** the moved and importing test files, then `mise run check`. The case count (before and after) must match; say what it was.
- [ ] **Step 3: Commit** `refactor(app): the odds and medication wording moves out of lifeModel`.

---

### Task 2: `lifePlan.ts`, planning and picking

**Files:**
- Create: `src/app/lifePlan.ts`, `src/app/lifePlan.test.ts`
- Modify: `src/app/lifeModel.ts`, `src/app/lifeModel.test.ts`, importers

- [ ] **Step 1:** Move `placementCheck`, `PlacementCheck`, `energyAdvice`, `friendlyProblem`, `earliestDoctorSlot`, the pending-pick types and functions (`Pending`, `PickEffect`, `PickResult`, `NO_PENDING`, `tapActivity`, `tapSlot`, `selectActivity`, `clearPending`), `blockedTitle`, `earlyHomeCardLine`, `homeBy11Effect`, and what only they use. Move their tests (`friendlyProblem`, `placementCheck`, the trip, `pending pick`, `earliestDoctorSlot`, `energy hint`, `earlyHomeCardLine`, `game night in the UI model`, as they fit).
- [ ] **Step 2: Run** the moved and importing test files, then `mise run check`.
- [ ] **Step 3: Commit** `refactor(app): planning and picking move out of lifeModel`.

---

### Task 3: `lifeWeek.ts`, week play and week end

**Files:**
- Create: `src/app/lifeWeek.ts`, `src/app/lifeWeek.test.ts`
- Modify: `src/app/lifeModel.ts`, `src/app/lifeModel.test.ts`, importers (`run.ts` imports `SkirmishPick`)

- [ ] **Step 1:** Move `dayBeatLines`, `lifeBeats`, `weekPlayStops`, `stopBanner`, `StopBanner`, `WeekSummary`, `weekSummary`, `WeekEndText`, `weekEndText`, `SkirmishPick`, `eventBanner`, `scoreLine`, `energyDelta`, and what only they use. Move their tests (`lifeBeats and weekSummary`, `lifeBeats for the life event`, `weekEndText`, `scoreLine`, `weekPlayStops`, `stopBanner`).
- [ ] **Step 2: Run** the moved and importing test files, then `mise run check`.
- [ ] **Step 3: Commit** `refactor(app): week play and week end move out of lifeModel`.

---

### Task 4: `lifeStatus.ts`, and `lifeModel.ts` goes

**Files:**
- Create: `src/app/lifeStatus.ts`, `src/app/lifeStatus.test.ts`
- Delete: `src/app/lifeModel.ts`, `src/app/lifeModel.test.ts` (once empty)
- Modify: importers

- [ ] **Step 1:** Move `lifeStatusModel`, the status cells' helpers, and their tests (`the Medication status cell`, `lifeStatusModel`, `the life screen` if it checks the status). Anything left in `lifeModel.ts` goes to its natural module or to `lifeFormat.ts` (Decision 2); report where. Delete both `lifeModel` files once empty and fix the last importers.
- [ ] **Step 2: Run** `mise run check`. Report the total case count before the whole split and after; they must match.
- [ ] **Step 3: Commit** `refactor(app): the status strip model moves out of lifeModel, which goes`.

---

### Task 5: `lifePanelModel`, the panel assembly

**Files:**
- Create: `src/app/lifePanelModel.ts`, `src/app/lifePanelModel.test.ts`
- Modify: `src/app/lifeScreen.ts`

- [ ] **Step 1: Write the failing tests** for `lifePanelModel(input)`: with an activity picked, each slot not yet played has a `target` (`ok` and the first reason from `placementCheck`), and played slots do not; a pending slot is marked `pending`; the week-over case fills `summary` (landed, dodged, goal text, battle line) and mid-week leaves it null; `skirmish` is null when standalone and carries the choices and pick otherwise; the hint text for a pending slot, a picked activity, the rest pick, nothing picked, and a message (`Can't do that: ...`); `playLabel` and `playDayLabel` at day 0 and later; `endLabel` for standalone. Build states with `createLife` and `placeCard` as the existing tests do.
- [ ] **Step 2: Run** the new test file. Expect failure (module missing).
- [ ] **Step 3: Implement.** Copy `model()`'s body into `lifePanelModel`, unchanged except that the closed-over names become fields of the input or derived values (list them). `lifeScreen.model()` becomes a one-line call. Keep the `?raw` tests scanning the right file.
- [ ] **Step 4: Run** `mise run check`.
- [ ] **Step 5: By eye** (`pitchfork start web`, `http://localhost:5199/?mode=campaign`): the life screen shows the same hint, slot targets while an activity is picked, the pending slot, the week-over summary and the Lungs/Skin choice; standalone `?mode=life` has no skirmish choice. Report what you saw and what you could not check.
- [ ] **Step 6: Commit** `refactor(app): the life panel model is a tested function, not screen code`.

---

### Task 6: Backlog and docs

**Files:**
- Modify: `docs/backlog.md`

- [ ] **Step 1:** Log anything the work found and left (thin formatters worth merging, helpers that sit in `lifeFormat.ts` for lack of a better home, anything that did not fit the four modules).
- [ ] **Step 2: Run** `mise run check`.
- [ ] **Step 3: Commit** `docs: log what the lifeModel split left`.
