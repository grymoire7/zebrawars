# Skirmish outcome plan: one outcome for the lung and skin skirmish

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A skirmish records one `SkirmishOutcome` whichever game was played, so the skin skirmish stops fabricating a lung `BattleOutcome` and no consumer branches on `game === "skin"` for behaviour.

**Architecture:** `CycleResult` becomes `quiet | battle | skirmish`. Full battles keep `BattleOutcome`. Both skirmish games produce a `SkirmishOutcome` (grade, energy, tissue, turns, `game`). A new `src/sim/skirmish.ts` holds the type, the two builders and three small answers ("can this be replayed", "is there a battle to show on Continue", "is there a tissue report"). Those answers are the only place that reads `game` for behaviour.

**Tech Stack:** TypeScript, vitest, plain DOM, three.js. Run everything through `mise` (`mise run check`; single files with `mise exec -- npx vitest run <file>`).

**Spec:** the grilling decisions below (no separate spec). Background: `docs/specs/skin-skirmish-design.md` and `docs/plans/skin-skirmish-3-campaign-plan.md`. Terms are in `GLOSSARY.md`.

## Decisions settled with Tracy

1. Keep the stand-in tissue (`PARAMS.campaign.skirmish.skinTissueStandIn`) as a deliberate scoring rule. Drop the fake `freePathogens`, `reservoirs`, `battle: null`, and the invented `BattleStatus`.
2. `game` becomes plain data, `"lung" | "skin"`, set on every skirmish. Behaviour questions are answered by the helpers in `src/sim/skirmish.ts`, not by testing `game` at call sites.
3. Sim shape first, then one consumer per commit. The type change is compile-forced, so Task 2 carries the minimal compile fixes in the app and ui files; Tasks 3 to 6 then swap each consumer's `game` branch for a helper.
4. Name: **Skirmish outcome** (`GLOSSARY.md`). `BattleOutcome` stays for full battles and for the live battle's `gradeOutcome`.
5. `CycleResult` splits into three variants. Both skirmish games share one `SkirmishOutcome`.
6. Session log: `game` is written on every skirmish. A skirmish entry with no `game` reads as `"lung"`. No migration. (A held campaign lives in memory only, in `src/app/heldRun.ts`, so no stored campaign changes shape (true then; the held summer is saved since #68).)
7. The behaviour answers are small sim functions next to `SkirmishOutcome`. The `"skinNext"` resume target disappears.
8. The outcome card gets its own skirmish entry that takes a `SkirmishOutcome`. Narrowing `show`'s six arguments for full battles stays out of scope.

## Global Constraints

- Branch `refactor/skirmish-outcome` (main is the default branch). Conventional commits. No tag, no version bump, no push.
- No scoring change and no `scoreVersion` bump. A skin skirmish still scores 40 cleared and 20 loose, and its tissue still comes from `skinTissueStandIn` (cleared 0, loose 7).
- `src/sim` stays pure and plain JSON; it never imports from `src/app`, `src/render` or `src/ui`.
- The lung battle path behaves as before: `controller.outcome()` and `gradeOutcome` still return a `BattleOutcome`; the campaign converts it when it records a skirmish. Existing tests stay green; change them only where a task says so.
- **The skirmish grade narrows to `"cleared" | "loose"`.** Every consumer already collapses the lung skirmish's grades to those two (`score.ts`, `campaignModel.ts`, `summaryModel.ts`, `lostSkirmish`, the card copy). This is the one call the grilling did not name; flag it in review.
- Player-facing text says "disease", never "character". No screen is monochrome. No DOM or WebGL test environment: keep logic in pure functions and test those.
- Run Prettier on the files you edit (`mise exec -- npx prettier --write <files>`), not `mise run format`. Never skip a test for lack of a test file; create it.

## Review Focus

1. A skin result with no battle behind it validates; a lung skirmish with no battle does not (Task 2).
2. Score, aftermath and carry are identical before and after for both games: same seeds give the same totals (Task 2).
3. Session log: a skin skirmish logs `game: "skin"`, a lung skirmish logs `game: "lung"`, and a reader treats a missing `game` on a skirmish as `"lung"` (Task 2).
4. Continue on a held summer after a skin skirmish moves on to the next week; after a lung skirmish it shows the battle board (Task 4).
5. The skin outcome card has no Replay button and no lung-shaped status; the lung skirmish card is unchanged (Task 5).

---

### Task 1: `SkirmishOutcome` and its helpers (additive)

**Files:**
- Create: `src/sim/skirmish.ts`, `src/sim/skirmish.test.ts`

Nothing consumes this yet, so the tree stays green.

- [ ] **Step 1: Write the failing tests** in `src/sim/skirmish.test.ts`:
  - `skirmishFromBattle(outcome)` turns a lung `BattleOutcome` into `{ game: "lung", grade, energy, tissue, turnsPlayed }`. Grade `cleared` stays `cleared`; `contained` and `neededBackup` become `loose`. Energy and tissue pass through unchanged.
  - `skinSkirmish("cleared", 9)` gives `grade: "cleared"`, `tissue: { health: max, max, lost: 0 }`, `energy: C.skirmish.energy.cleared`, `turnsPlayed: 9`, `game: "skin"`. `skinSkirmish("loose", 12)` gives `lost: 7` (read from `PARAMS`, not a literal) and the loose energy.
  - `skinSkirmish` throws on `moves` below 1 or not a whole number (message "moves must be a whole number of at least 1", moved from `resolveSkin`).
  - `canReplay`: true for `game: "lung"`, false for `"skin"`. `hasBattleToShow`: true for lung, false for skin. `showsTissue`: true for lung, false for skin.
- [ ] **Step 2: Run** `mise exec -- npx vitest run src/sim/skirmish.test.ts`. Expect failures (module missing).
- [ ] **Step 3: Implement** `src/sim/skirmish.ts`:
  - `export type SkirmishGame = "lung" | "skin"`.
  - `export interface SkirmishOutcome { game; grade: "cleared" | "loose"; tissue: BattleOutcome["tissue"]; energy: number; turnsPlayed: number }`.
  - `skirmishFromBattle`, `skinSkirmish`, `canReplay`, `hasBattleToShow`, `showsTissue` as above. Each helper takes a `SkirmishOutcome`. This file is the only place that compares `game` to `"skin"` or `"lung"`.
- [ ] **Step 4: Run** the test file, then `mise run typecheck`. Expect pass.
- [ ] **Step 5: Commit** `feat(sim): add the skirmish outcome both skirmish games share`.

---

### Task 2: Record skirmishes as `SkirmishOutcome` in the campaign

**Files:**
- Modify: `src/sim/campaign.ts`, `src/sim/validate.ts`, `src/sim/score.ts`, `src/sim/sessionLog.ts`, `src/sim/types.ts` (only if `CampaignEvent` lives there; otherwise `campaign.ts`)
- Modify (compile fixes only): `src/app/outcomeExtra.ts`, `src/app/campaignModel.ts`, `src/app/summaryModel.ts`, `src/app/arcModel.ts`, `src/app/skinScreen.ts`, `src/app/battleScreen.ts`, `src/ui/outcome.ts` call sites
- Test: `src/sim/campaign.test.ts`, `src/sim/validate.test.ts`, `src/sim/score.test.ts`, `src/sim/sessionLog.test.ts`, `src/sim/campaign.balance.test.ts`

- [ ] **Step 1: Write the failing tests first.**
  - `campaign.test.ts`: after a lung skirmish ends, `result` is `{ kind: "skirmish", game: "lung", reasons: [], outcome: SkirmishOutcome }`. After `resolveSkin`, `result` is `{ kind: "skirmish", game: "skin", ... }` with no `freePathogens` or `reservoirs` on the outcome. Full battles keep `{ kind: "battle", battleKind: "full" }`. The `resolveSkin` throw cases (wrong mode, week not over, full battle due, bad `moves`) still throw and leave the state alone.
  - `validate.test.ts`: a skin skirmish result with `battle: null` validates; a lung skirmish result with `battle: null` reports a problem; a `battleKind` that disagrees with the result kind reports "result and battleKind disagree".
  - `score.test.ts`: a skin and a lung skirmish with the same grade and tissue score the same; 40 cleared, 20 loose.
  - `sessionLog.test.ts`: `BattleStarted` and `BattleEnded` entries for a skirmish carry `game` for both games; a `BattleEnded` for a full battle carries none. The log reader helper (add one next to the log type) returns `"lung"` for a skirmish entry without `game`.
  - `campaign.balance.test.ts`: the existing seed survey totals are unchanged. Do not edit its expected numbers; if they move, stop and report.
- [ ] **Step 2: Run** those files. Expect failures.
- [ ] **Step 3: Implement the sim change.**
  - `CycleResult` becomes `quiet | { kind: "battle"; reasons; outcome: BattleOutcome } | { kind: "skirmish"; game: SkirmishGame; outcome: SkirmishOutcome }`. A full battle's `battleKind` is implied by `kind: "battle"`; drop `battleKind` from the `battle` variant only if no consumer needs it, otherwise keep `battleKind: "full"` there.
  - `BattleStarted` and `BattleEnded` events: a skirmish carries `game`; `BattleEnded` for a skirmish carries a `SkirmishOutcome`.
  - `withBattle` builds the result with `skirmishFromBattle(outcome)` when `battle.kind === "skirmish"`. `resolveSkin` shrinks to the mode, week and due guards plus `skinSkirmish(grade, moves)`; it keeps `battle: null` on the campaign (the campaign never holds a skin game).
  - Fix the readers: `carryPreview` (a skirmish carries `c.life.reservoirs`), `lostSkirmish`, `campaignSummary` (skirmishes count by grade, tissue lost from `outcome.tissue.lost`), `score.ts`, `validate.ts` (`skinProblems` keys on `result.kind === "skirmish" && result.game === "skin"`; the `battleKind` check keys on the result kind), `sessionLog.ts` (writes `game` on skirmishes; `reservoirs` is 0 for a skirmish).
- [ ] **Step 4: Compile fixes outside `src/sim`.** Make the minimum edit so each file compiles against the new union: read `result.outcome` through the right variant, and replace `result.kind === "battle" && result.game === "skin"` with `result.kind === "skirmish" && result.game === "skin"`. Do not change behaviour here; Tasks 3 to 6 do that.
- [ ] **Step 5: Run** `mise run check`. Expect pass.
- [ ] **Step 6: Commit** `refactor(sim): record both skirmish games as one skirmish outcome`.

---

### Task 3: Summary reads `showsTissue`

**Files:**
- Modify: `src/app/summaryModel.ts`
- Test: `src/app/summaryModel.test.ts`

- [ ] **Step 1: Write the failing test.** A skin skirmish week's fight line is the word alone ("all quiet" or "still stirring"). A lung skirmish week's line still reads "<word>, tissue H of M". Both cases already exist; add a case with a hand-built `SkirmishOutcome` whose `game` is `"lung"` and `"skin"`.
- [ ] **Step 2: Run** the file. Expect it to fail only if the test hits the new helper path; otherwise it passes and Step 3 is a pure swap.
- [ ] **Step 3: Implement.** Replace the `result.game === "skin"` check with `!showsTissue(result.outcome)`. The comment "The skin game has no tissue to report" moves to the helper.
- [ ] **Step 4: Run** `mise run check`, then **commit** `refactor(app): the summary asks whether a skirmish has a tissue report`.

---

### Task 4: Continue asks `hasBattleToShow`; drop `"skinNext"`

**Files:**
- Modify: `src/app/arcModel.ts` (`resumeTarget`), `src/app/main.ts` (the `to === "skinNext"` branch)
- Test: `src/app/arcModel.test.ts`

- [ ] **Step 1: Write the failing tests.** `resumeTarget` for an outcome-mode campaign: a lung skirmish gives `"battle"`; a skin skirmish gives `"nextWeek"`; a quiet result gives `"quiet"`; a full battle gives `"battle"`; life gives `"life"`; done gives `"summary"`. `"skinNext"` is no longer a possible value.
- [ ] **Step 2: Run** the file. Expect failures.
- [ ] **Step 3: Implement.** `resumeTarget` returns `"nextWeek"` when the result is a skirmish with no battle to show (`!hasBattleToShow(result.outcome)`). In `main.ts` rename the branch to `"nextWeek"` and keep its body (`run.next()`, then summary or life).
- [ ] **Step 4: Run** `mise run check`, then **commit** `refactor(app): Continue asks whether a skirmish has a battle to show`.

---

### Task 5: The outcome card takes a `SkirmishOutcome`

**Files:**
- Modify: `src/ui/outcome.ts`, `src/app/skinScreen.ts`, `src/app/battleScreen.ts`, `src/app/outcomeExtra.ts`
- Test: `src/ui/outcome.test.ts`, `src/app/outcomeExtra.test.ts`

- [ ] **Step 1: Write the failing tests.** Pull the skirmish card's text and visible buttons into a pure function, `skirmishCard(outcome: SkirmishOutcome, extra)`, returning title, summary, whether Replay shows, and the Next label. Tests: cleared and loose copy (`SKIRMISH_COPY`); Replay shown for `canReplay`, hidden otherwise; the Next label comes from `extra.nextLabel`. A skin outcome produces no reasons, no carry rows and no stats row for free pathogens.
- [ ] **Step 2: Run** the files. Expect failures.
- [ ] **Step 3: Implement.** Add `showSkirmish(outcome: SkirmishOutcome, extra: OutcomeExtra)` to `OutcomeOverlay`, built on `skirmishCard`. `show(...)` keeps full battles; remove its `kind === "skirmish"` branches. `skinScreen.end()` calls `showSkirmish` with the campaign's `result.outcome` and drops the invented `{ over: true, reason: "noFreePathogens", turnsLeft: 0 }` and `replay: false`. `battleScreen` calls `showSkirmish` for a lung skirmish and `show` for a full battle. `OutcomeExtra.replay` is removed if nothing else sets it.
- [ ] **Step 4: Run** `mise run check`.
- [ ] **Step 5: By eye** (no DOM tests): `pitchfork start web`, play a skin skirmish and a lung skirmish through the campaign at `http://localhost:5199/`. Both cards read as before; the skin card has no Replay button.
- [ ] **Step 6: Commit** `refactor(ui): give skirmishes their own outcome card entry`.

---

### Task 6: Close out the `game` flag

**Files:**
- Modify: `src/app/run.ts`, any file the grep finds
- Test: `src/sim/skirmish.test.ts`

- [ ] **Step 1: Find the leftovers.** Run `grep -rnE 'game === |game !== |\.game\b' src --include='*.ts'` and list every hit outside `src/sim/skirmish.ts`, the log writer in `src/sim/sessionLog.ts`, and tests. Each remaining hit is either display or log data (leave it, with a one-line comment if it is not obvious) or a behaviour branch (swap it for a helper).
- [ ] **Step 2: Tidy `run.ts`.** `Run.resolveSkin` hands back the `SkirmishOutcome`. Nothing else changes; `skirmishPick` and `lastSkinBoard` stay (UI-flow state, candidate 3 of the review).
- [ ] **Step 3: Add a guard test** in `src/sim/skirmish.test.ts` that reads the source files under `src/app` and `src/ui` and fails on the text `game === "skin"` or `game === "lung"`. This is how the "only one reader" rule stays true.
- [ ] **Step 4: Run** `mise run check`, then **commit** `refactor: only the skirmish module compares the skirmish game`.

---

### Task 7: Docs

**Files:**
- Modify: `CHANGELOG.md` (only if the file records refactors; otherwise skip), `docs/backlog.md`

- [ ] **Step 1:** In `docs/backlog.md`, remove the stand-in tissue entry commit 016961b added, and note that `skinTissueStandIn` is now a deliberate scoring rule in `GLOSSARY.md`'s Skirmish outcome entry if the wording needs it.
- [ ] **Step 2:** Log anything deferred as a one-line backlog item (for example, narrowing `OutcomeOverlay.show` for full battles).
- [ ] **Step 3: Commit** `docs: record the skirmish outcome and clear the stand-in tissue note`.
