# Harder mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add one harder way to play the summer arc, as a parameter set the player picks from the arc picker, with its own best scores.

**Architecture:** A `DifficultyId` (`"standard"` or `"harder"`) selects deltas from `PARAMS.difficulty`. The campaign stores it (absent means standard, so every existing state and test stays identical), applies three levers (week-1 starting energy, the energy recovered between weeks, the full fight's turn limit), and the run, the best-score key, the picker and the held-run line carry it. Standard play is untouched by construction: its deltas are all 0.

**Tech Stack:** TypeScript, vitest, Vite, plain DOM. Run everything through `mise` (`mise run check`).

**Spec:** `docs/specs/replayability-design.md` (6.7 "Harder modes", section 10 step 2). Related: 6.4 for how events are balanced.

## Decisions (made while planning; overrule any of them)

- **Levers: energy and the fight clock. Not the goal.** Measured with `enumeratePlans` (seed 1, hand of the week): a goal of 14 leaves week 2 with zero winning plans under exam review, stomach bug and family dinner, so a tougher goal is unsolvable. Starting week 1 at 4 energy instead of 5 stays solvable under every event (the fewest winning plans is 38 of 6,084, under family dinner), and week 2's energy is `min(6, left + weekRecovery + outcome)`, so `weekRecovery` is the lever there. The full fight's `maxTurns` (6) already has a loadout override, so the clock needs no new plumbing.
- **Starting values** (to be set by measurement in Task 2): `startEnergyLess: 1`, `weekRecoveryLess: 1`, `fullTurnsLess: 1`. Skirmishes keep their 4 turns.
- **Unlocked from the start.** No gating behind a first finish. Spec 6.7 says unlocks widen options and are never required to play, and gating would need a record that carries between summers, which does not exist yet.
- **A third picker item, not a toggle.** "Arc 2: Summer, harder" sits under "Arc 2: Summer" in the arc picker. Data-driven, one tap, its own best scores. Only the campaign arc gets one; the tutorial does not.
- **Both variants.** Difficulty is independent of the XL or AR choice.
- **Not in a shared seed.** A seed reproduces a week; the difficulty is chosen by the receiving player (spec 7).
- **Copy is neutral and never says one way is "for experts" or "easier".** Wording in this plan ("Harder summer", "A summer with less energy to spare and a shorter fight clock") is a draft for Tracy to reword. It makes no clinical claim.

## Global Constraints

- Player-facing text says "disease", never "character". No clinical claims in new copy.
- Do not edit `docs/specs/clinician-brief-nih.md`.
- Standard play stays identical: same saved best-score ids (no migration), same campaign state, same session logs plus one optional field.
- `scoreVersion` stays 5.
- A held run replays correctly: everything difficulty changes is stored in the `Campaign`, never read from a global.
- Conventional commits. Feature branch `feat/harder-mode`; no worktrees. No release, tag or push.

## Review Focus

- A standard summer is identical to before: the same campaign state JSON (no new key), the same best-score id, the same picker lines for the standard item.
- Harder and standard best scores never mix: same arc, variant and seed, different ids; the standard item's "Best scores" never lists harder runs and the reverse.
- Replay and New game on a harder summer stay harder; Continue on the title says it is harder.
- The tutorial arc never offers or accepts a difficulty.
- Every event, both weeks, still has a winning plan at harder settings (the plan-2 balance rules still hold).

---

### Task 1: Difficulty in the sim

**Files:**
- Create: `src/sim/difficulty.ts`
- Modify: `src/sim/params.ts` (add `PARAMS.difficulty`), `src/sim/campaign.ts` (`Campaign.difficulty?`, `CampaignOptions.difficulty?`, `createCampaign`, `carryPreview`, where the loadout is built, `weekStarted` is unaffected)
- Test: `src/sim/difficulty.test.ts`, `src/sim/campaign.test.ts`

**Interfaces:**
- Produces: `type DifficultyId = "standard" | "harder"`; `const DIFFICULTIES: readonly DifficultyId[]`; `difficultyOf(c: Pick<Campaign, "difficulty">): DifficultyId` (absent gives `"standard"`); `PARAMS.difficulty: Record<DifficultyId, { startEnergyLess: number; weekRecoveryLess: number; fullTurnsLess: number }>`; `Campaign.difficulty?: DifficultyId` (omitted when standard); `CampaignOptions.difficulty?: DifficultyId`.

- [ ] **Step 1: Write failing tests**
  - `difficulty.test.ts`: every key of `PARAMS.difficulty` is in `DIFFICULTIES`; `standard` has all three deltas 0; `harder` has each delta at least 1; `difficultyOf({})` is `"standard"`.
  - `campaign.test.ts`:
    - `createCampaign({ seed: 1 })` JSON-equals `createCampaign({ seed: 1, difficulty: "standard" })` and has no `difficulty` key.
    - `createCampaign({ seed: 1, difficulty: "harder" }).state.life.energy` is `PARAMS.life.startEnergy - PARAMS.difficulty.harder.startEnergyLess`, and an explicit `energy` option still wins.
    - `carryPreview` for a harder campaign gives `energy.recovery` one less than `PARAMS.campaign.weekRecovery`, and its `next` follows (still capped at `PARAMS.life.maxEnergy`).
    - The loadout of a harder campaign's full battle has `maxTurns === 6 - 1`; a harder skirmish keeps `PARAMS.campaign.skirmish.maxTurns`; a standard one leaves `maxTurns` undefined as today.
    - The difficulty survives a week boundary and a JSON round trip.
- [ ] **Step 2: Run, confirm each fails for the right reason**
  Run: `mise exec -- npx vitest run src/sim/difficulty.test.ts src/sim/campaign.test.ts`
- [ ] **Step 3: Implement** the file, the params block (`standard: { 0, 0, 0 }`, `harder: { 1, 1, 1 }`) and the three levers. `carryPreview` and the loadout read `c.difficulty` from the campaign, never a global. Omit the key for standard.
- [ ] **Step 4: Run the tests, then `mise run check`** (the existing balance tests must pass unchanged).
- [ ] **Step 5: Commit** `feat(sim): add a harder difficulty to the campaign`

### Task 2: Measure and set the harder numbers

**Files:**
- Modify: `src/sim/params.ts` (the `harder` deltas only, and the comment above them)
- Test: `src/sim/difficulty.balance.test.ts` (new)

**Interfaces:**
- Consumes: Task 1; `enumeratePlans` (`src/sim/enumerate.ts`); the bots in `src/sim/life/bots.ts` and the battle bots used by `src/sim/battleDepth.balance.test.ts`; `playWeek`.

Acceptance criteria, over both weeks and every event (and no event), harder settings. These are working assumptions measured from the standard numbers; if a criterion cannot hold, change the harder deltas, never the deck, the goal or the thresholds, and ledger the change.

- [ ] **Step 1: Write the criteria as tests** (they may fail at first)
  1. **Solvable.** `enumeratePlans` finds a plan reaching `PARAMS.life.goalTarget` for week 1 and for week 2 (week 2's energy read from a played harder campaign's `carryPreview`, never guessed), under each event and none.
  2. **Harder for a person, not only a bot.** The share of legal plans that reach the goal is at most 60% of the standard share for the same week and event, and at least 20 plans remain.
  3. **Still winnable by a planner.** The adaptive bot (`bestPlacements`) meets the goal in at least 85% of 300 seeds, as in plan 2.
  4. **A tighter fight.** The thoughtful bot clears a full fight after a smart week in at least 75% and at most 92% of 300 seeded campaigns (standard: 98%, see spec 3.1); `engulfAll` does not clear more often than at standard.
- [ ] **Step 2: Run them and read the measured values** (`mise exec -- npx vitest run src/sim/difficulty.balance.test.ts`). Expected: some may fail with the starting deltas.
- [ ] **Step 3: Adjust the `harder` deltas** until all four hold; record the measured numbers in the test as the assertions, with the same tolerance the neighbouring balance tests use.
- [ ] **Step 4: `mise run check`**
- [ ] **Step 5: Commit** `test(sim): measure the harder summer`

### Task 3: Best scores keyed by difficulty

**Files:**
- Modify: `src/app/bestScores.ts` (`BestKey`, `bestId`, `listBest`), `src/app/arcModel.ts` (`bestsText`, `arcChoices` call sites), `src/app/interludeScreen.ts` (`recordOnce`)
- Test: `src/app/bestScores.test.ts`, `src/app/arcModel.test.ts`

**Interfaces:**
- Consumes: `DifficultyId` (Task 1). `Run.difficulty: DifficultyId` is added in Task 4; this task takes the value as a parameter and `recordOnce` reads it after Task 4 (do Tasks 3 and 4 together if the executor prefers).
- Produces: `BestKey.difficulty?: DifficultyId`; `bestId` appends `|harder` only when difficulty is `"harder"`; `listBest(variant: string, difficulty?: DifficultyId, storage?)` returns only that difficulty's entries (default standard); `bestsText(arc, variant, entries, max)` unchanged.

- [ ] **Step 1: Write failing tests**
  - `bestId({ scoreVersion: 5, arc: "summer", variant: "xl", seed: 3 })` is exactly `"5|summer|xl|3"` (the current form), with and without `difficulty: "standard"`; with `"harder"` it is `"5|summer|xl|3|harder"`.
  - `listBest("xl", "harder", fake)` returns only entries whose id ends `|harder`; `listBest("xl", undefined, fake)` and `"standard"` return none of them; entries saved before this change still list under standard.
  - Recording a harder and a standard run on the same arc, variant and seed keeps two entries.
  - `arcChoices` for the standard summer item lists only standard bests (a stored harder entry never appears under it).
- [ ] **Step 2: Run, confirm they fail** (`mise exec -- npx vitest run src/app/bestScores.test.ts src/app/arcModel.test.ts`)
- [ ] **Step 3: Implement.** The suffix keeps `id.split("|")[1]` (arc) and `[2]` (variant) valid. Thread `difficulty` through `arcChoices`, `pickerChoices` and `recordOnce`.
- [ ] **Step 4: `mise run check`**
- [ ] **Step 5: Commit** `feat(app): keep harder best scores apart from standard ones`

### Task 4: The run and screens carry the difficulty

**Files:**
- Modify: `src/app/run.ts` (`RunOptions.difficulty?`, `Run.difficulty`), `src/app/screen.ts` (`arcPlay` request gets `difficulty?: DifficultyId`), `src/app/arcModel.ts` (`completeButtons` keeps it, `heldLine`, `parseDifficulty`, `isDebugStart`, `parseStart`), `src/app/main.ts`, `src/sim/sessionLog.ts` (optional `difficulty` on the `session` entry)
- Test: `src/app/run.test.ts`, `src/app/arcModel.test.ts`, `src/sim/sessionLog.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 3.
- Produces: `createRun({ difficulty })` builds a harder campaign; `run.difficulty`; `parseDifficulty(raw: string | null): DifficultyId | undefined` (`"harder"` only; anything else, `""` and `null` give `undefined`); `completeButtons(arc, variant, seed?, randomSeed?, difficulty?)`; `heldLine` ends `· <variant label> · Harder summer` for a harder run.

- [ ] **Step 1: Write failing tests**
  - `run.test.ts`: a run created with `difficulty: "harder"` has a harder campaign and `run.difficulty === "harder"`; default runs are standard and their `exportJson()` has no `difficulty`.
  - `sessionLog.test.ts`: a harder run's first (`session`) entry carries `difficulty: "harder"`; a standard one has none; an old log still loads.
  - `arcModel.test.ts`: `parseDifficulty` cases above; `completeButtons("summer", "xl", 7, undefined, "harder")` gives Replay, New game and the picker targets that all carry `difficulty: "harder"`, and with no difficulty carry none; `heldLine` for a harder campaign says "Harder summer", for a standard one is unchanged; `?difficulty=harder` makes `isDebugStart` true and `parseStart` still returns the right start.
  - The tutorial arc ignores a difficulty: `completeButtons("tutorial", "xl", undefined, undefined, "harder")` carries none.
- [ ] **Step 2: Run, confirm they fail**
- [ ] **Step 3: Implement.** Only `arcPlay` carries difficulty; `?difficulty=harder` is a debug lever like `?event=` (read in `main.ts`, parsed in `arcModel.ts`).
- [ ] **Step 4: `mise run check`**
- [ ] **Step 5: Commit** `feat(app): carry the difficulty from the picker to the run`

### Task 5: The picker offers it

**Files:**
- Modify: `src/app/arcs.ts` (data for the harder item), `src/app/arcModel.ts` (`arcChoices`), `src/app/menuScreens.ts` only if the item needs more than data
- Test: `src/app/arcModel.test.ts`

**Interfaces:**
- Consumes: Tasks 3 and 4.
- Produces: `ArcDef.harder?: { label: string; blurb: string }` on the campaign arc only; `arcChoices` emits, after each arc that has one, a `MenuChoice` whose `to` is `{ mode: "arcPlay", arc, variant, difficulty: "harder" }` and whose lines are that difficulty's best scores or the no-score line.

- [ ] **Step 1: Write failing tests**
  - `arcChoices("xl")` has the standard summer item followed immediately by a harder one with label `"Arc 2: Summer, harder"` (draft copy) and a blurb that names the changes in plain words and makes no comparison with other players or variants; the tutorial has no harder item.
  - The harder item's lines come from harder bests only; with none it shows the existing no-score line.
  - `needsReplaceConfirm` is true for the harder item when a summer is held (it replaces a held summer like any campaign start).
  - The harder item's target is `arcPlay` with `difficulty: "harder"` and no seed.
- [ ] **Step 2: Run, confirm they fail**
- [ ] **Step 3: Implement** as data, in the picker's existing order.
- [ ] **Step 4: `mise run check`**
- [ ] **Step 5: Check by eye** with `pitchfork start web`: open the arc picker, start the harder summer, confirm the week starts at 4 energy and the title's Continue line says "Harder summer". Narrow viewport if you can; say what you could not see.
- [ ] **Step 6: Commit** `feat(app): offer a harder summer in the arc picker`

### Task 6: Record it

**Files:**
- Modify: `CHANGELOG.md` (`[Unreleased]`), `docs/specs/replayability-design.md` (6.7 and section 10 step 2: harder mode built; skirmish objective still open), `docs/backlog.md`

- [ ] **Step 1:** Add a CHANGELOG line (player-facing, plain: "a harder summer in the arc picker, with its own best scores"). Tick step 2a in the spec's order; note the lever choice and the goal-14 finding in 6.7.
- [ ] **Step 2:** Add to `docs/backlog.md`: further tiers (an "easier" or a third harder tier), any harder-mode copy awaiting Tracy's wording, and what was not seen by eye.
- [ ] **Step 3: Commit** `docs: record the harder summer`

---

## Order and size

Do Tasks 1 to 6 in order; Tasks 3 and 4 can be done together. Task 2 is the only one that needs judgment (the numbers); the rest is plumbing the tests pin down. A mistake would ship scores that mix across difficulties, which Task 3's tests exist to stop, so a review per task earns its cost.
