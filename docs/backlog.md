# Backlog

Known follow-ups that no plan owns yet. When one is picked up, move it into a plan and delete it
here. When a review defers a minor, either fix it in the same change or add it here, with where it
came from.

## Event deck (from plans 2 and 2b)

### Needs a decision or new evidence

- **Criterion 2 rests almost entirely on family dinner.** The fixed-shape-plan miss rate (at least
  25%) is carried by one event. Retune the events or the criterion at the next balance pass.
- **Thin balance margins.** Cleared floor 0.022 against 0.02, criterion 2 at exactly 25%, the
  adaptive bot's goal rate 0.96 against 0.95. Do not move a threshold without new evidence.
- **Spec 9.9 (hand band) is still open.** Do not set it from an adaptive bot's goal rate (see 6.4).

### Needs a real device or a DOM test setup

- Look at the narrow phone layout (about 360px) with an event on: banner, blocked cell, calendar.
- See the stomach bug's day-2 energy line and the energy readout on screen.
- Click the blocked family-dinner cell and confirm it does nothing and reads "taken by".
- The event banner's show and hide and the blocked cell's look are drawn but untested; there is no
  DOM test environment. Add one (happy-dom) if more of the life screen needs tests.

### Waiting on a feature

- **The draw (spec 6.2, step 4).** Once a seed changes the hand: widen the solvability and
  hand-legality tests past seeds 1..3 and 1..20 (they repeat one case today, see the comments), and
  rewrite the later-week draw test, which is near true by construction.
- **An event with a pill chance above the late night's 50%.** Then `slipCause`'s event branch needs a
  test, and the game night card face (`sim/life/preview.ts`) must use `slipChanceFor` instead of the
  fixed late-night percentage. The test "can keep its fixed late-night percentage" fails first.
- **An event that drops energy on day 1.** `createLife` applies no start-of-week drop, so it would
  silently do nothing. The test "needs every energy drop to land on day 2 or later" fails first.
- **A rain event** (deferred by plan 2). Needs its own spec lines.

### Test and code hygiene

- `bestCache` in `src/sim/life/bots.ts` is keyed by week, event and seed but not by `PARAMS`. A test
  that changes `PARAMS` mid-run could read a stale plan. Fix when a test first needs it.
- Audit the comments in `src/sim/life/calendar.ts` that still describe the late night alone where
  the week's event now applies. One was fixed in `9536448`; others may remain.
- Session logs gained an `event` entry type. A reader older than that change rejects it; nothing in
  the repo reads logs elsewhere. Keep `schema: 1` unless a reader appears.
