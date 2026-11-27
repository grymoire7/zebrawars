# Skin skirmish design

Status: draft for Tracy's approval. Parent: `docs/specs/replayability-design.md` step 2b and open
question 9.5 ("what happens to skirmishes?").

## 1. Intent

Most fights a smart player meets are skirmishes (435 of 600 in the bot survey), and mindless play
clears 88% of them in about 3 turns. They are the weakest part of the loop. This adds a second kind
of skirmish: a small territory game on the skin, played against a few cells of *Cutibacterium acnes*
(the acne bacterium). It is a different game from the lung fight, with variety from random blocked
tiles, real strategy, and a visible chain reaction.

The stakes are deliberately low: pimple or no pimple. The point is fun first, with the learning
subordinate. A patient who has just had a good week gets to pick which skirmish to play.

Clinical framing (working assumption, not for the clinician brief): people with CGD often have acne
and rosacea that wax and wane, and a flare can accompany a new infection somewhere else. Copy stays
light: no procedures, no blame, no claim that the player caused the flare.

## 2. Goals, non-goals, anti-goals

Goals
- A skirmish that takes thought: a random-move player usually loses, a thoughtful one usually wins.
- Variety from layout (blocked tiles), plus a real choice of skirmish type after a good week.
- Chain reactions that are fun to watch.
- The week still matters: it sets how strong the opponent is.

Non-goals
- Replacing the lung skirmish. It stays as the other choice.
- A new full battle, new cards, or a new arc.
- A turn cap (see 3.5).

Anti-goals (a failure even if it works)
- Players doing worse in the week on purpose to get a more interesting fight. This is why the number
  of blocked tiles is random and never tied to the week.
- A win that comes from a free advantage rather than play. No starting dots for either side.
- Homework: the fight must feel like a short game, not a chore.

## 3. The game

### 3.1 Board and pieces
- 5x5 grid (Tracy's playtest experience from Infection!: 5x5 gives far more useful variety of
  blocked-tile patterns than 4x4).
- Blocked tiles carry inflammation. Nobody may play on one and no dot may spread into one. A blocked
  tile is not a neighbor for capacity.
- The player plays neutrophils. The opponent plays *C. acnes*, drawn like the existing round bacteria.
- The board starts empty of dots. The player moves first.

### 3.2 A turn
- Place one dot on a tile that is empty or already yours (never an opponent's tile or a blocked one).
- Capacity of a tile = its number of unblocked orthogonal neighbors (corner 2, edge 3, middle 4,
  fewer with blocked neighbors; blocked neighbors can reduce it to 1 or 0, see 3.4).
- If a tile holds more dots than its capacity it spreads: it sends one dot to each neighbor and keeps
  the rest (at least one).
- A dot that arrives on a tile with the other side's dots converts the whole tile to the sender's
  side.
- Spreading repeats until nothing is over capacity, or one side owns every unblocked tile.

### 3.3 Winning
Own every unblocked tile. The player wins, or the opponent does; there is no tie.

### 3.4 Edge cases the rules must settle (builder to confirm with tests)
- A tile with capacity 1 (three neighbors blocked) is legal and appears in Tracy's example layouts
  (3.6): it spreads its single extra dot to its one neighbor. Capacity 0 cannot occur, because the
  layout rule in 3.6 keeps every unblocked tile connected to the rest.
- No legal move: a side with no tiles and no empty tile has lost, because the other side owns every
  tile.
- Termination: dots are conserved by spreading and every turn adds one, so the total is bounded by
  the sum of capacities and the game must end. Tracy's playtests agree: it never ties or cycles. A
  test should assert this over many seeded games (no turn cap in the build).

### 3.5 Length
No turn cap. Blocked tiles shorten the game by reducing neighbors and raising spread. If player
testing finds fights too long, add a cap then. Plan 1's balance check records the move-count
distribution so there is data.

### 3.6 Layouts
- Blocked tiles can be any shape: connected or scattered, touching a corner or not. Tracy's example
  layouts have 6 to 8 blocked tiles, so the count is not capped at 4. Starting range 3 to 8 (my call;
  tune in plan 1), drawn from the campaign seed so a run is reproducible for bug reports.
- The one rule: the unblocked tiles must form a single connected region (orthogonal steps). A layout
  that walls off a pocket of unblocked tiles makes two boards with possibly different winners, so it
  is rejected and redrawn. That rule alone also rules out a tile with no unblocked neighbor, so there
  is no separate check for it.
- Fixtures for the layout tests, from Tracy (`*` blocked, `.` open). Legal:

```text
. . . . .   * . . . *   . . * . .   . * * . .
. . * . .   . . . . .   . . * . .   . . . . *
. * * * .   . . * . .   * . . . *   * . . . *
. . * . .   . . . . .   . . * . .   * . . . .
. . . . .   * . . . *   . . * . .   . . * * .
```

  Illegal (each walls off a pocket of open tiles):

```text
. * . . *   . . . . .
. * * * *   . * * * .
. * . . *   . * . * .
* * . . *   . * * * .
. * * * *   . . . . .
```

- Never derived from the week. The week must not be able to buy a more interesting board.

## 4. The opponent

A deterministic bot with tiers, ported in spirit from Infection!: random, then explode-when-full and
claim corners/edges, then prioritize full tiles beside the opponent, then an "ullage" evaluator
(remaining capacity) for positional advantage. Seeded tie-breaks so a seed replays.

- The player moves first and is never given a head start beyond that; strength compensates.
- Strength comes from the week (plan 2). Tracy has no objection to a better week giving an easier
  opponent: a pimple is low stakes and it matches how the rest of the game rewards a good week.
- The random tier is excluded from play. It is the 88%-clear problem again.
- Acceptance check (plan 1 builds the harness, plan 2 sets the numbers): a random-move player loses
  most games at every playable tier, and a thoughtful bot wins most games at the easiest playable
  tier.

## 5. Choosing the skirmish (plan 2)

A skirmish only happens when nothing landed in the week, so it is only ever after a good week.
After such a week the player chooses lung or skin. The last pick is preselected (my call). The
choice is the reward; neither type is random.

Risk to watch: if skin is simply more fun, nobody picks lungs. Acceptable, but each type has to
stand on its own and have its own balance numbers.

## 6. Result and aftermath (plan 2)

The skin fight reports the same cleared or loose grade the lung skirmish does, so the campaign,
outcome card, session log and score rules keep working. Win = cleared; loss = loose.

Open: what a lost skin fight costs. The lung skirmish's aftermath is about loose germs. A pimple is
lower stakes. My proposal: a lighter aftermath (flavor and a small effect, or none), never a punishing
one. Needs Tracy's call before plan 2 is written, and it may require a `scoreVersion` bump if it
changes a score.

## 7. Approaches considered

- **A. New battle kind with its own pure module, one plan.** Clean and testable, but about a dozen
  tasks with no result until the end.
- **B. Fold into the existing battle engine.** Rejected by Tracy. The rules (one dot per turn, chain
  spread, ownership flips) do not match lung orders and would bend the engine.
- **C. A, delivered in two plans. Chosen by Tracy.** Plan 1 builds the skin game by itself, playable
  through a debug lever. Plan 2 wires it into the campaign. Reasons: smaller reviews, a playable build
  to judge feel and length, and a game to tune plan 2's week-to-strength mapping against.

## 8. Plan 1: the skin game, standalone

Pure sim, no campaign wiring.
- `src/sim/skin/`: grid and capacity, turn and spreading, win check, layout drawing from a seed,
  opponent tiers. Plain JSON state like the rest of the sim.
- Tests: spreading and conversion rules, capacity with blocked neighbors, the edge cases in 3.4,
  layout validity over many seeds, termination over many seeded games, bot determinism.
- A balance test in the style of the existing `*.balance.test.ts` files: win rate by tier for a
  random player and a thoughtful bot, and the move-count distribution.
- A screen, reached by a debug lever (for example `?skirmish=skin`), with the chain-reaction
  animation. Draw logic stays in pure model functions that are tested; the screen is thin.
- Organism text: *C. acnes* added through `src/sim/organisms.ts` only. Today that table is keyed by
  pathogen kind, so the builder decides whether the acne bacterium is a new kind that the lung battle
  never draws, or a separate entry. Either way the organism-name test must keep passing.

## 9. Plan 2: wire it into the campaign (outline only)

Written after plan 1 is played. Covers the lung-or-skin choice screen, week-to-strength mapping
(reusing whatever the lung skirmish uses to judge the week), the result and aftermath, the session
log entry, validation, and the battle kind on the campaign. Not designed in detail now.

## 10. Constraints

- Player-facing text says "disease", never "character".
- Organism names only through `src/sim/organisms.ts`.
- No screen is monochrome. The skin screen must set a scene or sit over a board.
- Never depict a procedure. A pimple is an outcome, not something being done to anyone.
- Ownership must not rely on color alone (shape, mark or count shown too).
- A 5x5 grid has to be comfortably tappable on a phone.
- Do not add items to `docs/specs/clinician-brief-nih.md`. Clinical unknowns stay working
  assumptions here.
- Conventional commits, feature branches, no worktrees. No release or tag without Tracy's say-so.

## 11. Calls I made (for Tracy to check)

- 3 to 8 blocked tiles of any shape, as long as the open tiles stay one connected region.
- Choice offered every skirmish week, last pick preselected.
- The random bot tier is never played.
- Plan 1 stays behind a debug lever and does not touch the campaign.
- Cutibacterium acnes entry shape in `organisms.ts` is left to the builder.

## 12. Open questions

1. What does a lost skin fight cost (6)? Needs Tracy's call before plan 2.
2. Which week signals set the opponent tier, and where are the tier cutoffs? Tuned in plan 2.
3. Does the skin result feed the score, and does that need a `scoreVersion` bump?
4. Are fights too long at 5x5 with 3 to 8 blocked tiles? Plan 1's distribution answers it; a cap is
   the remedy if not.
