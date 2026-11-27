# Event deck polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the minors deferred from the event-deck branch: wrong or generic player text for the stomach bug, thin or vacuous tests, small code smells, and the spec's stale balance band.

**Architecture:** No new mechanics. Each task is a small, independent change on top of `feat/event-deck` (plan 2). Copy changes go through `lifeBeats` in `src/app/lifeModel.ts`; the sim rules in `src/sim/life/calendar.ts` stay as they are except for two guards.

**Tech Stack:** TypeScript, vitest, Vite. Run everything through `mise` (`mise run check`).

**Spec:** `docs/specs/replayability-design.md` (6.4 event deck, 9.9 band). Parent plan: `docs/plans/replayability-2-event-deck-plan.md`.

## Already done (commit `9536448`)

- The blocked-slot reason starts with a capital ("That slot is taken by ...").
- The blocked-cell `aria-label` says "taken by <event>".
- The stale "A late night:" comment in `advanceDay` now covers the event too.

## Global Constraints

- Player-facing text says "disease", never "character". No clinical claims in new copy.
- Do not edit `docs/specs/clinician-brief-nih.md`. Clinical unknowns become working assumptions in the spec.
- Organism names only via `src/sim/organisms.ts`.
- Event text in `src/sim/life/events.ts` is the only source for event titles and wording.
- Conventional commits. Feature branch `feat/event-deck`; no worktrees. No release, tag or push.
- `scoreVersion` stays 5: nothing here changes a score.

## Review Focus

- A stomach-bug week must read as a stomach bug on day 2 (energy line and pill line), not "a hectic day".
- A busy-night week must keep its "hectic day" wording.
- A day with both game night and an event must never promise a fix the event keeps (the note fixed in `bba427f`); copy changes must not undo it.
- Session logs from before this change must still load.
- `?event=` with a junk value must leave the drawn event alone.

## Not in this plan (needs Tracy's call, not a task)

- **Criterion 2 rests almost entirely on family dinner.** Fixing it means retuning events or the criterion. Raise it at the next balance pass.
- **Thin margins** (cleared floor 0.022 vs 0.02; criterion 2 at exactly 25%; `smarter.goals` 0.96 vs 0.95). Same pass. Changing a threshold without new evidence just moves the cliff.
- **Unverified by eye:** the narrow-phone layout, the -1 energy on screen, a click on the blocked family-dinner cell. Needs a real device.

---

### Task 1: Name the event in the pill and energy lines

**Files:**
- Modify: `src/sim/life/events.ts` (add `slipLine` to `EventDef`, for the two events that have a `slip`)
- Modify: `src/app/lifeModel.ts` (`lifeBeats`)
- Modify: the callers of `lifeBeats` (find with `grep -rn "lifeBeats(" src`) to pass the week's event
- Test: `src/app/lifeModel.test.ts`, `src/sim/life/events.test.ts`

**Interfaces:**
- Produces: `EventDef.slipLine: string | null`; `lifeBeats(events: readonly LifeEvent[], event?: EventId | null): string[]` (second argument optional, default `null`, so old callers compile).

- [ ] **Step 1: Write failing tests**
  - `events.test.ts`: "every event with a slip has a slipLine, every other has null" (loop `EVENT_IDS`; `slipLine !== null` iff `slip !== null`).
  - `lifeModel.test.ts`: `lifeBeats([MedsSkipped slipped because "event"], "stomachBug")` returns one line that contains "stomach bug" and not "hectic"; the same with `"busyNight"` returns "It was a hectic day, and the pills slipped."; with no event argument it still returns the busy-night wording (the old default).
  - `lifeModel.test.ts`: `lifeBeats([DayStarted, EnergyChanged 3 to 2], "stomachBug")` includes one beat naming the stomach bug and "1 less energy". The same `EnergyChanged` without a preceding `DayStarted` (a card's cost) adds no extra beat.
  - Wiring: the screen must pass the week's event to `lifeBeats`. `lifeScreen.ts` is draw code with no DOM test, so move the call into a pure `dayBeatLines(life: LifeState, events: readonly LifeEvent[]): string[]` in `lifeModel.ts` (it calls `lifeBeats(events, life.event)`), have the screen call that, and test it: a stomach-bug `LifeState` plus a slipped `MedsSkipped` gives the stomach-bug line. Without this the unit tests pass while the screen still says "hectic day".
- [ ] **Step 2: Run them, confirm each fails for the right reason**
  Run: `mise exec -- npx vitest run src/app/lifeModel.test.ts src/sim/life/events.test.ts`
- [ ] **Step 3: Implement**
  - `slipLine` for `stomachBug`: "The stomach bug made the day shaky, and the pills slipped." For `busyNight`: "It was a hectic day, and the pills slipped." Others: `null`. (Copy is Tracy's to reword; keep it in `events.ts` only.)
  - In `lifeBeats`, the `MedsSkipped` `because === "event"` case uses `eventDef(event).slipLine`, falling back to the busy-night line when `event` is absent.
  - New `EnergyChanged` case: emit a beat only when the previous event in the list is `DayStarted` and `to < from`: `"<title>: you start the day with <from - to> less energy."` Track the previous event with an index loop or a `prev` variable.
- [ ] **Step 4: Run the tests, then `mise run check`**
- [ ] **Step 5: Commit** `fix(ui): say which event slipped the pills and cost the energy`

### Task 2: Record the event in the session log

**Files:**
- Modify: `src/sim/sessionLog.ts` (near line 187, `MedsTaken`/`MedsSkipped`)
- Test: `src/sim/sessionLog.test.ts`

**Interfaces:**
- Consumes: `LifeState.event`, `MedsSkipped.because`.
- Produces: log entries carry the week's `event` and a skipped dose's `because`. Both fields optional, so older logs parse unchanged.

- [ ] **Step 1: Write failing tests**
  - A logged week with `event: "stomachBug"` includes `event: "stomachBug"` in that week's entry.
  - A slipped dose entry includes `because: "event"` (and `"lateNight"` for a late night).
  - A fixture log without either field still loads and re-exports without them.
- [ ] **Step 2: Run, confirm fail** (`mise exec -- npx vitest run src/sim/sessionLog.test.ts`)
- [ ] **Step 3: Implement** the two optional fields where the entries are built; read `sessionLog.ts` first and follow its existing field style.
- [ ] **Step 4: Run `mise run check`**
- [ ] **Step 5: Commit** `feat(sim): log the week's event and why a dose slipped`

### Task 3: Two small guards in the sim

**Files:**
- Modify: `src/sim/life/calendar.ts` (`energyPlan`, `slipWithoutLateNight`, and whichever wrapper repeats the null check; see `medForecast` near line 747 and `src/app/lifeModel.ts` where `slipWithoutLateNight` is used)
- Test: `src/sim/life/calendar.test.ts`

- [ ] **Step 1: Write failing tests**
  - `energyPlan`: with a hand-built event def whose drop is on `day: 0` and a state at `life.day === 0` that has not yet started the day, the plan applies the drop once (test through a small exported helper or by stubbing `eventDef`; if that is awkward, assert instead that `advanceDay` and `energyPlan` agree on energy after day start for every real event). Prefer the agreement test: it needs no stub.
  - The `.find(...)!` in the Task 4 slip tests becomes a helper that throws "no seed found" with the search range; add one test that the helper throws on an empty range.
- [ ] **Step 2: Run, confirm fail**
- [ ] **Step 3: Implement** the smallest guard that makes both agree. If `slipWithoutLateNight` and its sibling share a null check, extract it once.
- [ ] **Step 4: `mise run check`**
- [ ] **Step 5: Commit** `refactor(sim): keep the energy plan and the day start in step`

### Task 4: Tidy the life screen and pin the card face

**Files:**
- Modify: `src/app/lifeScreen.ts` (IIFE and the double `eventDef` call)
- Modify: `src/app/main.ts` (export `parseEvent` or move it to `src/app/arcModel.ts`; pick the one that matches where `parseStart` lives)
- Test: `src/app/lifeModel.test.ts` or the model file's test, and a new `parseEvent` test

- [ ] **Step 1: Write failing tests**
  - `parseEvent`: a known id returns it; `"nope"`, `""` and `null` return `undefined`.
  - `blockedTitle(life: LifeState, day: number, slot: number): string | null` and `eventBanner(life: LifeState): { title: string; text: string } | null`: pure functions in `lifeModel.ts` replacing the inline mapping in `lifeScreen.ts` (the IIFE and the double `eventDef` call). Tests: `blockedTitle` gives "Family dinner" for day 0 evening of a family-dinner week and `null` for any other slot or a week with no event; `eventBanner` gives the stomach bug's title and text, and `null` when `life.event` is `null`.
  - (Done already, `earlyHomeCardLine` is tested in `lifeModel.test.ts`.) The game-night card face on an event day: a test that its percentage matches `slipChanceFor`'s larger chance. Find where the card face shows a percentage with `grep -n "lateNight" src/app/lifeModel.ts`; if it prints a fixed late-night number, that is the bug to fix here.
- [ ] **Step 2: Run, confirm fail** (the first fails only because `parseEvent` is not exported; that is fine)
- [ ] **Step 3: Implement.** Replace the IIFE with a named local; call `eventDef` once.
- [ ] **Step 4: `mise run check`**
- [ ] **Step 5: Commit** `refactor(app): name the event helper and pin its parser`

### Task 5: Tighten the weak tests

**Files:**
- Test: `src/sim/life/events.test.ts`, `src/sim/life/calendar.test.ts`, `src/sim/events.solvability.test.ts`, `src/sim/life/bots.test.ts` (whichever holds each; `grep` by the test name)

Each bullet is one change. All are test-only; run each against the unchanged production code and expect it to pass, then break the production line it guards and expect it to fail (revert after). This is the proof the test has teeth.

- [ ] A table test: for each `EVENT_IDS`, `eventDef(id)` has the exact `title`, `text` and `restSlot` listed in the plan's decisions (read `src/sim/life/events.ts` and copy the current values).
- [ ] Blocked slots: a card planted straight into a blocked slot of `LifeState.plan` is rejected or ignored by `advanceDay` (read how `placeCard` and `advanceDay` treat it, assert that behaviour), and the rng test asserts there is no `Rested` event for the blocked slot.
- [ ] Hand legality runs over seeds 1..20, not seed 1.
- [ ] Solvability runs over seeds 1..20 for every event, not seed 1.
- [ ] Energy: remove the vacuous `expect` in the `EnergyChanged` loop, or make it compare the `to` value.
- [ ] Pill risk: add an "event chance larger than late night" case and a tie case (`slipCause` goes to the late night), and a negative case where `slip.day` is another day gives `null`.
- [ ] Run: `mise run check`
- [ ] Commit `test(sim): give the event tests teeth`

### Task 6: Correct the spec and the parent plan

**Files:**
- Modify: `docs/specs/replayability-design.md` (open question 9.9)
- Modify: `docs/plans/replayability-2-event-deck-plan.md` (the "Decisions" balance band)

- [ ] **Step 1:** Replace the 60-90% adaptive goal-rate band with the three criteria that shipped: every event stays solvable; a fixed-shape plan misses the goal in at least 25% of seeds while the adaptive bot meets it in at least 85%; the risky bot meets it in at least 50%. Give the reason in one sentence: the goal counts life points only, so an adaptive bot stays near 95% by solvability.
- [ ] **Step 2:** Keep the clinical wording as a working assumption; do not touch the brief.
- [ ] **Step 3:** Commit `docs: replace the withdrawn balance band with the shipped criteria`

---

## Order and size

Tasks 1, 2 and 4 change behaviour or exports; 3 and 5 are guards and tests; 6 is docs. Do 6 first (a minute, no risk), then 1, 2, 3, 4, 5. All six are small. Native execution is enough; the single fresh whole-branch review at the end covers it.
