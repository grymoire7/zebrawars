# Activity rename and rest as an activity: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `card` with `activity` for the thing in a time slot, and make rest a real activity that fills every unplanned slot (issue #20).

**Architecture:** Three mechanical rename passes (each leaves `mise run test` green), then one test-first behaviour change that makes `plan` slots always hold a `Placement` and rest an `ActivityId`, then docs. Renames are done per identifier with word-boundary replacement or the LSP rename, never on the bare word `card`.

**Tech Stack:** TypeScript, Vitest, mise tasks (`mise run test`, `mise run test:balance`, `mise run check`).

**Spec:** `docs/specs/activity-rename-design.md`

## Global Constraints

- Keep "card" for full-screen cards and the on-screen "activity card" tile: `outcomeCardView`, `arcCard`, `ChargeOrderCard`, `skirmishCard`, `epilogueCard`, `IntroCard`, `WallCard`, `ScoreCardModel`, `InfoCard`, `OutcomeCard`, `StoryCard` and similar are NOT renamed.
- Player-facing text says "disease", never "character". Player text changes only where it says "card" for an activity.
- No change to balance: `mise run test:balance` results are unchanged. A rest still gives `PARAMS.life.restEnergy`, exposes nothing, adds 0 living points.
- No reader for old session logs or saved values. Event and field names change with the types.
- State is plain `readonly` JSON data. Compare placements by `.activity`, never by reference.
- Commits: conventional format, no `Co-Authored-By` trailer, `Closes #20` in the final commit only. Pre-commit runs prettier, eslint and `mise run test`; run prettier on edited files only, not `mise run format`.
- Every UI card built with `createMenu` keeps `scene: { wordmark: false }` or `overBoard`; nothing here adds a screen.

## Review Focus

1. A week where the player places nothing: every slot is rest, energy rises by `restEnergy` per slot (capped at `maxEnergy`), nothing else changes (Task 4 test `all-rest week`).
2. Rest placed in several slots at once is allowed; a real activity is still limited to one slot per base (Task 4 test `rest can fill many slots`).
3. Rest is always pickable even though it is not in `offered` (Task 4 test `rest needs no offer`).
4. Putting rest over an event-blocked slot is still refused with the same message (Task 4 test `blocked slot stays blocked`).
5. A saved/serialized life state with all-rest slots survives `JSON.parse(JSON.stringify(...))` and `validate` (Task 4 test `rest plan round-trips`).

---

## File Structure

- `src/sim/life/cards.ts` becomes `src/sim/life/activities.ts` (definitions, offers, text).
- `src/sim/life/types.ts`: `ActivityId`, `OfferedActivityId`, `Placement`, event types, `LifeState.offered`.
- `src/sim/life/calendar.ts`: `placeActivity`, `placementProblems`, day-end resolution.
- `src/ui/cardStyle.ts` becomes `src/ui/activityStyle.ts` (+ its test), `src/theme/palette.ts` keys.
- No new files other than the renames; tests live beside the code they cover.

---

### Task 1: Rename ids, definitions and functions

**Files:**

- Rename: `src/sim/life/cards.ts` to `src/sim/life/activities.ts`
- Modify: every file that imports them (find with `grep -rlE "\b(CardId|HandCardId|CardDef|cardDef|CARD_DEFS|CARD_IDS|isCardId|DOCTOR_CARD|placeCard|unplaceCard|pickCard|onPickCard|cardChoices|cardPreview|CardPreview|cardRoll|CardText|weekCardLines|LifeCardModel|handFor)\b" src`)

**Interfaces:**

- Produces (names later tasks use): `ActivityId`, `OfferedActivityId` (was `HandCardId`), `ActivityDef`, `activityDef(id: ActivityId): ActivityDef`, `ACTIVITY_DEFS`, `ACTIVITY_IDS`, `isActivityId(id: string): id is ActivityId`, `DOCTOR_ACTIVITY`, `placeActivity(life, day, slot, activity: ActivityId): LifeStep`, `unplaceActivity(life, day, slot): LifeStep` (still exists until Task 4), `offeredFor(week: number): readonly OfferedActivityId[]` (was `handFor`), `pickActivity`, `onPickActivity`, `activityChoices`, `activityPreview`, `ActivityPreview`, `activityRoll`, `ActivityText`, `weekActivityLines`, `LifeActivityModel`.

- [ ] **Step 1: Rename with the TypeScript language server**, one identifier at a time (the map above), so `outcomeCard…` names are never touched. Start with `git mv src/sim/life/cards.ts src/sim/life/activities.ts` and fix the imports.
- [ ] **Step 2: Fix prose** in doc comments and player text in the touched files that says "card" for an activity (for example `"The base cards a hand is dealt from"`). Player text keeps "activity card" for the tile.
- [ ] **Step 3: Verify**: `mise exec -- npx prettier --write` on the touched files, then `mise run typecheck && mise run test`. Expected: both pass with no test edits except renamed imports and identifiers.
- [ ] **Step 4: Verify nothing legitimate was renamed**: `git diff --stat` shows no `outcome`/`arc`/`epilogue` card identifiers changed.
- [ ] **Step 5: Commit** `refactor: say activity, not card, in activity identifiers`

### Task 2: Rename fields, events and `hand`

**Files:** `src/sim/life/types.ts`, `calendar.ts`, `bots.ts`, `preview.ts`, `src/sim/sessionLog.ts`, `src/app/lifeWeek.ts` and the tests that construct these values.

**Interfaces:**

- Consumes: Task 1 names.
- Produces: `Placement = { readonly activity: ActivityId }`; events `ActivityPlaced`, `ActivityRemoved`, `ActivityPlayed` each with `activity: ActivityId` (the `card:` field becomes `activity:`); `GoalPoints.card` becomes `.activity`; `LifeState.offered: readonly OfferedActivityId[]` (was `hand`); exposure roll records' `card` becomes `activity`. `CardRemoved` becomes `ActivityRemoved` here and is removed in Task 4.

- [ ] **Step 1: Rename** `Placement.card`, the event `type` strings and `card:` fields, `hand` to `offered`, with the LSP rename on each property (so unrelated `.hand` or `.card` on other types are not touched; grep any `.hand`/`.card` the LSP missed).
- [ ] **Step 2: Rename the session-log entries** in `src/sim/sessionLog.ts` that carry these names. Do not add a migration; `sessionLog.test.ts` round-trip tests keep working with the new names.
- [ ] **Step 3: Verify**: prettier on touched files, `mise run typecheck && mise run test`. Expected: pass.
- [ ] **Step 4: Commit** `refactor: say activity and offered, not card and hand, in life state and events`

### Task 3: Rename the UI style module, theme keys and CSS variables

**Files:** `git mv src/ui/cardStyle.ts src/ui/activityStyle.ts` (and `cardStyle.test.ts`), `src/theme/palette.ts` and `palette.test.ts`, `src/ui/lifePanel.ts`, and any file using `--zw-card-*`.

**Interfaces:**

- Produces: `activityTint`, `activityAccent`, `activityBadge`, `ACTIVITY_ICON`, `ACTIVITY_FAMILY`, `ActivityFamily`; palette keys `activity-<family>` and `activity-<family>-bg`; CSS variables `--zw-activity-<family>` and `--zw-activity-<family>-bg`. Find every user with `grep -rnE "zw-card-|\"card-|card-\\$\\{" src`.

- [ ] **Step 1: Rename** the module, helpers and constants; then the palette keys and every CSS variable reference, including the template-literal builders in `activityStyle.ts` (`card-${family}` becomes `activity-${family}`).
- [ ] **Step 2: Verify**: `mise run typecheck && mise run test && mise run build`. Then start `pitchfork start web` and check http://localhost:5199/ shows the activity tiles with the same colours (a missed variable renders transparent).
- [ ] **Step 3: Commit** `refactor: rename the activity style module and theme keys`

### Task 4: Rest is a real activity

**Files:**

- Modify: `src/sim/life/types.ts`, `activities.ts`, `calendar.ts`, `src/sim/params.ts` (a `rest` entry under `PARAMS.life.cards`, 0 points, 0 cost), `src/sim/validate.ts:169`, `src/sim/score.ts:137`, `src/sim/life/bots.ts:168`, `src/sim/life/preview.ts:108`, `src/sim/campaignBots.ts:133`, `src/app/lifeScreen.ts` (`:101-102`, `:182`, `:212`, `:267-269`, `:304`, `:327`), `src/app/lifePanelModel.ts` (`:66-96`, `:171-182`), `src/app/lifePlan.ts` (`:77-86`, `:149`, `:160`, `:209`), `src/ui/lifePanel.ts` (`:61`, `:590-611`), `src/app/lifeWeek.ts:88`
- Test: `src/sim/life/calendar.test.ts` (or the file that already holds `placeActivity` tests), `src/app/lifePlan.test.ts`, `src/app/lifePanelModel.test.ts`

**Interfaces:**

- Consumes: Tasks 1-3 names.
- Produces: `"rest"` in `ActivityId` (not in `OfferedActivityId`); `ActivityDef.rest?: true`; `export const REST_PLACEMENT: Placement` (frozen, `{ activity: "rest" }`) in `activities.ts`; `LifeState.plan: readonly (readonly Placement[])[]` (no `null`); `unplaceActivity` and `ActivityRemoved` and `Rested` are deleted; clearing a slot is `placeActivity(life, day, slot, "rest")`; `PickedActivity` (in `lifePlan.ts`) becomes `ActivityId`.

- [ ] **Step 1: Write failing tests** (calendar tests):
  - `all-rest week`: a fresh life from `newLife` has `plan.flat().every(p => p.activity === "rest")`; playing the whole week without placing anything ends with energy raised by `restEnergy` per slot, capped at `PARAMS.life.maxEnergy`, and zero `GoalPoints` events.
  - `rest can fill many slots`: `placeActivity(life, 0, 0, "rest")` twice in different slots succeeds; placing `"band"` twice in different slots still throws.
  - `rest needs no offer`: `placementProblems(lifeWithoutRestInOffered, 0, 0, "rest")` is `[]`.
  - `blocked slot stays blocked`: with a `SlotBlocked` event on a slot, `placementProblems(..., "rest")` includes `"that time slot is taken by"`.
  - `placing rest over an activity clears it`: after `placeActivity(l, 0, 0, "band")` then `placeActivity(..., "rest")`, slot 0 is `{ activity: "rest" }` and `band` can be placed elsewhere; the second call emits one `ActivityPlaced` with `activity: "rest"` and no `ActivityRemoved`.
  - `placing rest over rest is a no-op`: returns the same state and `events: []`.
  - `rest plan round-trips`: `JSON.parse(JSON.stringify(life))` deep-equals `life`, and `validate` accepts it.
  - `rest is played`: day-end events include `ActivityPlayed` with `activity: "rest"` for each rest slot, and no `Rested` event exists in the event union (type-level: a `satisfies` check, or grep in step 4).
- [ ] **Step 2: Run** `mise exec -- npx vitest run src/sim/life` and see the new tests fail.
- [ ] **Step 3: Implement** in `activities.ts` and `calendar.ts`: the `rest` text entry with `rest: true` and a `PARAMS.life.cards.rest` entry; `REST_PLACEMENT`; `newLife` fills `plan` with it; `placementProblems` skips the offered and already-placed checks and the energy check for rest but keeps the `slotProblem` and `blockedBy` checks; `placeActivity` returns `{ state: life, events: [] }` when the slot already holds the same activity and rest; day-end resolution replaces the `!p` branch with the `activityDef(p.activity).rest` branch (energy `+ restEnergy`, then `ActivityPlayed`); delete `unplaceActivity`, `ActivityRemoved`, `Rested`.
- [ ] **Step 4: Replace every plan-slot null check** found by `grep -rnE "plan\[[^]]*\]\[[^]]*\]|\.plan\b" src | grep -v "\.test\."` with a check of `.activity === "rest"` where it meant "empty": `lifeScreen.ts:269,327`, `lifePanelModel.ts:95`, `lifePlan.ts:77,149`, `campaignBots.ts:133`, `bots.ts:168`, `preview.ts:108`, `score.ts:137`, `validate.ts:169`, and in `calendar.ts:162,207,417,424,463`. Decide per site: "empty slot" means rest. Remove the `"rest" | null` casts and sentinel branches in `lifeScreen.ts`, `lifePanelModel.ts`, `lifePlan.ts`; clearing a slot calls `placeActivity(..., "rest")`.
- [ ] **Step 5: Panel**: render the rest tile from `activityDef("rest")` in the same list as other tiles, not as a separate button (`lifePanel.ts:590-611`); keep its position at the end of the tiles and its `aria-pressed`. Update `lifePanelModel.test.ts` and `lifePlan.test.ts` for the removed `restSelected` special case.
- [ ] **Step 6: Verify**: prettier on touched files, `mise run typecheck && mise run test && mise run test:balance`. Expected: all pass and the balance suites give the same numbers as before (a diff in a balance expectation means the energy path changed).
- [ ] **Step 7: Check in the browser** at http://localhost:5199/: plan a week with some activities, clear one by picking rest and tapping its slot, play the week.
- [ ] **Step 8: Commit** `refactor: make rest a real activity that fills every unplanned slot`

### Task 5: Docs, glossary check and final verification

**Files:** `docs/backlog.md`, `GLOSSARY.md`, `docs/specs/week-activities-design.md` and any doc naming the old identifiers (`grep -rnE "\b(CardId|HandCardId|cardDef|placeCard|unplaceCard|handFor|DOCTOR_CARD|cardStyle)\b" docs GLOSSARY.md CLAUDE.md`).

- [ ] **Step 1: Update** the docs found by that grep to the new identifier names; remove the "activity and rest" item and the `card` pointer to #20 from `docs/backlog.md`.
- [ ] **Step 2: Check** the Time slot, Rest and Activity glossary entries still read true under the new model; edit only if they do not.
- [ ] **Step 3: Verify no leftover**: `grep -rnE "\b(CardId|HandCardId|cardDef|placeCard|unplaceCard|pickCard|handFor|DOCTOR_CARD|CardPlaced|CardRemoved|CardPlayed|Rested)\b" src docs` returns nothing, and `grep -rn "\"rest\" | null" src` returns nothing.
- [ ] **Step 4: Run** `mise run check`. Expected: all tasks pass.
- [ ] **Step 5: Commit** `docs: update activity names and close the activity-and-rest backlog item` with the body line `Closes #20`.
