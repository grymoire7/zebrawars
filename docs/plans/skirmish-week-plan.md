# Skirmish-week plan: the week's skin skirmish becomes a sim concept

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The sim decides the week's skin skirmish (board, tier, seed) and the campaign knows when one is in play, the way it already does for a lung skirmish. `lifeScreen`, `main.ts` and `Run` stop coordinating it.

**Architecture:** Today a skin week skips `endWeek`: the campaign stays in `life` mode while the skin game is played, then `resolveSkin` jumps it to `outcome`. The tier rule and seed formula live in `src/app/skinModel.ts`, `main.ts` calls them, and `Run` remembers the last board. After this plan: a pure policy function in `src/sim/skin/week.ts` (narrow input, so `campaign.ts` can import it without a cycle); a new `startSkin(c)` step in `src/sim/campaign.ts` that moves the campaign from `life` to a new `skin` mode holding `skin: WeekSkin`; `Campaign.lastSkinBoard` carried across weeks; `resolveSkin` expecting `skin` mode. `Run` gets `startSkin()` and loses `lastSkinBoard` and the `boardId` argument. `main.ts`'s `skinWeek` reads `campaign.skin`. A held summer mid-skin resumes at the skin intro on the same board and seed.

**Tech Stack:** TypeScript, three.js, Vite, vitest, plain DOM. Run everything through `mise` (`mise exec -- npx vitest run <file>`, then `mise run check`).

**Spec:** the grilling decisions below (no separate spec). Terms are in `GLOSSARY.md`. Candidate 3 of the architecture review of 2026-12-01; it builds on the skirmish outcome (candidate 1).

## Decisions settled with Tracy

1. A sim step `startSkin(c)` moves the campaign from `life` to a new `skin` mode. `resolveSkin` expects `skin` mode, not `life`.
2. `CampaignMode` gains `"skin"`. `Campaign` gains `skin: WeekSkin | null` (next to `battle`) and `lastSkinBoard: string | null`. `schema: 1` stays: a held run is in memory only and nothing is saved between sessions (true then; the held summer is saved since #68). `lastSkinBoard` lives in the campaign so the "never the same board twice in a row" rule is tested with the rest of the policy.
3. `skirmishPick` (the highlighted Lungs/Skin button) stays in `Run` and the UI. Only the committed choice reaches the sim.
4. `BattleStarted` (with `game: "skin"`) is logged when the skin week starts, not at the end. A skin week left mid-game now leaves a start with no end, as a lung skirmish does. Say so in the commit.
5. `skinForWeek`, `skinTierFor` and `WeekSkin` move to `src/sim/skin/` with tests. `src/app/skinModel.ts` keeps only the view-model functions.
6. Once Skin is tapped the week is committed, as a battle is. The old way to re-pick (leave the skin game and Continue back to the week-end screen) goes away.
7. A held summer in `skin` mode resumes by mounting the same board and seed at the intro card. `heldLine` says "a skirmish is waiting".
8. `validate.ts` gets skin-mode rules: `skin` non-null, `battle` and `loadout` null, `battleKind` `"skirmish"`. Outside `skin` mode, `skin` is null.
9. `lifeScreen.onStartBattle` calls `run.startSkin()` and goes to `skinWeek`; `main.ts` reads `campaign.skin` rather than computing the board, tier and seed.
10. Tests: `startSkin`, the policy (tier, seed, board never repeats), and the full `startSkin` then `resolveSkin` path, all in the sim. `playCampaign`'s balance bot is not changed to play skin weeks (a policy question of its own); log that on the backlog.
11. (Design detail, not asked) The policy function takes a narrow input (`seed`, `cycle`, the life goal, `lastSkinBoard`), not a `Campaign`, so `campaign.ts` can import `src/sim/skin/week.ts` without an import cycle.

## Global Constraints

- Branch `refactor/skirmish-week` (main is the default branch). Conventional commits, one commit per task. No tag, no version bump, no push. No worktrees.
- `src/sim` imports nothing from `app`, `ui` or `render`. `src/sim/skin/week.ts` must not import `campaign.ts` (type or value).
- Behaviour a player sees is unchanged except Decisions 4, 6 and 7. Existing tests stay green; change one only where a task says so.
- Do not touch the skin rules, bots or boards. The seed formula `(seed + cycle * 7919) >>> 0` and the tier rule (goal reached means `claim`, else `press`) are copied exactly.
- Player-facing text says "disease", never "character". No screen is monochrome.
- There is no DOM test environment. Logic goes in pure functions with unit tests; wiring is checked by eye and the report says exactly what was and was not checked. Never skip a test for lack of a test file: create it.
- Run Prettier only on files you edit (`mise exec -- npx prettier --write <files>`), never `mise run format`. Run `mise run check` alone (not in parallel with other commands) before each commit.

## Review Focus

1. The seed and tier for a given campaign are identical before and after the move (Task 1).
2. `nextCycle` keeps `lastSkinBoard` and clears `skin`; every place that builds or spreads a `Campaign` handles the two new fields (Task 2).
3. `validate.ts` rejects each impossible skin-mode state and still accepts every state the game can reach (Task 2).
4. A held summer mid-skin resumes on the same board and seed; `heldLine`, `resumeTarget` and the continue branch in `main.ts` agree (Task 3).
5. A skin week still ends in the same outcome card, score and log as before, apart from the `BattleStarted` timing (Tasks 2 to 3, by eye).

---

### Task 1: The skin week policy moves into the sim

**Files:**
- Create: `src/sim/skin/week.ts`, `src/sim/skin/week.test.ts`
- Modify: `src/app/skinModel.ts` (remove `WeekSkin`, `skinTierFor`, `skinForWeek`), `src/app/skinModel.test.ts` (move those tests), `src/app/main.ts`

- [ ] **Step 1: Write the failing tests** in `src/sim/skin/week.test.ts`. `skinWeekFor({ seed, cycle, goal, lastBoardId })` returns `{ boardId, tier, seed }`. Cover: tier is `claim` when `goal.points >= goal.target` and `press` otherwise; the seed is `(seed + cycle * 7919) >>> 0`; the board never equals `lastBoardId`; the result is the same for the same input. Move the existing `skinForWeek` and `skinTierFor` cases from `skinModel.test.ts` over rather than duplicating them.
- [ ] **Step 2: Run** `mise exec -- npx vitest run src/sim/skin/week.test.ts`. Expect failure.
- [ ] **Step 3: Implement** `WeekSkin` and `skinWeekFor` in `week.ts`, copying the formulas exactly. `main.ts` calls it with `c.seed`, `c.cycle`, `c.life.goal` and `run.lastSkinBoard()` (the campaign field arrives in Task 2). Remove the three items from `skinModel.ts` and fix imports.
- [ ] **Step 4: Run** the changed test files, then `mise run check`.
- [ ] **Step 5: Commit** `refactor(sim): the skin week's board, tier and seed are decided in the sim`.

---

### Task 2: The campaign knows a skin week

**Files:**
- Modify: `src/sim/campaign.ts`, `src/sim/validate.ts`, and their tests (`campaign.test.ts`, `validate.test.ts`); any other file that builds a `Campaign` literal (grep for `battleKind: null`)

- [ ] **Step 1: Write the failing tests.** `startSkin(c)` from a finished week with a skirmish due: mode `skin`, `skin` set from `skinWeekFor`, `battle` and `loadout` null, `battleKind` `"skirmish"`, one `BattleStarted` event with `game: "skin"`. It throws outside `life` mode, before the week is over, and when no skirmish is due. `resolveSkin` now works from `skin` mode (outcome as today, `BattleEnded` only, no second `BattleStarted`) and throws from `life` mode. `lastSkinBoard` is set by `startSkin`, survives `nextCycle`, and the next week's board differs from it. `skin` is cleared by `nextCycle`. `validate` accepts a campaign in `skin` mode and rejects each of: `skin` null in skin mode, `skin` set in another mode, a `battle` or `loadout` present in skin mode, a wrong `battleKind`. Update any test that called `resolveSkin` from `life` mode to call `startSkin` first.
- [ ] **Step 2: Run** the two test files. Expect failures.
- [ ] **Step 3: Implement.** Add `"skin"` to `CampaignMode`; add `skin: WeekSkin | null` and `lastSkinBoard: string | null` to `Campaign` and to `createCampaign`; write `startSkin`; change `resolveSkin` to expect `skin` mode, set `skin: null`, and emit only `BattleEnded`; make `nextCycle` carry `lastSkinBoard` and clear `skin`; add the validate rules. Fix every `Campaign` literal the typechecker finds.
- [ ] **Step 4: Run** `mise run check`. The app will not typecheck until Task 3 unless `Run` is adapted minimally; if the check fails only on app files that call `resolveSkin` or `lastSkinBoard`, make the smallest change that keeps them compiling and say so in the report.
- [ ] **Step 5: Commit** `feat(sim): the campaign has a skin mode, started by startSkin and resolved by resolveSkin`. Note in the body that `BattleStarted` for a skin week is now logged at the start.

---

### Task 3: The app uses it

**Files:**
- Modify: `src/app/run.ts` (+ `run.test.ts`), `src/app/lifeScreen.ts`, `src/app/main.ts`, `src/app/skinScreen.ts`, `src/app/arcModel.ts` (+ `arcModel.test.ts`), `src/app/outcomeExtra.test.ts` if it builds a skin campaign

- [ ] **Step 1: Write the failing tests.** `Run.startSkin()` moves the run's campaign to `skin` mode and logs the step; `Run.resolveSkin(grade, moves)` no longer takes a board and `lastSkinBoard` is gone from `Run`. `resumeTarget` returns `"skin"` for a campaign in `skin` mode; `heldLine` says "a skirmish is waiting" for it. Fix `run.test.ts` and `outcomeExtra.test.ts` where they used the old calls.
- [ ] **Step 2: Run** the changed test files. Expect failures.
- [ ] **Step 3: Implement.** `Run.startSkin()`; drop `lastSkinBoard` and the `boardId` parameter. `lifeScreen.onStartBattle`: for `"skin"`, call `run.startSkin()` then `env.go({ mode: "skinWeek", run })`. `main.ts`'s `skinWeek` branch mounts the skin game from `req.run.campaign().skin`. The continue branch sends a held `skin`-mode run to `skinWeek`. `skinScreen` calls `run.resolveSkin(grade, moves)`. `heldLine` and `resumeTarget` get the new case.
- [ ] **Step 4: Run** `mise run check`.
- [ ] **Step 5: By eye** (`pitchfork start web`, `http://localhost:5199/?mode=campaign`): play a week, tap Skin, see the intro; leave mid-game to the title and use Continue: it returns to the skin intro on the same board; finish the game and see the outcome card and Next; the second week offers a different board than the first. Report exactly what you saw and what you could not check.
- [ ] **Step 6: Commit** `refactor(app): the life screen and main start the skin week through the sim`.

---

### Task 4: Backlog and docs

**Files:**
- Modify: `docs/backlog.md`, `GLOSSARY.md` only if a term needs it

- [ ] **Step 1:** Log on the backlog: `playCampaign`'s balance bot plays lung skirmishes only, so a skin week has no balance coverage (it would need a policy for how a bot plays skin); a skin week left mid-game now leaves a `BattleStarted` with no end in the log (as a lung skirmish does).
- [ ] **Step 2:** Add a glossary term only if the work introduced a name the glossary lacks. None is expected; do not add implementation detail.
- [ ] **Step 3: Run** `mise run check`.
- [ ] **Step 4: Commit** `docs: log the skin week's remaining gaps`.
