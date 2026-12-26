# Feature notes

Things to do during or after building a feature that does not exist yet. Each entry names the
feature that unblocks it and, where there is one, the test that fails first when the feature lands.
When the feature is planned, move its entries into that plan and delete them here. Anything that
can be done now belongs in a GitHub issue instead.

## The draw (spec 6.2, step 4; #130)

- Once a seed changes the hand: widen the solvability and hand-legality tests past seeds 1..3 and
  1..20 (they repeat one case today; see the comments there), and rewrite the later-week draw test,
  which is near true by construction.

## An event with a pill chance above the late night's 50%

- `slipCause`'s event branch needs a test, and the game night card face (`src/sim/life/preview.ts`)
  must use `slipChanceFor` instead of the fixed late-night percentage. The test "can keep its fixed
  late-night percentage" fails first.

## An event that drops energy on day 1

- `createLife` applies no start-of-week drop, so the drop would silently do nothing. The test "needs
  every energy drop to land on day 2 or later" fails first.

## A rain event

- Deferred by plan 2. It needs its own spec lines before it can be built.

## Breakouts switched on (#112's `breakoutChance` above 0)

- Breakouts are built in the sim, and the careful bot can answer them (`sealsBreakout`), but no
  player-facing UI exists for them. Before you turn them on, draw the breakout mark on the board as a
  telegraph from the swarm to the target tile. Add a Help line, a Key row and a coach mark for it,
  and give `BrokeOut`/`BreakoutBlocked` coach mechanics in `coachCoverage.test.ts`, which map to
  `[]` today. Without these, a breakout comes as a surprise, against the spec's rule 4.
