# Life event deck: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each week draws one life event from a four-event deck, shown at week start, that changes what the player can plan: a blocked slot, a drop in energy, or a risk to the day's pills.

**Architecture:** A new pure module `src/sim/life/events.ts` holds the deck (words) and a seeded draw. Numbers live in `PARAMS.life.events`. `LifeState.event` records the week's event. `calendar.ts` applies three effects through its existing seams: `placementProblems` and `energyPlan` (blocked slots, energy), `advanceDay` (energy at day start), and `slipChanceFor` (the existing dose-slip roll). The UI adds a banner, a blocked-slot cell and beat and note copy.

**Tech Stack:** TypeScript, Vite, Vitest, plain DOM. Run everything through `mise`.

**Spec:** `docs/specs/replayability-design.md` section 6.4 and section 10 step 3; the idea comes from `docs/specs/week-phase-design.md` Option B. That doc's example deck is revised here (see "Decisions" below).

**Branch:** work on a feature branch, `feat/event-deck`, cut from `main`. No worktree.

## Decisions this plan makes (change them freely)

- **The deck is four events**, in this order: `examReview`, `stomachBug`, `familyDinner`, `busyNight`.
  - `examReview`: day 3 daytime slot is blocked.
  - `familyDinner`: day 1 evening slot is blocked.
  - `stomachBug`: at the start of day 2, energy drops by 1; day 2's pills slip with 50% unless day 2's daytime slot is a rest.
  - `busyNight`: day 2's pills slip with 30% unless day 2's evening slot is a rest.
- **Rain is not in the deck.** The design doc's "rain on day 2" changes card points, which ripples into card faces, previews and `cardChoices`. It is a follow-up.
- **The week's event is `DECK[(mix(seed) + week - 1) % 4]`**, so two consecutive weeks never repeat, and the draw is a pure function of seed and week (it never reads `life.rng`).
- **One roll per day for the pills.** An event's slip and a late-night card's slip on the same day combine as the larger chance, using the existing `slipRoll`.
- **No event touches day 0's energy or pills.** Blocked slots may be on day 0.
- **A blocked slot is neither a rest nor a card:** no energy refund, no points.
- **Wording:** the stomach-bug and busy-night copy gives no medical advice (the design doc flags stomach-upset wording for a clinician check; keep it a game rule and a working assumption recorded here. The delivered clinician brief is closed to new items, so the wording waits for the next contact with a clinician).

## Global Constraints

- Player-facing text says "disease", not "character", and never implies anyone's fault for a missed dose (`CLAUDE.md`, spec 6.4).
- No screen is monochrome; a phase's controls live in that phase's area (`CLAUDE.md`, UI rules). The banner goes in the life panel, not elsewhere.
- The sim stays pure data and plain JSON; no classes, Maps or functions in `LifeState` (`src/sim/life/types.ts`).
- Numbers live in `PARAMS` (`src/sim/params.ts`); words and structure live in `events.ts`.
- The draw must not change any existing dice: same seed and week keep the same exposure rolls (`cardRoll`) and the same `life.rng` stream.
- `PARAMS.score.version` goes from 4 to 5, because the same seed now plays differently and best scores are keyed by version.
- Conventional commits. Format only the files you edit (`mise exec -- npx prettier --write <files>`), not the whole tree.

## Review Focus

- A hand card that is left with no legal slot under some event (the trip is day 3 evening only; game night is evening only). Pinned in Task 2.
- A plan that passes the energy check at placement but goes below zero when the day plays, because the event's energy drop was not in `energyPlan`. Pinned in Task 3.
- A blocked slot treated as a rest (free energy) or as a played card (points). Pinned in Task 2.
- The draw shifting existing dice, so old seeds replay differently. Pinned in Task 1.
- An event that makes the week goal unreachable for some hand. Pinned in Task 5.
- A bad `?event=` value crashing instead of falling back. Pinned in Task 6.

---

### Task 1: The deck, the draw and `LifeState.event`

**Files:**
- Create: `src/sim/life/events.ts`
- Modify: `src/sim/params.ts` (add `campaign.eventSalt` beside `diceSalt`; add `life.events`), `src/sim/life/types.ts`, `src/sim/life/calendar.ts` (`LifeOptions`, `createLife`, `weekStartEvents`)
- Test: `src/sim/life/events.test.ts`

**Interfaces:**
- Produces, in `events.ts`:
  - `type EventId = "examReview" | "stomachBug" | "familyDinner" | "busyNight"` (exported from `types.ts`, re-used here)
  - `const EVENT_IDS: readonly EventId[]` in deck order
  - `interface EventDef { id: EventId; title: string; text: string; blocks: readonly { day: number; slot: number }[]; energy: { day: number; delta: number } | null; slip: { day: number; chance: number; restSlot: number } | null }`
  - `eventDef(id: EventId): EventDef`
  - `eventFor(seed: number, week: number): EventId`
- Produces, in `types.ts`: `LifeState.event: EventId | null`; `LifeEvent` gains `{ type: "WeekEvent"; event: EventId }` and `{ type: "SlotBlocked"; day: number; slot: number; event: EventId }`; `MedsSkipped` gains `because?: "lateNight" | "event"`.
- Produces, in `calendar.ts`: `LifeOptions.event?: EventId | null` (omitted draws `eventFor`, `null` means none); `weekStartEvents` emits `WeekEvent` first when the week has an event.

- [ ] **Step 1: Create the branch**

Run: `git switch -c feat/event-deck`
Expected: `Switched to a new branch 'feat/event-deck'`

- [ ] **Step 2: Write the failing tests in `src/sim/life/events.test.ts`**

```ts
it("draws the same event for the same seed and week", () => {
  expect(eventFor(7, 1)).toBe(eventFor(7, 1));
});
it("never repeats an event in consecutive weeks", () => {
  for (let seed = 1; seed <= 200; seed++)
    expect(eventFor(seed, 2)).not.toBe(eventFor(seed, 1));
});
it("uses every event across seeds", () => {
  const seen = new Set(Array.from({ length: 200 }, (_, i) => eventFor(i + 1, 1)));
  expect([...seen].sort()).toEqual([...EVENT_IDS].sort());
});
it("leaves the week's dice alone", () => {
  const a = createLife({ seed: 7 });
  const b = createLife({ seed: 7, event: null });
  expect(a.rng).toEqual(b.rng);
  expect(a.event).toBe(eventFor(7, 1));
  expect(b.event).toBeNull();
});
it("acts on energy and pills only from day 2 on", () => {
  for (const id of EVENT_IDS) {
    const d = eventDef(id);
    if (d.energy) expect(d.energy.day).toBeGreaterThanOrEqual(1);
    if (d.slip) expect(d.slip.day).toBeGreaterThanOrEqual(1);
  }
});
it("is plain JSON", () => {
  const life = createLife({ seed: 3 });
  expect(JSON.parse(JSON.stringify(life))).toEqual(life);
});
it("opens the week with its event", () => {
  const life = createLife({ seed: 3, event: "stomachBug" });
  expect(weekStartEvents(life)[0]).toEqual({ type: "WeekEvent", event: "stomachBug" });
  expect(weekStartEvents(createLife({ seed: 3, event: null }))).toEqual([]);
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `mise exec -- npx vitest run src/sim/life/events.test.ts`
Expected: FAIL, `events` module not found.

- [ ] **Step 4: Implement**

- `EventId` and the new `LifeEvent` variants in `types.ts`; `event: EventId | null` on `LifeState`.
- `PARAMS.campaign.eventSalt` (a new 32-bit constant) and `PARAMS.life.events`: per event the numbers from "Decisions" (`blocks`, `energy`, `slip`, with `restSlot` 0 for `stomachBug` and 1 for `busyNight`).
- `events.ts`: `EVENT_IDS` in deck order; `eventDef` joins the words below with the numbers from `PARAMS.life.events`; `eventFor` is `EVENT_IDS[(Math.imul(seed ^ PARAMS.campaign.eventSalt, 0x9e3779b1) >>> 0 + week - 1) % EVENT_IDS.length]` (mind operator precedence: parenthesise the sum).
- `createLife`: `event: opts.event === undefined ? eventFor(opts.seed, week) : opts.event`. Do not read or write `rng`.
- Words (exact):
  - `examReview`: title "Exam review", text "Day 3 morning is taken up by exam review. Plan around it."
  - `familyDinner`: title "Family dinner", text "Day 1 evening is a family dinner. Plan around it."
  - `stomachBug`: title "Stomach bug", text "A stomach bug on day 2: you start that day with 1 less energy, and the day's routine is shaky unless you rest that morning."
  - `busyNight`: title "Busy night at home", text "Day 2 evening is hectic at home, and the usual pill reminder may get missed unless you keep the evening quiet."

- [ ] **Step 5: Run the tests to verify they pass**

Run: `mise exec -- npx vitest run src/sim/life/events.test.ts`
Expected: PASS.

- [ ] **Step 6: Run the full suite**

Run: `mise run check`
Expected: it may fail in tests that build a `LifeState` literal, or that call `createLife` and assume an unevented week (`score.enumeration.test.ts` does). Fix only those: add `event: null` to the literal or to the `createLife` options. Balance tests may drift; Task 5 handles them, so if only balance tests fail, note it and go on.

- [ ] **Step 7: Commit**

```bash
git add src/sim/life/events.ts src/sim/life/events.test.ts src/sim/params.ts src/sim/life/types.ts src/sim/life/calendar.ts
git commit -m "feat(sim): draw a life event for each week"
```

---

### Task 2: Blocked slots

**Files:**
- Modify: `src/sim/life/calendar.ts` (`placementProblems`, `energyPlan`, `advanceDay`)
- Test: `src/sim/life/events.test.ts`

**Interfaces:**
- Consumes: `eventDef`, `EventId`, `LifeState.event` (Task 1).
- Produces: `blockedBy(life: LifeState, day: number, slot: number): EventId | null` exported from `calendar.ts`.

- [ ] **Step 1: Write the failing tests**

```ts
it("refuses a card in a blocked slot", () => {
  const life = createLife({ seed: 1, event: "examReview" });
  expect(blockedBy(life, 2, 0)).toBe("examReview");
  expect(blockedBy(life, 2, 1)).toBeNull();
  expect(placementProblems(life, 2, 0, "band").join()).toContain("Exam review");
  expect(placementProblems(life, 2, 1, "band")).toEqual([]);
});
it("gives no energy for a blocked slot, unlike a rest", () => {
  // A card on day 2's evening brings energy below the maximum, so a refund would show.
  const place = (event: EventId | null) =>
    placeCard(createLife({ seed: 1, event }), 1, 1, "yard").state;
  const blocked = energyPlan(place("examReview"));
  const open = energyPlan(place(null));
  expect(blocked[2][0]).toBe(blocked[1][1]);
  expect(open[2][0]).toBe(open[1][1] + PARAMS.life.restEnergy);
});
it("plays a blocked slot as neither a rest nor a card, and keeps the rng stream", () => {
  const play = (event: EventId | null) => {
    let s = createLife({ seed: 1, event });
    const events: LifeEvent[] = [];
    while (!weekOver(s)) { const r = advanceDay(s); s = r.state; events.push(...r.events); }
    return { s, events };
  };
  const withEvent = play("examReview");
  const without = play(null);
  expect(withEvent.events).toContainEqual({ type: "SlotBlocked", day: 2, slot: 0, event: "examReview" });
  expect(withEvent.s.rng).toEqual(without.s.rng);
  expect(withEvent.s.goal.points).toBe(0);
});
it("leaves every hand card a legal slot under every event", () => {
  for (const event of EVENT_IDS) for (const week of [1, 2]) {
    const life = createLife({ seed: 1, week, event });
    for (const base of life.hand) {
      const ok = [0, 1, 2].some((d) => [0, 1].some((s) =>
        placementProblems(life, d, s, base).length === 0));
      expect(ok, `${event} week ${week} ${base}`).toBe(true);
    }
  }
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `mise exec -- npx vitest run src/sim/life/events.test.ts`
Expected: FAIL, `blockedBy` is not exported.

- [ ] **Step 3: Implement**

- `blockedBy(life, day, slot)`: the event id when `eventDef(life.event).blocks` contains `{day, slot}`, else `null`.
- `placementProblems`: after the slot check, when `blockedBy` is non-null push `that slot is taken by ${title}`.
- `energyPlan`: a blocked slot leaves `e` unchanged (no refund, no cost).
- `advanceDay`, inside the slot loop: a blocked slot still does `rng = rngNext(rng).rng`, changes no energy, pushes `{ type: "SlotBlocked", day, slot, event }`, and skips the rest branch.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `mise exec -- npx vitest run src/sim/life/events.test.ts`
Expected: PASS. If the hand-card test fails for a card, the deck's blocked slot breaks that hand: change the deck, not the test.

- [ ] **Step 5: Commit**

```bash
git add src/sim/life/calendar.ts src/sim/life/events.test.ts
git commit -m "feat(sim): let an event block a slot"
```

---

### Task 3: Energy drop at day start

**Files:**
- Modify: `src/sim/life/calendar.ts` (`energyPlan`, `advanceDay`)
- Test: `src/sim/life/events.test.ts`

**Interfaces:**
- Consumes: `eventDef(id).energy` (Task 1).
- Produces: none new; `energyPlan` and `advanceDay` change behavior.

- [ ] **Step 1: Write the failing tests**

```ts
it("drops energy by 1 as day 2 starts", () => {
  // Day 1 is two rests: 5, 6, 6. Day 2 then starts with the drop: 6 to 5.
  const withEvent = advanceDay(createLife({ seed: 1, event: "stomachBug" }));
  const open = advanceDay(createLife({ seed: 1, event: null }));
  expect(withEvent.events).toContainEqual({ type: "EnergyChanged", from: 6, to: 5 });
  expect(withEvent.state.energy).toBe(open.state.energy - 1);
});
it("counts the drop in the energy plan, so placement and play agree", () => {
  const place = (event: EventId | null) =>
    placeCard(createLife({ seed: 1, event }), 0, 0, "yard").state;
  expect(energyPlan(place("stomachBug"))[1][0]).toBe(
    energyPlan(place(null))[1][0] - 1,
  );
});
it("never plays a plan its energy check allowed into negative energy", () => {
  // Fill the week with every card that fits; each placementProblems said "no problems".
  const life = fillWeek(createLife({ seed: 1, event: "stomachBug" }));
  let s = life;
  while (!weekOver(s)) s = advanceDay(s).state;
  expect(s.energy).toBeGreaterThanOrEqual(0);
});
```

Write the `fillWeek` helper in the test file: for each hand card in order, place its first version in the first slot where `placementProblems` is empty, recomputing the life after each placement.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `mise exec -- npx vitest run src/sim/life/events.test.ts`
Expected: FAIL (energy is equal, not 1 lower).

- [ ] **Step 3: Implement**

- `advanceDay`: after `DayStarted` is pushed and `s.day` is the new day, if `eventDef(s.event)?.energy?.day === s.day`, set `energy = Math.max(0, s.energy + delta)`, push `EnergyChanged`, and carry it into `s`.
- `energyPlan`: when iterating `day`, if `day > life.day` and `day === energy.day`, add `delta` to `e` before the day's slots (the current day's drop is already in `life.energy`).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `mise exec -- npx vitest run src/sim/life/events.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/sim/life/calendar.ts src/sim/life/events.test.ts
git commit -m "feat(sim): let an event cost energy at day start"
```

---

### Task 4: Event risk to the day's pills

**Files:**
- Modify: `src/sim/life/calendar.ts` (`slipChanceFor`, `recordDose`, `advanceDay`, `medForecast`, `DoseRisk`), `src/sim/life/types.ts` (already has `because`)
- Test: `src/sim/life/events.test.ts`

**Interfaces:**
- Consumes: `eventDef(id).slip` (Task 1).
- Produces: `slipCause(life: LifeState, day: number): "lateNight" | "event" | null` exported from `calendar.ts`; `slipChanceFor` now returns the larger of the late-night and event chances; `DoseRisk.kind` becomes `"lateNight" | "sleepover" | "event"`.

- [ ] **Step 1: Write the failing tests**

```ts
it("risks day 2's pills in a stomach bug unless the morning is a rest", () => {
  let life = createLife({ seed: 1, event: "stomachBug" });
  expect(slipChanceFor(life, 1)).toBeNull();            // resting is the default
  life = placeCard(life, 1, 0, "band").state;
  expect(slipChanceFor(life, 1)).toBe(0.5);
  expect(slipCause(life, 1)).toBe("event");
});
it("risks day 2's pills on a busy night unless the evening is a rest", () => {
  let life = createLife({ seed: 1, event: "busyNight" });
  life = placeCard(life, 1, 1, "sleepover").state;
  expect(slipChanceFor(life, 1)).toBe(0.3);
});
it("takes the larger of a late night and an event, with one roll", () => {
  let life = createLife({ seed: 1, event: "busyNight" });
  life = placeCard(life, 1, 1, "game").state;
  expect(slipChanceFor(life, 1)).toBe(PARAMS.life.meds.slip.lateNight);
  expect(slipCause(life, 1)).toBe("lateNight");
});
it("says an event slip was the event's", () => {
  const seed = Array.from({ length: 300 }, (_, i) => i + 1)
    .find((s) => slipRoll(s, 1, 1) < 0.3)!;
  let life = createLife({ seed, event: "busyNight" });
  life = placeCard(life, 1, 1, "sleepover").state;
  const events: LifeEvent[] = [];
  while (!weekOver(life)) { const r = advanceDay(life); life = r.state; events.push(...r.events); }
  expect(events).toContainEqual({ type: "MedsSkipped", day: 1, cause: "slipped", because: "event" });
});
it("lists the event risk in the dose forecast", () => {
  let life = createLife({ seed: 1, event: "busyNight" });
  life = placeCard(life, 1, 1, "sleepover").state;
  const day = medForecast(life).find((f) => f.day === 1)!;
  expect(day.risks).toContainEqual({ kind: "event", chance: 0.3 });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `mise exec -- npx vitest run src/sim/life/events.test.ts`
Expected: FAIL, `slipCause` is not exported.

- [ ] **Step 3: Implement**

- A private `eventSlip(life, day)`: the event's `slip.chance` when `slip.day === day` and `life.plan[day][slip.restSlot]` is non-null; else `null`.
- `slipCause`: `"lateNight"` when the late-night chance is the larger or equal, `"event"` when the event's is larger, `null` when neither.
- `slipChanceFor`: the larger of the two, `null` when neither.
- `recordDose(life, dose, because?)`: put `because` on the `MedsSkipped` event when given. `advanceDay` passes `slipCause(s, day)` for a slip.
- `medForecast`: push `{ kind: slipCause, chance: slipChanceFor }` using the cause (kind `"lateNight"` or `"event"`).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `mise exec -- npx vitest run src/sim/life/events.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/sim/life/calendar.ts src/sim/life/events.test.ts
git commit -m "feat(sim): let an event put the day's pills at risk"
```

---

### Task 5: Score version, bots, solvability and balance

**Files:**
- Create: `src/sim/enumerate.ts` (moved from `src/sim/score.enumeration.test.ts`, not copied)
- Modify: `src/sim/score.enumeration.test.ts`, `src/sim/params.ts` (`score.version` 4 to 5), `src/sim/life/bots.ts` (only if a bot throws), the balance tests named below
- Test: `src/sim/events.solvability.test.ts`

**Interfaces:**
- Produces: `enumeratePlans(base: LifeState, hand: readonly HandCardId[]): Plan[]` in `src/sim/enumerate.ts`, with `Plan` = `{ life: LifeState; choices: number; points: number; cards: readonly string[] }` (the shape `score.enumeration.test.ts` already builds).

- [ ] **Step 1: Move the enumeration**

Move the `enumerate` function and the `Plan` interface out of `score.enumeration.test.ts` into `src/sim/enumerate.ts` as `enumeratePlans(base, hand)`; the test imports it and calls `enumeratePlans(createLife({ seed: 1 }), HAND)`.

Run: `mise exec -- npx vitest run src/sim/score.enumeration.test.ts`
Expected: PASS, unchanged results (the move is behavior-neutral; this test has no event in it, so create its life with `event: null`).

- [ ] **Step 2: Write the failing solvability test in `src/sim/events.solvability.test.ts`**

```ts
for (const event of EVENT_IDS) for (const week of [1, 2] as const) {
  it(`lets some plan reach the goal in week ${week} with ${event}`, () => {
    const plans = enumeratePlans(createLife({ seed: 1, week, event }), handFor(week));
    expect(Math.max(...plans.map((p) => p.points))).toBeGreaterThanOrEqual(PARAMS.life.goalTarget);
  });
}
```

Run: `mise exec -- npx vitest run src/sim/events.solvability.test.ts`
Expected: PASS if no event makes the goal unreachable; if it FAILS for a pair, change that event's numbers or blocked slot in `PARAMS.life.events`, then rerun.

- [ ] **Step 3: Bump the score version**

Set `PARAMS.score.version` to 5 in `src/sim/params.ts`. Update any test that names version 4 (run the suite to find them).

- [ ] **Step 4: Keep every bot working under every event**

Add a test (in `events.solvability.test.ts`) that runs each bot in `LIFE_BOTS` for seeds 1 to 50, both weeks, forcing each event, and asserts no throw and a finished week. The runner in `bots.ts` that builds the life (`createLife({ seed, week })`, around line 294) needs an optional `event` parameter to force it. If a bot throws on a blocked slot, make `placeFitting` and the fixed-shape placement skip a slot where `placementProblems` is non-empty.

- [ ] **Step 5: Retune against the target band**

Run: `mise exec -- npx vitest run src/sim/life/balance.test.ts src/sim/campaign.balance.test.ts src/sim/score.balance.test.ts src/sim/battleDepth.balance.test.ts --silent=false`

Target (shipped; the original 60 to 90 percent band for the smarter bot was withdrawn): the goal counts life points only, so an adaptive bot stays near 95 percent by solvability, and its goal rate cannot measure the deck. Instead, over 300 seeds, both weeks: (1) every event stays solvable; (2) a fixed-shape plan (the forgetful bot, plus a memorised best plan replayed in both weeks) misses the goal in at least 25 percent of seeds while the adaptive smarter bot meets it in at least 85 percent; (3) the risky bot meets it in at least 50 percent. If a criterion fails, change the magnitudes in `PARAMS.life.events` (the energy drop, the slip chances), never the deck or the thresholds. When all hold, update the assertions in those four files to the measured values with the same tolerance they already use.
Expected: all four files PASS.

- [ ] **Step 6: Run the full check**

Run: `mise run check`
Expected: typecheck, lint, format:check, test and build all pass.

- [ ] **Step 7: Commit**

```bash
git add src/sim/enumerate.ts src/sim/score.enumeration.test.ts src/sim/events.solvability.test.ts src/sim/params.ts src/sim/life/bots.ts src/sim
git commit -m "feat(sim): balance the week around the event deck"
```

---

### Task 6: Show the event in the life screen

**Files:**
- Modify: `src/app/lifeModel.ts` (`lifeBeats`, the dose-risk notes near the `week.doseRisks` map, `friendlyProblem`), `src/ui/lifePanel.ts` (`LifePanelModel.event`, `LifeSlotModel.blocked`, rendering), `src/app/lifeScreen.ts` (fill both), `src/app/run.ts` and `src/app/main.ts` (a `?event=` debug parameter), `CHANGELOG.md`
- Test: `src/app/lifeModel.test.ts`, `src/app/run.test.ts`

**Interfaces:**
- Consumes: `eventDef`, `blockedBy`, `LifeState.event`, `LifeEvent` `WeekEvent` and `SlotBlocked`, `MedsSkipped.because`, `DoseRisk` kind `"event"` (Tasks 1 to 4).
- Produces: `LifePanelModel.event: { title: string; text: string } | null`; `LifeSlotModel.blocked: string | null` (the event's title when the slot is blocked).

- [ ] **Step 1: Write the failing tests**

In `lifeModel.test.ts`:

```ts
it("says what the week's event is", () => {
  expect(lifeBeats([{ type: "WeekEvent", event: "examReview" }]))
    .toEqual(["Exam review. Day 3 morning is taken up by exam review. Plan around it."]);
});
it("says a blocked slot is taken, not rested", () => {
  expect(lifeBeats([{ type: "SlotBlocked", day: 2, slot: 0, event: "examReview" }]))
    .toEqual(["Exam review took that slot."]);
});
it("says why the pills slipped, without blame", () => {
  expect(lifeBeats([{ type: "MedsSkipped", day: 1, cause: "slipped", because: "event" }]))
    .toEqual(["It was a hectic day, and the pills slipped."]);
  expect(lifeBeats([{ type: "MedsSkipped", day: 2, cause: "slipped", because: "lateNight" }]))
    .toEqual(["Game night ran late; the evening pills slipped."]);
});
```

In `run.test.ts`: `createRun({ seed: 1, event: "stomachBug" })` starts week 1 with that event, `event: null` with none, and a later week still draws by seed.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `mise exec -- npx vitest run src/app/lifeModel.test.ts src/app/run.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the model side**

- `lifeBeats`: the three cases above. A `MedsSkipped` slip with no `because` keeps today's game-night line.
- The dose-risk note: for `kind: "event"` write `Day ${r.day + 1}: ${title}, ${pct}% the pills slip. Resting that ${slot === 0 ? "morning" : "evening"} keeps them on routine.`
- `friendlyProblem`: pass a `that slot is taken by ...` problem through unchanged.
- `createRun` takes `event?: EventId | null` and forwards it to the first week's `createLife` only (`src/app/run.ts`); `main.ts` reads `?event=` next to `week` (an id, or `none` for `null`; any other value is ignored and the drawn event stands).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `mise exec -- npx vitest run src/app/lifeModel.test.ts src/app/run.test.ts`
Expected: PASS.

- [ ] **Step 5: Implement the panel**

- `LifePanelModel.event` is set from `life.event` (title and text from `eventDef`), and rendered with the same card style as `aftermath` in `lifePanel.ts`, above the calendar.
- `LifeSlotModel.blocked` is set from `blockedBy`; a blocked cell shows the event title in place of a card or a rest, and is never a valid target (`target.ok` false, with the problem text as the reason).
- Both fields are filled in `lifeScreen.ts` `model()`.

- [ ] **Step 6: Verify by eye**

Start the dev server (`pitchfork start web`) and open each of `?mode=life&event=examReview`, `stomachBug`, `familyDinner`, `busyNight`, and `?mode=life&event=none`. Check:
1. The banner shows the event's title and text; `event=none` shows no banner.
2. `examReview` and `familyDinner`: the blocked cell shows the title and rejects a card, with the reason.
3. `stomachBug` and `busyNight`: placing a card in the risky slot shows the dose-risk note; resting there removes it.
4. Play a week with `stomachBug` and a card on day 2's morning: the day log reads the new beats, and energy drops by 1 at day 2.
5. `?event=nonsense` loads the drawn event and does not crash.
6. At the narrowest window Chrome allows, the banner does not push the calendar off screen or scroll sideways.

- [ ] **Step 7: Changelog**

Under `## [Unreleased]` in `CHANGELOG.md` add an `### Added` item: each week now has a life event (exam review, family dinner, stomach bug, busy night) that blocks a slot, costs energy or puts the day's pills at risk.

- [ ] **Step 8: Run the full check**

Run: `mise run check`
Expected: typecheck, lint, format:check, test and build all pass.

- [ ] **Step 9: Commit**

```bash
git add src/app src/ui CHANGELOG.md
git commit -m "feat(ui): show the week's life event"
```

---

## Not in this plan

- **The rain event** (outdoor cards lose points): it changes card faces, previews and `cardChoices`. Add it once the first four events have been played.
- **The side-effect morning** (push through, skip today, or call the care team): it is the one deliberate skip and needs a no-blame decision against `fodder.md` first (spec 6.4).
- **Profile-tagged events** (spec 6.4): a profile changes parameters, not which events exist, until a variant earns content of its own.
- **Releasing.** Bumping the version and pushing a tag ships to production (`CLAUDE.md`, Releasing). Do that only on Tracy's say-so.
- **The slot-role draw** (spec step 4), which depends on these events and a larger pool, and the next arc (step 5). Each gets its own plan.
