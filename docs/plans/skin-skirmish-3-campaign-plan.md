# Skin skirmish plan 3: the skin game in the campaign

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a skirmish week the player chooses lungs or skin at the week-end card, plays it, and the result flows through the campaign exactly as a lung skirmish's does.

**Architecture:** Design A from the spec: the campaign never holds a skin game. It stays in life mode while the skin screen plays; when the game ends one new step, `resolveSkin`, writes a normal skirmish outcome (synthetic `BattleOutcome`, `battle: null`) and moves to outcome mode. Everything downstream (aftermath, score, carry, log, summary) already reads `battleKind: "skirmish"` and the grade. The week's board, tier and seed come from one pure function. The lung screen's inline outcome-card lines move to a shared function the skin screen reuses.

**Tech Stack:** TypeScript, three.js, Vite, vitest, plain DOM. Run everything through `mise` (`mise run check`).

**Spec:** `docs/specs/skin-skirmish-design.md` (section 9b, plus the decided calls in section 12). Plans 1 and 2 are built on this branch (`docs/plans/skin-skirmish-1-game-plan.md`, `docs/plans/skin-skirmish-2-board-plan.md`).

## Global Constraints

- Branch `feat/skin-game`, no worktrees. Conventional commits. No release, tag or push.
- Player-facing text says "disease", never "character". Organism names only through `src/sim/organisms.ts`.
- No scoring change and no `scoreVersion` bump: a skin skirmish scores 40 cleared and 20 loose (`S.skirmish.cleared` and `.loose`). No new aftermath: a lost skin skirmish uses the existing lung-skirmish aftermath.
- The sim stays plain JSON and pure; `src/sim` never imports from `src/app`, `src/render` or `src/ui`.
- A phase's controls live in that phase's area. The week-end buttons live in the life panel's bar, as the lung button does today.
- No screen is monochrome. The skin screen already sits on the board; the outcome card is the existing overlay.
- Standalone `?mode=life` and `?mode=skin` keep working as they do now (single lung button; Play again).
- The lung battle path (`run.endWeek()`, `battleScreen`) behaves exactly as before. Existing tests stay green; change them only where a task says so.
- Do not edit `docs/specs/clinician-brief-nih.md`. Never skip a test because no test file exists: create the file or extract a pure function.
- There is no DOM or WebGL test environment. Keep logic in pure functions and test those; screens stay thin and are checked by eye in Task 6.

## Review Focus

- A skin result with no battle behind it must validate; a lung result with no battle must not (Task 1).
- A lost skin skirmish gives next week's aftermath, like a lung one, and scores 20 (Task 1).
- Calling `resolveSkin` in the wrong state (not life mode, week not over, a full battle due, a second time) throws and changes nothing; `moves` below 1 or fractional throws (Task 1).
- The same seed and week give the same board, tier and game seed; consecutive skin weeks in a run never repeat a board (Task 2).
- Leaving the skin screen mid-game and continuing lands on the week-end card with the campaign unchanged: only `resolveSkin` mutates it, and `skinForWeek` is pure (Tasks 2 and 4).
- A full 8-week style run mixing lung and skin skirmishes finishes, validates after every step and scores correctly (Task 1).

---

### Task 1: The sim step, validation and log

**Files:**
- Modify: `src/sim/campaign.ts` (types, `resolveSkin`), `src/sim/validate.ts`, `src/sim/sessionLog.ts`
- Test: `src/sim/campaign.test.ts` (new `describe("skin skirmishes")`), `src/sim/sessionLog.test.ts` if it exists, else add the log assertion in the campaign test via `logStep`

**Interfaces:**
- Produces: `resolveSkin(c: Campaign, grade: "cleared" | "loose", moves: number): CampaignStep` exported from `src/sim/campaign.ts`.
- Produces: optional `game?: "skin"` on the battle variant of `CycleResult`, on the `BattleStarted` and `BattleEnded` `CampaignEvent`s, and on the session log's battle-start and `outcome` entries.
- Consumes: `battleDue`, `expectMode`, `weekOver`, `PARAMS.campaign.skirmish.energy` (`{cleared: 2, loose: 1}`), `PARAMS.maxTissueHealth`, `lostSkirmish`.

- [ ] **Step 1: Write the failing tests** in `src/sim/campaign.test.ts`, reusing its `homeSkirmish`, `finishSkirmish` and `check` helpers (`check` already asserts `validateCampaign(...) == []` and a JSON round trip):
  - `resolves a cleared skin skirmish like a lung one`: from `homeSkirmish(seed).before` (life mode, week over, skirmish due), `check(resolveSkin(c, "cleared", 7))` has `mode "outcome"`, `battle null`, `loadout null`, `battleKind "skirmish"`, `result` equal to `{kind:"battle", battleKind:"skirmish", game:"skin", reasons:[], outcome}` with `outcome.grade "cleared"`, `energy 2`, `turnsPlayed 7`, `reservoirs []`, `freePathogens 0`, `tissue {health: 20, max: 20, lost: 0}`, `backupReasons []`; events are one `BattleStarted` then one `BattleEnded`, both `battleKind "skirmish"` and `game "skin"`.
  - `a loose skin skirmish grades contained, pays 1 energy and brings the aftermath`: `resolveSkin(c, "loose", 5)` gives `outcome.grade "contained"`, `energy 1`; `nextCycle` of it has `life.aftermath` set (same as after a lost lung skirmish) and the history record's `score` equals the lung loose skirmish's `weekScore` fight part (`S.skirmish.loose`, 20); a cleared one scores `S.skirmish.cleared` (40).
  - `carries the week's own reservoirs untouched, like a lung skirmish`: with `reservoirs` in the options, `carryPreview` after a skin result keeps `life.reservoirs`.
  - `refuses a skin skirmish out of turn`: each of these throws and the input campaign is deep-equal to a copy taken before: a campaign in battle mode (after `endWeek`), one in outcome mode, one in life mode with the week not over, one whose week has a full battle due (find a seed where `battleDue(life).battleKind === "full"`), and `resolveSkin` called a second time on its own result. `moves` of `0`, `-1` and `2.5` throw.
  - `validation tells a skin result from a missing battle`: take a valid skin outcome state `s`; `validateCampaign({...s, result: {...s.result, game: undefined}})` is non-empty (a lung result with no battle); `validateCampaign({...s, battleKind: null})` is non-empty; a skin result with `outcome.reservoirs` non-empty, with `outcome.energy` 3, or with `reasons: ["exposure"]` is non-empty.
  - `the session log tells the games apart`: `logStep` of the `resolveSkin` step yields an `outcome` entry with `battleKind "skirmish"`, `result "cleared"` and `game "skin"`; a lung skirmish's `outcome` entry has no `game` key.
  - `a run mixing lung and skin skirmishes finishes`: for seeds 1 to 20, play `createCampaign({seed}).state` to the end with `playLifeWeek(c, {...CAMPAIGN_BOTS.home(() => 0), doctor: "never"})` each week; when the due battle is a skirmish choose skin on odd `cycle` (`resolveSkin(c, cycle % 4 === 1 ? "cleared" : "loose", 3)`) and lung otherwise (`endWeek` then `finishSkirmish(..., false)`); any full battle is finished with `battleTurn(c, [])` until it ends. `check` every step, then `nextCycle`. Ends in mode `done`, `history.length === cycles`, and `campaignSummary` skirmish counts add up to the skirmish weeks.
- [ ] **Step 2: Run to see them fail.** Run: `mise exec -- npx vitest run src/sim/campaign.test.ts` Expected: FAIL, `resolveSkin` is not exported.
- [ ] **Step 3: Implement** in `src/sim/campaign.ts`:
  - Add `readonly game?: "skin"` to the battle variant of `CycleResult` and to the `BattleStarted` and `BattleEnded` events.
  - `export function resolveSkin(c: Campaign, grade: "cleared" | "loose", moves: number): CampaignStep`. Check in this order, each throwing a plain `Error` with a short message: `expectMode(c, "life")`; `weekOver(c.life)`; `battleDue(c.life).battleKind === "skirmish"`; `Number.isInteger(moves) && moves >= 1`. Build the outcome as the spec's section 9b item 1 says (grade `cleared` or `contained`, energy `PARAMS.campaign.skirmish.energy[grade]`, full tissue from `PARAMS.maxTissueHealth`). The returned state is `{...c, mode: "outcome", loadout: null, battleKind: "skirmish", battle: null, result}`.
  - Check what reads `c.loadout` or `c.battle` in outcome mode (`grep -n "loadout\|\.battle\b" src/sim/*.ts src/app/*.ts`) and make sure every reader copes with `null` after a skin result; the tests above exercise `carryPreview`, `nextCycle` and `campaignSummary`.
- [ ] **Step 4: Validation** in `src/sim/validate.ts` `validateCampaign`: let `skin = c.result?.kind === "battle" && c.result.game === "skin"`. The check `(c.battle?.kind ?? null) !== c.battleKind` must accept a skin result (battle null, `battleKind "skirmish"`); the outcome or done check becomes: a battle result has a battle unless `skin`, and a `skin` result has none. A skin result must be a skirmish with `reasons` empty, grade `cleared` or `contained`, no reservoirs, `freePathogens 0`, full tissue, `turnsPlayed` an integer of at least 1, and `energy` equal to the skirmish energy for its grade; each breach is its own problem string.
- [ ] **Step 5: Session log** in `src/sim/sessionLog.ts`: copy `game` onto the `BattleStarted` and `outcome` entries only when present (spread `...(e.game ? { game: e.game } : {})`), and add the optional field to both entry types.
- [ ] **Step 6: Run** `mise exec -- npx vitest run src/sim` then `mise run typecheck`. Expected: PASS, no type errors.
- [ ] **Step 7: Commit**

```bash
git add src/sim/campaign.ts src/sim/validate.ts src/sim/sessionLog.ts src/sim/campaign.test.ts
git commit -m "feat(sim): resolve a skin skirmish into a normal skirmish outcome"
```

---

### Task 2: The week's skin game and the week-end choices (pure models)

**Files:**
- Modify: `src/app/skinModel.ts`, `src/app/lifeModel.ts`
- Test: `src/app/skinModel.test.ts`, `src/app/lifeModel.test.ts`

**Interfaces:**
- Consumes: `pickBoard(seed: number, avoid?: readonly string[]): SkinBoard` (`src/sim/skin/boards.ts`, boards have an `id`), `SkinTier`, `Campaign`, `LifeState` (`life.goal.points`, `life.goal.target`).
- Produces in `skinModel.ts`:
  - `export interface WeekSkin { readonly boardId: string; readonly tier: SkinTier; readonly seed: number }`
  - `export function skinTierFor(life: LifeState): SkinTier` (`"claim"` when `life.goal.points >= life.goal.target`, else `"press"`)
  - `export function skinForWeek(c: Campaign, lastBoardId: string | null): WeekSkin`
- Produces in `lifeModel.ts`:
  - `export type SkirmishPick = "lung" | "skin"`
  - `WeekEndText` gains `readonly choices: readonly { readonly id: SkirmishPick; readonly label: string }[]` (empty for a full battle and for no battle; `[{id:"lung", label:"Lungs"}, {id:"skin", label:"Skin"}]` for a skirmish).

- [ ] **Step 1: Write the failing tests.**
  - `skinModel.test.ts`: `skinTierFor` is `claim` at points equal to target and above, `press` below (build the life with `createLife({seed: 1, goalTarget: N})` and a spread `{...life, goal: {...life.goal, points}}`); `skinForWeek` gives the same result twice for the same campaign and does not mutate its input (deep-freeze the campaign first); `seed` is the same for the same run seed and cycle and differs between cycles 1 to 8; for run seeds 1 to 200 and every cycle 1 to 8, `skinForWeek(c, last).boardId !== last` when `last` is a board id; with `last = null` it returns a board from `SKIN_BOARDS`; the tier equals `skinTierFor(c.life)`.
  - `lifeModel.test.ts`: extend `weekEndText` tests: a skirmish has the two choices in the order lungs then skin, labels `Lungs` and `Skin`, and its line ends with a question naming both places (contains `lungs` and `skin`, case-insensitive) while still containing `always on patrol` and none of `quiet`, `nothing landed`, `doctor`; the button stays `Start the skirmish`; a full battle and `null` kind have `choices` of `[]`.
- [ ] **Step 2: Run to see them fail.** Run: `mise exec -- npx vitest run src/app/skinModel.test.ts src/app/lifeModel.test.ts` Expected: FAIL (missing exports and `choices`).
- [ ] **Step 3: Implement** the three functions and the type. `skinForWeek`: `seed = (c.seed + c.cycle * 7919) >>> 0`; `boardId = pickBoard(seed, lastBoardId === null ? [] : [lastBoardId]).id`; `tier = skinTierFor(c.life)`. For the skirmish line, append one sentence to the existing text; draft wording: ` Where will you look for it, in the lungs or on the skin?` (Tracy's to reword).
- [ ] **Step 4: Run** `mise exec -- npx vitest run src/app` then `mise run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add src/app/skinModel.ts src/app/lifeModel.ts src/app/skinModel.test.ts src/app/lifeModel.test.ts
git commit -m "feat(app): pick the week's skin game and name the week-end choices"
```

---

### Task 3: Share the outcome card's lines between the screens

**Files:**
- Create: `src/app/outcomeExtra.ts`, `src/app/outcomeExtra.test.ts`
- Modify: `src/app/battleScreen.ts` (the inline `extra` build near line 523 and the private `weekCardLines` near line 842 move out)

**Interfaces:**
- Consumes: `carryPreview(c: Campaign)`, `OutcomeExtra` from `src/ui/outcome.ts`, and the helpers `weekCardLines` already uses (`weekOdds`, `luckLine`, `stillHardLine`, `medDoses`, `thisWeekRows`, `weekScore`).
- Produces: `export function outcomeExtraFor(c: Campaign): OutcomeExtra` returning exactly what `battleScreen` builds today for a finished campaign week: `nextLabel` (`"Finish"` on the last cycle, else `Start week ${c.life.week + 1}`), `kept`, `dropped`, `energyNext`, `lastWeek`, and the `luck`, `stillHard` and `week` lines.

- [ ] **Step 1: Write the failing test** in `outcomeExtra.test.ts`: for a campaign after a lung skirmish (`finishSkirmish`-style, built the same way `campaign.test.ts` does) and one after `resolveSkin`, `outcomeExtraFor` returns `nextLabel "Start week 2"`, `lastWeek false`, `energyNext` equal to `carryPreview(c).energy.next`, `kept`/`dropped` equal to the carry's lengths, and a non-empty `week` whose Fight row for the skin one reads `All quiet` for cleared and `Still stirring` for loose; on the last cycle (`cycle === cycles`) it is `"Finish"` with `lastWeek true`.
- [ ] **Step 2: Run to see it fail.** Run: `mise exec -- npx vitest run src/app/outcomeExtra.test.ts` Expected: FAIL, module missing.
- [ ] **Step 3: Implement** `outcomeExtraFor` by moving the code, not rewriting it. `battleScreen.ts` then calls `outcomeExtraFor(run.campaign())` where it built `extra`, and its now-unused imports and `weekCardLines` go.
- [ ] **Step 4: Run** `mise exec -- npx vitest run src/app` then `mise run check`. Expected: PASS, build ok. The lung battle screen's behaviour is unchanged (same values, same call site).
- [ ] **Step 5: Commit**

```bash
git add src/app/outcomeExtra.ts src/app/outcomeExtra.test.ts src/app/battleScreen.ts
git commit -m "refactor(app): share the outcome card's week lines between screens"
```

---

### Task 4: The run's memory and the week-end buttons

**Files:**
- Modify: `src/app/run.ts`, `src/ui/lifePanel.ts`, `src/app/lifeScreen.ts`, `src/app/screen.ts`
- Test: `src/app/run.test.ts`

**Interfaces:**
- Consumes: `resolveSkin` (Task 1), `SkirmishPick` and `WeekEndText.choices` (Task 2).
- Produces on `Run`: `skirmishPick(): SkirmishPick` (default `"lung"`), `setSkirmishPick(pick: SkirmishPick): void`, `lastSkinBoard(): string | null` (default `null`), `resolveSkin(grade: "cleared" | "loose", moves: number, boardId: string): CampaignStep` (calls the sim `resolveSkin` through `take`, so it is logged, and records `boardId` as the last skin board).
- Produces on `LifePanelModel`: `readonly skirmish: { readonly choices: WeekEndText["choices"]; readonly pick: SkirmishPick } | null` (null unless the finished week's battle is a skirmish and the run is not standalone); `LifePanelHandlers.onStartBattle(choice?: SkirmishPick): void`.
- Produces on `ScreenRequest`: `{ readonly mode: "skinWeek"; readonly run: Run }`.

- [ ] **Step 1: Write the failing tests** in `run.test.ts`: a fresh run has `skirmishPick() === "lung"` and `lastSkinBoard() === null`; `setSkirmishPick("skin")` is remembered; `resolveSkin("cleared", 4, "plus")` on a run whose week is played to a skirmish moves the campaign to outcome mode, appends an `outcome` log entry with `game "skin"`, and makes `lastSkinBoard()` equal `"plus"`; a failed `resolveSkin` (week not over) throws and leaves `lastSkinBoard()` null.
- [ ] **Step 2: Run to see them fail.** Run: `mise exec -- npx vitest run src/app/run.test.ts` Expected: FAIL.
- [ ] **Step 3: Implement `Run`** additions in `src/app/run.ts` (two closure variables beside `campaign` and `log`; set `lastBoard` only after the step succeeds).
- [ ] **Step 4: The panel and the screen.**
  - `lifePanel.ts`: when `model.skirmish` is non-null, hide `battleBtn` and show two buttons, one per choice, in the bar. The button for `pick` has the primary look (`zw-btn--go`) and takes focus when the week-end buttons appear; both are at least 44px tall and full-width stacked on a phone. Each calls `onStartBattle(choice.id)`. Otherwise today's single button, called as `onStartBattle()`.
  - `lifeScreen.ts`: build `skirmish` from `weekEndText(...)` (`end.choices`, `run.skirmishPick()`); `onStartBattle(choice)`: when `choice` is given call `run.setSkirmishPick(choice)`; when it is `"skin"` call `env.go({ mode: "skinWeek", run })` and return without touching the campaign; otherwise the existing path.
  - `screen.ts`: add the `skinWeek` request variant.
- [ ] **Step 5: Run** `mise run typecheck` and `mise exec -- npx vitest run src/app` . Expected: PASS. (`main.ts` does not route `skinWeek` yet, so nothing sends it until Task 5.)
- [ ] **Step 6: Commit**

```bash
git add src/app/run.ts src/app/run.test.ts src/ui/lifePanel.ts src/app/lifeScreen.ts src/app/screen.ts
git commit -m "feat(app): choose lungs or skin at the week-end card"
```

---

### Task 5: The skin screen inside the campaign

**Files:**
- Modify: `src/app/skinScreen.ts`, `src/app/main.ts`
- Test: none new (screens have no test environment); Task 1 to 4 tests cover the logic. Run the full check and the by-eye pass in Task 6.

**Interfaces:**
- Consumes: `skinForWeek` (Task 2), `Run.resolveSkin`, `Run.lastSkinBoard`, `Run.next` (Tasks 1 and 4), `outcomeExtraFor` (Task 3), `createOutcomeOverlay(root, handlers)` and its `show(outcome, status, extra, kind)`.
- Produces: `mountSkin(env: ScreenEnv, req: Extract<ScreenRequest, { mode: "skin" }>, run?: Run): Screen`.

- [ ] **Step 1: Route it in `main.ts`**: `req.mode === "skinWeek"`: `setMode(null)` (no debug query in the address), build `skinForWeek(req.run.campaign(), req.run.lastSkinBoard())`, and mount `mountSkin(env, { mode: "skin", boardId, tier, seed }, req.run)`. Do not hold or clear the run differently from how `mode: "life"` with a run behaves.
- [ ] **Step 2: Campaign mode in `skinScreen.ts`** (when `run` is given):
  - Count the player's moves in `play`.
  - At game end (`end()`), once only (a `resolved` flag): `run.resolveSkin(state.winner === "player" ? "cleared" : "loose", moves, skin.id)`, then show the outcome overlay in its skirmish form: `show(result.outcome, { over: true, reason: "noFreePathogens", turnsLeft: 0 }, outcomeExtraFor(run.campaign()), "skirmish")` where `result` is `run.campaign().result` (a battle result). The overlay's Next calls `run.next()` then `env.go(run.campaign().mode === "done" ? { mode: "summary", run } : { mode: "life", run })`, as `battleScreen` does. The other overlay handlers are no-ops (their buttons are hidden when `extra` is given).
  - No Play again button in a campaign. The standalone `?mode=skin` keeps it.
  - The overlay is created on `ui` and freed with it on dispose, like the intro menu.
- [ ] **Step 3: Run** `mise run check`. Expected: typecheck, lint, format, all tests and build pass.
- [ ] **Step 4: Commit**

```bash
git add src/app/skinScreen.ts src/app/main.ts
git commit -m "feat(app): play the skin skirmish inside the campaign"
```

---

### Task 6: By-eye pass, docs and backlog

**Files:**
- Modify: `docs/backlog.md`, `docs/specs/skin-skirmish-design.md`

- [ ] **Step 1: Play it** in the browser (dev server via `pitchfork start web`, at http://localhost:5199/): start a campaign with a seed whose first week is a skirmish (`?seed=` that gives `battleDue(...).battleKind === "skirmish"` for a home week), play the week, and check: the week-end card shows Lungs and Skin with lungs preselected; Skin plays the board and the outcome card shows (cleared and loose paths, using a loose play by tapping out); Start week 2 follows; the second skirmish week has Skin preselected after choosing it; a loose game gives next week's aftermath; Lungs still plays the lung skirmish unchanged; browser reload mid-skin returns to the title (runs are not saved). Check a 360px-wide frame too. Report anything that looks wrong rather than fixing styling blind.
- [ ] **Step 2: Docs.** In the spec section 12, mark questions 1 to 3 as decided with the plan 3 outcomes; in `docs/backlog.md` update the skin section: the choice is live; draft copy to reword (week-end line, button labels, outcome copy shared with lung); board curation (weak boards `scatter` and `inner-corners`, six boards against a target of 12 to 16); the real-device check; a half-played skin game restarts on leaving. Run Prettier on both files.
- [ ] **Step 3: Run** `mise run check`. Expected: all pass.
- [ ] **Step 4: Commit**

```bash
git add docs/backlog.md docs/specs/skin-skirmish-design.md
git commit -m "docs: record plan 3's decisions and the skin skirmish's remaining work"
```
