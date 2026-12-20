# Skin skirmish design

Status: approved by Tracy. Parent: `docs/specs/replayability-design.md` step 2b and open
question 9.5 ("what happens to skirmishes?").

## 1. Intent

Most fights a smart player meets are skirmishes (435 of 600 in the bot survey), and mindless play
clears 88% of them in about 3 turns. They are the weakest part of the loop. This adds a second kind
of skirmish: a small territory game on the skin, played against a few cells of *Cutibacterium acnes*
(the acne bacterium). It is a different game from the lung fight, with variety from blocked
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
- The player plays neutrophils. The opponent plays *C. acnes*. It is played on the real game board
  (the lung battle's tiles, tissue and lighting), not on a separate grid. A dot is one cell: a single
  neutrophil (one cell of the swarm) for the player, and one sphere of the round bacterium (one bead
  of a strep) for *C. acnes*. A tile shows one cell per dot plus a count badge, and a shape cue on
  each side so colour is not the only signal. Mid-chain a tile can hold more dots than its
  capacity (it can be handed one by each neighbor in the same wave), so the piece view draws every
  dot up to a cap and the badge always shows the true count. A settled tile never holds more than
  its capacity, so at most 4.
- Blocked tiles are drawn as inflamed tissue, with the board's existing flame and heat look.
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

### 3.6 Boards
- Boards are predefined data, not generated (Tracy's call). Each is a short list of blocked
  coordinates in a data file, so there is no generator and no generator tests. More boards can be
  taken from `~/projects/infection/src/game/LevelDefinitions.ts` (it has only 5 at 5x5, one of them
  empty) and from Tracy's own play-tested layouts.
- Blocked tiles can be any shape: connected or scattered, touching a corner or not. Tracy's examples
  have 6 to 8 blocked tiles.
- Each board has an internal id and name for reference (for example `cross`). Names are never shown
  to the player.
- The seed picks the board, so a run replays. Within one campaign, no board repeats until the list is
  used up, and the same board never comes up twice in a row (my call).
- Never chosen from the week. The week must not be able to buy a more interesting board.
- The empty 5x5 grid is not in the set (a curation call, agreed with Tracy): it is the longest game
  and the least interesting. No test enforces it; adding it later is just a data change.
- Rotation and mirroring: not used to make boards. Most boards are symmetric under them, so they
  would add few new ones. Two boards that match only after a turn or a flip are allowed; keeping the
  set varied is curation, not a test. Plan 1 adds a test that no two boards in the file are
  identical as written (same blocked tiles), and nothing more. Target 12 to 16 boards before
  shipping; the set starts with about 8.
- The one authoring rule, enforced by a test over the whole file: the unblocked tiles form a single
  connected region (orthogonal steps). A board that walls off a pocket of open tiles makes two boards
  with possibly different winners. That rule also rules out a tile with no unblocked neighbor.
- Tracy's grids (`*` blocked, `.` open). The legal four are the first boards; the illegal two are
  test cases the connectivity check must reject. Legal:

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
- Strength comes from the week (plan 3). Tracy has no objection to a better week giving an easier
  opponent: a pimple is low stakes and it matches how the rest of the game rewards a good week.
- The random tier is excluded from play. It is the 88%-clear problem again.
- Acceptance check (plan 1 builds the harness, plan 3 sets the numbers): a random-move player loses
  most games at every playable tier, and a thoughtful bot wins most games at the easiest playable
  tier.

How much the ullage bot understates a thoughtful player (#85): the balance survey also runs a
lookahead player (`src/sim/skin/lookahead.ts`), report only. It tries each move against every germ
reply and keeps the move whose worst reply leaves the best board, scored by tiles held, small and
full tiles, and tiles a full foe can take. Measured in December 2026, it wins 99%, 98% and 97% pooled
against claim, press and ullage (50 games per board and germ), where the ullage bot wins 74%, 62%
and 56%. Rerun with `npx vitest run src/sim/skin/skin.balance.test.ts --silent=false`. So a player who looks
one reply ahead does much better than the bot's numbers suggest. The skin numbers are a floor for a
careless player, not what a careful one sees.

Decided in December 2026 (#104): the skin skirmish stays as it is, easy for a player who looks
ahead. In the campaign (`src/sim/skirmishLookahead.balance.test.ts`, report only) the lookahead
player clears 97-98% of skirmishes on full-meds weeks in both games, so skin is no easier than lung
for a thoughtful player; only a player who doesn't look ahead finds it harder (the ullage bot clears
63-75%, the lung thoughtful player 83-92%). Why it stays:

- A skirmish only follows a good week, and a pimple is low stakes. A good week earning a fight a
  careful player wins matches how the rest of the game rewards a good week (Strength comes from the week, above).
- Both games reward the same thing equally: a careful player clears either at the same rate, so
  neither is a free win against the other, and the choice in section 5 stays a matter of taste.
- Looking ahead is the strategy the skin skirmish asks for. A player who finds it has learned the
  game, and a germ that out-thinks them would raise the stakes of a reward fight.

Revisit if playtesters who look ahead find the skin skirmish dull, or if the lung skirmish gets
harder for a careful player. A stronger germ tier (`lookaheadMove` plays either side) is the first
option then, and any germ change re-measures both skirmish games and the campaign targets pinned in
#81.

## 5. Choosing the skirmish (plan 3)

A skirmish only happens when nothing landed in the week, so it is only ever after a good week.
After such a week the player chooses lung or skin. The last pick is preselected (my call). The
choice is the reward; neither type is random.

Risk to watch: if skin is simply more fun, nobody picks lungs. Acceptable, but each type has to
stand on its own and have its own balance numbers.

## 6. Result and aftermath (plan 3)

The skin fight reports the same cleared or loose grade the lung skirmish does, so the campaign,
outcome card, session log and score rules keep working. Win = cleared; loss = loose.

Open: what a lost skin fight costs. The lung skirmish's aftermath is about loose germs. A pimple is
lower stakes. My proposal: a lighter aftermath (flavor and a small effect, or none), never a punishing
one. Needs Tracy's call before plan 3 is written, and it may require a `scoreVersion` bump if it
changes a score.

## 7. Approaches considered

- **A. New battle kind with its own pure module, one plan.** Clean and testable, but about a dozen
  tasks with no result until the end.
- **B. Fold into the existing battle engine.** Rejected by Tracy. The rules (one dot per turn, chain
  spread, ownership flips) do not match lung orders and would bend the engine.
- **C. A, delivered in stages. Chosen by Tracy.** Plan 1 builds the skin game by itself, playable
  through a debug lever. Plan 2 moves it onto the real game board. Plan 3 wires it into the
  campaign. Reasons: smaller reviews, a playable build to judge feel and length, and a game to tune
  plan 3's week-to-strength mapping against.

## 8. Plan 1: the skin game, standalone

Pure sim, no campaign wiring.
- `src/sim/skin/`: grid and capacity, turn and spreading, win check, board data and a seed pick,
  opponent tiers. Plain JSON state like the rest of the sim.
- Tests: spreading and conversion rules, capacity with blocked neighbors, the edge cases in 3.4,
  every board in the file is valid and no two are identical, termination over many seeded games, bot determinism.
- A balance test in the style of the existing `*.balance.test.ts` files: win rate by tier for a
  random player and a thoughtful bot, and the move-count distribution.
- A screen, reached by a debug lever (for example `?skirmish=skin`), with the chain-reaction
  animation. Draw logic stays in pure model functions that are tested; the screen is thin.
- Organism text: *C. acnes* added through `src/sim/organisms.ts` only. Today that table is keyed by
  pathogen kind, so the builder decides whether the acne bacterium is a new kind that the lung battle
  never draws, or a separate entry. Either way the organism-name test must keep passing.

## 9. Plan 2: the skin game on the real board

Plan 1's screen is a DOM grid on a card. It is replaced, not kept (Tracy's call; no accessible DOM
fallback). Boards must be reusable by other games (for example SCID, with some of the same germs),
so this plan moves the board's seam rather than building a framework.
- `boardView` reads only `state.board`; its state parameter narrows to `Pick<BattleState, "board">`.
  Nothing else in it is lung-specific. The camera framing (`createScene` extent) is the lung board's,
  shared by every screen; a 5x5 board sits inside it, and a by-eye check decides whether it needs its
  own framing.
- Two small piece builders, one neutrophil cell and one bacterium sphere, are pulled out of
  `swarmView` and `pathogenView` so both views and the skin game share them. The lung views look the
  same afterwards.
- A skin piece view draws a tile's dots (one cell per dot, up to a cap, plus a count badge and a side
  mark) and animates a chain with the same per-wave beat as plan 1.
- The skin screen mounts on the board: canvas picking (as `battleScreen` does), the status line and
  the end buttons in the panel areas, the title card and rules text kept. Game rules, bots and the
  pure model are unchanged. The DOM grid and its `skinScreen` markup are deleted.
- Each game keeps its own rules module in `src/sim/` and its own thin controller. Only the stage is
  shared. Anything more general waits for the second consumer.
- Still behind `?mode=skin`; no campaign wiring.

## 9b. Plan 3: wire it into the campaign

Goal: on a skirmish week the player chooses lungs or skin, plays it, and the result flows through the
campaign exactly as a lung skirmish's does.

### Approaches

- **A (chosen by Tracy): the campaign never holds a skin game.** It stays in life mode while the skin
  screen plays. When the game ends, one new step writes a normal skirmish outcome. Quitting mid-game
  and continuing returns to the week-end card, so there is no half-state. A half-played game restarts.
- **B: store the skin game in the campaign.** Resumes exactly, but touches validation, the log, every
  mode check and the types. Too much risk for a game of a minute or two.

### Design

1. **Sim: `resolveSkin(c, grade: "cleared" | "loose", moves: number): CampaignStep`** in
   `src/sim/campaign.ts`. Needs life mode, a finished week and a skirmish due. It moves to outcome
   mode with `battle: null`, `loadout: null`, `battleKind: "skirmish"` and a `CycleResult` of
   `{ kind: "battle", battleKind: "skirmish", game: "skin", reasons: [], outcome }`. The outcome is
   synthetic: grade `cleared` or `contained`, no backup reasons, no free germs, no reservoirs, full
   tissue, `turnsPlayed: moves`, and `energy` from `PARAMS.campaign.skirmish.energy`. Everything after
   that is unchanged: `lostSkirmish` gives the aftermath, `weekScore` gives 40 or 20, the carry keeps
   the week's own reservoirs. `game?: "skin"` is optional on the battle result and on the
   `BattleStarted` and `BattleEnded` events, so the session log can tell the two games apart.
2. **Validation** (`src/sim/validate.ts`): a skin result is allowed to have no battle. It must be a
   skirmish with no reasons, grade `cleared` or `contained`, no reservoirs, full tissue and the
   skirmish energy. The "result and battle disagree" rule becomes: a battle result has a battle unless
   its game is `skin`.
3. **Week-end card** (`weekEndText`, `lifeScreen`): a skirmish week shows two buttons, Lungs and
   Skin (draft labels). The last pick is preselected: primary style and focused. First time, lungs.
   The pick is remembered on the `Run` (app state, not the campaign). `?mode=life` (standalone) keeps
   its single lung button.
4. **Choosing the game**: Lungs calls `run.endWeek()` as today. Skin goes to the skin screen with the
   run and does not touch the campaign.
5. **Tier and board for the week** (pure, in `skinModel.ts`): `skinTierFor(life)` is `claim` when
   the goal was met, else `press`. The board is `pickBoard(seed, [last])` from a seed derived from the
   run seed and the week, with `last` the previous skin board in this run (kept on the `Run`). The
   game's own seed is derived the same way, so a week replays.
6. **Skin screen in a campaign**: no Play again. At game end it calls `run.resolveSkin(grade, moves)`
   and shows the existing outcome overlay in its skirmish form, with the same "Start week N" or
   "Finish" button and carry lines as the lung screen. The lung screen's inline builder for those
   lines moves to a shared function both screens use. Standalone `?mode=skin` keeps Play again.
7. **Log, summary, interlude**: the `outcome` log entry carries `game`; summary and interlude text
   read `battleKind: "skirmish"` as now, so a skin skirmish counts as one.

### Not in plan 3

No new aftermath, no scoring change and no `scoreVersion` bump. No mid-game resume. No skin choice on
a week with a full battle. Board curation (weak boards, 12 to 16 boards, final copy) and the
real-device check go to the backlog.

### Review focus (inputs the tests must pin)

- A skin result with no battle must pass validation, and a lung result with no battle must not.
- A lost skin skirmish gives next week's aftermath, like a lung one.
- Leaving mid-game and continuing lands on the week-end card with the campaign unchanged.
- The same seed and week give the same board, tier and game; consecutive skin weeks never repeat a board.
- A full run mixing lung and skin skirmishes finishes and scores correctly.

## 10. Constraints

- Player-facing text says "disease", never "character".
- Organism names only through `src/sim/organisms.ts`.
- No screen is monochrome. The skin screen sits over the board.
- Never depict a procedure. A pimple is an outcome, not something being done to anyone.
- Ownership must not rely on color alone (shape, mark or count shown too).
- A 5x5 grid has to be comfortably tappable on a phone.
- Do not add items to `docs/specs/clinician-brief-nih.md`. Clinical unknowns stay working
  assumptions here.
- Conventional commits, feature branches, no worktrees. No release or tag without Tracy's say-so.

## 11. Calls I made (for Tracy to check)

- Predefined boards of any shape, as long as the open tiles stay one connected region; no empty
  grid; no repeats in a row.
- Choice offered every skirmish week, last pick preselected.
- The random bot tier is never played.
- Plan 1 stays behind a debug lever and does not touch the campaign.
- Cutibacterium acnes entry shape in `organisms.ts` is left to the builder.

## 12. Open questions

Decided by Tracy (plan 3 will build on these):
- A lost skin fight costs the same as a lost lung skirmish: the existing aftermath, no new penalty.
- The opponent tier comes from whether the week's goal was met (goal met: `claim`; missed: `press`).
- No change to scoring: a skin skirmish scores as a lung skirmish (40 cleared, 20 loose), no
  `scoreVersion` bump.
- A skin skirmish records the lung skirmish's median tissue loss per grade
  (`PARAMS.campaign.skirmish.skinTissueStandIn`: cleared 0, loose 7, measured over home-week lung
  skirmishes, seeds 1 to 200), so it scores like a lung one, tissue included. No `scoreVersion`
  bump: the lung scoring is unchanged and skin totals now match it. The tissue numbers are a
  stand-in, since the skin game has no tissue; the Fight row shows the words without a tissue count.
  **Update (#81):** with the harder lung skirmish (#75) the loose stand-in is 3, the median loss of
  players who try and still lose (the thoughtful player and attacking the nearest germ both lose a
  median of 3; only zero orders lose 15). Score version 6.
- The weak boards (`scatter`, `inner-corners`) are deferred to curation; they can wait until plan 3.

0. Does a 5x5 board look right inside the lung board's camera framing, or does it need its own?
   Decided by eye in plan 2.

1. What does a lost skin fight cost (6)? Decided: the existing lung-skirmish aftermath (plan 3, built).
2. Which week signals set the opponent tier? Decided: whether the week's goal was met (plan 3, built).
3. Does the skin result feed the score? Decided: it scores as a lung skirmish; no `scoreVersion` bump.
4. Are fights too long at 5x5 on these boards? Plan 1's distribution answers it; a cap is
   the remedy if not.
