# Skin skirmish, plan 1: the standalone game

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the skin skirmish as a standalone, playable game: pure sim, predefined 5x5 boards, bot tiers, a balance test, and a screen reached by a debug lever. Nothing in the campaign changes.

**Architecture:** A new pure module `src/sim/skin/` (boards, rules, bots) in plain JSON state with the existing seeded rng. A pure view model in `src/app/skinModel.ts` and a thin screen `src/app/skinScreen.ts` mounted by `?mode=skin`. The campaign, outcome, score and session log are untouched (that is plan 2).

**Tech Stack:** TypeScript, vitest, Vite, plain DOM. Run everything through `mise` (`mise run check`).

**Spec:** `docs/specs/skin-skirmish-design.md` (approved). Parent: `docs/specs/replayability-design.md` step 2b.

## Global Constraints

- Player-facing text says "disease", never "character". No clinical claims in new copy.
- Organism names only through `src/sim/organisms.ts`. `src/app/organismNames.test.ts` must keep passing.
- Never depict a procedure. A pimple is an outcome, not something done to anyone.
- No screen is monochrome. The skin screen must have a scene behind it (see Task 6).
- Ownership must not rely on color alone: a mark or shape shows who owns a tile.
- A 5x5 grid must be comfortably tappable at phone width.
- Do not edit `docs/specs/clinician-brief-nih.md`.
- Conventional commits. Feature branch `feat/skin-game` from `main`; no worktrees. No release, tag or push.
- `scoreVersion` stays as it is: nothing here touches a score.
- Always fix simple minors found along the way; log anything bigger in `docs/backlog.md`. Never skip a test for lack of a test file: create the file, or extract a pure function and test that.
- Tests live under `src/**` (the vitest include list in `vite.config.ts`).

## Game rules (the decisions the tasks implement)

- Board: 5x5, tile index `i = row * 5 + col`. Blocked tiles carry inflammation: nobody plays on one and no dot spreads into one. A blocked tile is not a neighbor.
- Sides: `"player"` (neutrophils, moves first) and `"germ"` (*C. acnes*). Board starts with no dots.
- Capacity of a tile = number of unblocked orthogonal neighbors.
- A move: place one dot on an unblocked tile that is empty or owned by the mover. The tile becomes the mover's.
- Spreading runs in **waves**. A wave takes a snapshot of the board and collects every tile with `dots > capacity`, in row-major order. Each such tile loses `capacity` dots and gives one dot to each unblocked neighbor. Every tile that receives a dot becomes the mover's, with all its dots. All spreaders in a chain are the mover's (only tiles the mover's dots reached can overflow), so wave order cannot change ownership.
- After the placement and after every wave: if the mover owns every unblocked tile, the mover wins and spreading stops. Otherwise waves repeat until no tile is over capacity.
- Dots are conserved by spreading and each move adds one, so total dots always equals moves played, and the game must end. No turn cap.
- A capacity-1 tile (three blocked neighbors) is legal. Capacity 0 cannot occur because the open tiles are connected.

## Review Focus

- A move that wins in the middle of a chain stops spreading (no endless loop). Task 2.
- A tile with capacity 1 spreads its single extra dot to its one neighbor. Task 2.
- A side with no legal move while nobody has won never happens, and every bot returns a legal move on every position of a full game. Tasks 2 and 3.
- The same seed replays the same game, bot choices included. Tasks 3 and 4.
- Clicking a blocked tile, an enemy tile, or any tile while a move is animating does nothing. Task 5.
- 5x5 is tappable on a phone, and the tile marks are readable without color. Task 6, by eye.

---

### Task 1: Boards as data

**Files:**
- Create: `src/sim/skin/boards.ts`
- Test: `src/sim/skin/boards.test.ts`

**Interfaces:**
- Produces:
  - `SKIN_SIZE = 5`
  - `interface SkinBoard { readonly id: string; readonly name: string; readonly rows: readonly string[] }` (five strings of five characters, `*` blocked, `.` open; `name` is internal and never shown)
  - `SKIN_BOARDS: readonly SkinBoard[]`
  - `blockedOf(board: SkinBoard): number[]` (tile indexes, ascending)
  - `isConnected(board: SkinBoard): boolean` (the open tiles form one orthogonally connected region; false if there are no open tiles)
  - `boardById(id: string): SkinBoard` (throws `unknown skin board x`)
  - `pickBoard(seed: number, avoid?: readonly string[]): SkinBoard` (seeded via `rngFromSeed`/`rngInt`; draws from boards not in `avoid`; if that leaves none, from all)

- [ ] **Step 1: Write failing tests** in `boards.test.ts`
  - Parsing: `blockedOf` on the plus grid (`".....", "..*..", ".***.", "..*..", "....."`) is `[7, 11, 12, 13, 17]`.
  - `isConnected` is true for each of Tracy's four legal grids (spec 3.6 shows them: plus; four corners and center; column pairs; irregular scatter) and false for both illegal grids (a wall that cuts off a left column; a ring around the center). Copy the six grids from the spec into the test as inline arrays.
  - Every board in `SKIN_BOARDS`: has five rows of five characters from `.` and `*`, is connected, has a unique `id`, and no two boards have the same blocked set (identical as written). No test for rotations or mirrors, and none for the empty grid.
  - `boardById` throws for an unknown id; `pickBoard(7)` equals `pickBoard(7)`; for `x = pickBoard(1).id`, `pickBoard(seed, [x])` never returns `x` over seeds 1..50; with every board id in `avoid` it still returns a board.
- [ ] **Step 2: Run, confirm they fail** (`mise exec -- npx vitest run src/sim/skin/boards.test.ts`; fails because the module is missing)
- [ ] **Step 3: Implement** `boards.ts`. The first four boards are Tracy's legal grids (ids `plus`, `corners`, `columns`, `scatter`). Add `edge-notches` (Infection `level-s5-b02202442`, "Edge Challenge") and `inner-corners` (`level-s5-b11133133`, "Corner Tactics") from `~/projects/infection/src/game/LevelDefinitions.ts`, converting its `{row, col}` lists to rows. Skip the empty grid, "The Cross" (same as `plus`) and "Sparkle" (same as `columns`). That makes six boards, short of the spec's "about 8" and its target of 12 to 16: Task 7 logs the gap in the backlog for Tracy to fill. Names are plain and internal.
- [ ] **Step 4: Run the tests, then `mise run check`** (expect all green)
- [ ] **Step 5: Commit** `feat(sim): add the skin skirmish boards`

### Task 2: Rules, waves and win

**Files:**
- Create: `src/sim/skin/rules.ts`, `src/sim/skin/testSupport.ts`
- Test: `src/sim/skin/rules.test.ts`

**Interfaces:**
- Consumes: `SkinBoard`, `blockedOf`, `SKIN_SIZE` from Task 1.
- Produces (`rules.ts`):
  - `type SkinSide = "player" | "germ"`
  - `interface SkinTile { readonly owner: SkinSide | null; readonly dots: number }`
  - `interface SkinState { readonly boardId: string; readonly blocked: readonly number[]; readonly tiles: readonly SkinTile[]; readonly toMove: SkinSide; readonly moves: number; readonly winner: SkinSide | null }` (25 tiles; a blocked tile is `{owner: null, dots: 0}`)
  - `interface SkinWave { readonly exploded: readonly number[]; readonly received: readonly number[]; readonly tiles: readonly SkinTile[] }` (`received` is each tile that got a dot, once, ascending; `tiles` is the board after the wave)
  - `interface SkinStep { readonly state: SkinState; readonly placed: number; readonly waves: readonly SkinWave[] }`
  - `newGame(board: SkinBoard): SkinState` (player to move)
  - `neighborsOf(state: SkinState, tile: number): number[]` (unblocked, ascending)
  - `capacityOf(state: SkinState, tile: number): number`
  - `legalMoves(state: SkinState, side?: SkinSide): number[]` (default `state.toMove`; empty once there is a winner)
  - `playMove(state: SkinState, tile: number): SkinStep` (throws `Error` with one of: `the game is over`, `that tile is blocked`, `that tile is not yours`, `no such tile`; always adds 1 to `moves`; flips `toMove` unless the move wins)
- Produces (`testSupport.ts`, test-only helper, never imported by production code): `stateFrom(rows: readonly string[], toMove?: SkinSide): SkinState` building a state from a drawing where `.` is empty, `*` blocked, a digit `1`-`9` is that many player dots and a letter `a`-`i` is 1-9 germ dots (so tests can set up positions in one glance).

- [ ] **Step 1: Write failing tests** in `rules.test.ts`
  - Capacity: on an empty board corner 2, edge 3, middle 4; with a blocked neighbor it drops by one; a tile with three blocked neighbors has capacity 1.
  - Legal moves: all open tiles on a fresh game; never a blocked tile or an enemy tile; `playMove` throws the four messages above (blocked tile, enemy tile, after a win, out of range).
  - Spreading: a corner with 2 dots takes a third and sends one to each of its two neighbors, keeping 1; the wave record lists `exploded`, `received` and the board after.
  - Conversion: a spread into a germ tile turns the whole tile, dots included, to the player.
  - Capacity 1: a capacity-1 tile at 1 dot taking a second sends one dot to its single neighbor and keeps 1.
  - Chain: a position where one move sets off at least two waves, with the expected final tiles.
  - Win by placement alone: placing the last needed dot gives `winner` set, zero waves and `toMove` unchanged.
  - Win mid-chain: build a position with `stateFrom` where the mover wins after the first wave while a tile is still over capacity; assert the exact `waves.length`, `winner`, and that the final state still has a tile over capacity (the chain stopped on the win, it did not run out).
  - A wave in which one tile both explodes and receives a dot from another exploder, with the exact tiles after.
  - Conservation: over a seeded random game, the sum of all tile dots equals `moves` after every move.
  - Games end: using `chooseRandom` below (a local seeded picker over `legalMoves`, not the bot module), play 200 seeded games on each board in `SKIN_BOARDS`; every one ends with a winner within `sumOfCapacities + 1` moves (a stable board holds at most the sum of capacities, and each move adds one dot), `legalMoves` is never empty while `winner` is null, and every wave's `exploded` tiles belong to the mover.
- [ ] **Step 2: Run, confirm each fails for the right reason** (`mise exec -- npx vitest run src/sim/skin/rules.test.ts`)
- [ ] **Step 3: Implement** `rules.ts` as the "Game rules" section says and `testSupport.ts`. Pure functions; never mutate the input state. If a game ever needs more than 1000 waves, throw (a rules bug), so a failing test cannot hang.
- [ ] **Step 4: Run the tests, then `mise run check`**
- [ ] **Step 5: Commit** `feat(sim): add the skin skirmish rules`

### Task 3: Bot tiers

**Files:**
- Create: `src/sim/skin/bots.ts`
- Test: `src/sim/skin/bots.test.ts`

**Interfaces:**
- Consumes: `SkinState`, `SkinSide`, `legalMoves`, `capacityOf`, `neighborsOf`, `playMove`, `newGame` (Task 2); `SkinBoard` (Task 1); `RngState`, `rngFromSeed`, `rngInt` from `src/sim/rng.ts`.
- Produces:
  - `SKIN_TIERS = ["random", "claim", "press", "ullage"] as const` and `type SkinTier`
  - `chooseMove(state: SkinState, tier: SkinTier, rng: RngState): { tile: number; rng: RngState }` (plays for `state.toMove`; always a legal move; deterministic from `state` and `rng`)
  - `playGame(board: SkinBoard, player: SkinTier, germ: SkinTier, seed: number): { winner: SkinSide; moves: number }` (player first; one rng from `seed`; throws if a game passes 500 moves)

Tier priorities (decided here; `~/projects/infection/src/game/ComputerPlayer.ts` is the reference for the ideas, not the authority; Infection used `Math.random`, this uses the seeded rng). "Mine" and "foe" are relative to `state.toMove`; a tile is **full** when `dots === capacity`; **ullage** = capacity - dots (an empty tile's ullage is its capacity). Ties resolve by the first match in row-major order unless a rule says "random among", which uses the rng.
- `random`: random among `legalMoves`.
- `claim`: (1) a full tile of mine; (2) an empty tile with capacity <= 3, random among the capacity-2 ones if any, else among all of them; (3) random legal.
- `press`: (1) a full tile of mine with a full foe neighbor; (2) a full tile of mine with any foe neighbor; then `claim`'s (1) to (3).
- `ullage`: `press`'s (1) to (3) (full next to a full foe, full next to a foe, any full), then (4) an advantage tile: a tile of mine with at least one foe neighbor, whose ullage is not larger than any foe neighbor's (foe neighbors only; empty neighbors do not count, as in Infection, where an empty cell is never `null`-owned; my call, keeps corner claims from being crowded out); then `claim`'s (2) and (3).

- [ ] **Step 1: Write failing tests** (hand-built positions via `stateFrom` from `testSupport.ts`)
  - Every tier returns a legal move on every position of 50 seeded games per board (play both sides by tier, check each choice is in `legalMoves`).
  - Determinism: same state and rng give the same tile and the same returned rng; `playGame` with the same seed twice gives identical results.
  - `claim`: with a full tile of mine and an empty corner available, it picks the full tile; with none full, it picks an empty corner over an empty edge.
  - `press`: with two full tiles of mine, one beside a full foe tile and one not, it picks the first; with only a full tile beside a foe tile (foe not full), it picks that over another full tile that has no foe neighbor.
  - `ullage`: in a position with no full tile of mine and an advantage tile, it picks the advantage tile (build the position so `claim` would pick differently, and assert they differ).
  - `random` is not constant: over 20 rngs on an empty board it picks at least 5 distinct tiles.
- [ ] **Step 2: Run, confirm they fail** (`mise exec -- npx vitest run src/sim/skin/bots.test.ts`)
- [ ] **Step 3: Implement** `bots.ts` with the priorities above. Share the "full", "foe neighbor" and "ullage" helpers across tiers.
- [ ] **Step 4: Run the tests, then `mise run check`**
- [ ] **Step 5: Commit** `feat(sim): add the skin skirmish bot tiers`

### Task 4: Balance survey

**Files:**
- Create: `src/sim/skin/skin.balance.test.ts`

**Interfaces:**
- Consumes: `playGame`, `SKIN_TIERS`, `SKIN_BOARDS` (Tasks 1 and 3).

This follows the shape of `src/sim/difficulty.balance.test.ts`: it prints a table (run with `mise exec -- npx vitest run src/sim/skin/skin.balance.test.ts --silent=false`) and asserts only the acceptance criteria from spec section 4.

- [ ] **Step 1: Write the survey.** For every board, for each germ tier in `["claim", "press", "ullage"]`, play 100 seeded games with (a) a `random` player and (b) an `ullage` player, player first. Print, per board and tier: the player's win rate for each player type, and the median, 90th percentile and maximum move count over all games. Print the per-board win rates next to the pooled ones so one lopsided board shows. Also print, per board, the first mover's win rate when `ullage` plays both sides (informational, flags boards too lopsided for curation; not asserted; it is nearly deterministic, so read it as a flag, not a rate). Print the table the way `difficulty.balance.test.ts` does.
- [ ] **Step 2: Assert the criteria**, pooled over all boards: (1) a random-move player wins less than 50% against each of `claim`, `press` and `ullage`; (2) the `ullage` player wins more than 50% against `claim`; (3) every game ended with a winner within 500 moves.
- [ ] **Step 3: Run it.** If a criterion fails, stop: do not change a bot tier or a threshold, do not skip the test, and do not start Task 5. Report the table and the failing criterion to the controller (BLOCKED), who rules on whether to retune a tier or relax the criterion. If all pass, paste the table into the task's report.
- [ ] **Step 4: Run `mise run check`** (the balance test is slow-ish; it must finish well inside the 30 s test timeout, so trim games per cell if needed and say so)
- [ ] **Step 5: Commit** `test(sim): survey the skin skirmish balance`

### Task 5: The acne bacterium's name, the view model and the lever's parser

**Files:**
- Modify: `src/sim/organisms.ts`
- Create: `src/app/skinModel.ts`
- Test: `src/app/skinModel.test.ts`, `src/app/organismNames.test.ts` (the `BANNED` pattern)

**Interfaces:**
- Consumes: `SkinState`, `SkinStep`, `SkinSide`, `legalMoves`, `capacityOf` (Task 2); `SkinTier`, `SKIN_TIERS` (Task 3); `SKIN_BOARDS`, `boardById` (Task 1).
- Produces:
  - In `organisms.ts`: `ACNES` text and `acnesName(): string` ("Cutibacterium acnes"), `acnesShort(): string` ("C. acnes"), `acnesDescription(): string` ("a round bacterium that lives on skin"). It is a separate entry, not a new pathogen kind, so the lung battle's kind lists and tests are untouched.
  - `type TileView = { kind: "blocked" | "empty" | "player" | "germ"; dots: number; capacity: number }`; `tileView(state: SkinState, tile: number): TileView`
  - `tileMark(v: TileView): string` (the non-color mark: `"■"` blocked, `""` empty, otherwise the dot count as digits, plus `"+"` for a player tile and `"×"` for a germ tile, for example `"2+"`; implementer may pick other glyphs but they must differ for the two sides and from blocked)
  - `tileLabel(v: TileView, tile: number): string` (aria label: "Row 2, column 3, your tile, 2 of 3" and so on; "blocked by inflammation"; "empty")
  - `canPlay(state: SkinState, tile: number, busy: boolean): boolean` (false while `busy`, while the game is over, when it is not the player's turn, or when `tile` is not in `legalMoves`)
  - `statusLine(state: SkinState): string` ("Your move", "C. acnes is moving", or the end line below)
  - End lines (draft copy, Tracy's to reword): player wins "The skin is clear."; germ wins "A pimple is on its way."
  - `parseSkin(params: URLSearchParams): { boardId: string | null; tier: SkinTier; seed: number | null }` (`board` must be a known id else null, which means "pick by seed"; `tier` must be in `SKIN_TIERS` else `"claim"`; `seed` a finite number else null)

- [ ] **Step 1: Write failing tests** for each function above: `tileView` for a blocked, empty, player and germ tile; `tileMark` differs across the four kinds and for a 1-dot and a 2-dot player tile; `tileLabel` mentions the capacity for an owned tile; `canPlay` is false when busy, over, on a blocked tile, on a germ tile, on the germ's turn, and true on an empty open tile on the player's turn; `statusLine` for each of the four situations; `parseSkin` with a known board, an unknown board, a bad tier, and no params; the three `acnes*` strings, and add `acnes|cutibacter` to `BANNED` in `src/app/organismNames.test.ts` so the existing literal scan guards the new name (today's pattern would miss it: `Cutibacterium` has no word boundary before `bacterium`). `statusLine` and every other player-facing string builds the name from `acnesShort()` / `acnesName()`.
- [ ] **Step 2: Run, confirm they fail** (`mise exec -- npx vitest run src/app/skinModel.test.ts src/app/organismNames.test.ts`)
- [ ] **Step 3: Implement** the model and the `organisms.ts` entry.
- [ ] **Step 4: Run the tests, then `mise run check`**
- [ ] **Step 5: Commit** `feat(app): add the skin skirmish view model and C. acnes name`

### Task 6: The screen and `?mode=skin`

**Files:**
- Create: `src/app/skinScreen.ts`
- Modify: `src/app/screen.ts` (add `"skin"` to `Mode` and `parseMode`, and one request type `{ mode: "skin"; boardId: string | null; tier: SkinTier; seed: number | null }`, the same shape `parseSkin` returns), `src/app/main.ts` (the start path builds the request from `parseSkin(params)`; `mount` calls `setMode("skin")`, `setUrl` and `mountSkin(env, req)`; add `"board"` and `"tier"` to the param list the menu path deletes), `src/ui/` styles only if the existing menu/board styles cannot be reused
- Test: `src/app/screen.test.ts` (extend `parseMode`: `?mode=skin` gives `"skin"`)

**Interfaces:**
- Consumes: everything from Tasks 1 to 5; `ScreenEnv`, `Screen` (`src/app/screen.ts`).
- Produces: `mountSkin(env: ScreenEnv, req: Extract<ScreenRequest, { mode: "skin" }>): Screen`. "Play again" calls `env.go({ ...req, seed: <fresh> })`.

Draw code is not unit-tested (no DOM test environment); everything with logic is already in the pure model. The screen must stay thin.

- [ ] **Step 1: Write the failing `parseMode` test, run it** (`mise exec -- npx vitest run src/app/screen.test.ts`), confirm it fails.
- [ ] **Step 2: Implement the wiring** in `screen.ts` and `main.ts`. `?mode=skin` mounts the skin screen as a standalone debug entry, like `?mode=battle`. Plan 1 does not touch the title, the arc picker or the campaign.
- [ ] **Step 3: Implement `mountSkin`.**
  - Backdrop (the no-monochrome rule). `createInsetView` takes a `BattleState` and draws lung pathogens, so it is not usable as is. Try in this order and record which you used: (a) host the grid in a `createMenu` card (`src/ui/menu.ts`) with `scene: { wordmark: false }`; (b) an inset of a pathogen-free slab built the way `mountInterlude` builds its slab. Mirror how `mountInterlude` sets the `#app` layout class and resets it on `dispose`. The end card also sets `scene` or `overBoard`.
  - Placement. The grid is the board area and the tiles are the controls (CLAUDE.md: a phase's controls live in its area); `panels.status` may show the status line as a mirror, never as the only copy.
  - A 5x5 CSS grid of buttons. Each tile shows `tileMark`, has `tileLabel` as its aria-label, and has a side marker that is not only color (for example a different shape or border). Minimum tile size 44px; the grid fits a 360px-wide viewport with no horizontal scroll.
  - The player clicks a tile; `canPlay` guards it. The chain animates one wave at a time from `SkinStep.waves` (about 250 ms a wave, a short pop on each received tile), input locked meanwhile; then the germ replies with `chooseMove` after a short pause, animates the same way, and the loop repeats until `winner`.
  - Board: `boardId` from the lever, else `pickBoard(seed ?? PARAMS.defaultSeed)`. The germ's rng comes from the seed, so a seed replays.
  - Status line from `statusLine`; at the end, the end line and two buttons: "Play again" (a fresh seed) and "Title". The title button goes through `env.go({ mode: "title" })`.
  - Text: the opponent is named only through `acnesName()` / `acnesShort()`. Say "neutrophils" for the player's cells. Say nothing clinical.
- [ ] **Step 4: Run `mise run check`** (typecheck, lint, format, tests, build).
- [ ] **Step 5: Look at it.** Start the dev server (`pitchfork start web`), open `http://localhost:5199/?mode=skin&board=plus&tier=claim&seed=1` in the browser, and check by eye: it is not monochrome; a click places a dot and a chain animates; the germ replies; a blocked tile and a germ tile do nothing on click; the end line and both buttons work; at a 360px viewport width the grid fits and the tiles are tappable; the marks tell the sides apart in a grayscale screenshot. Then `?mode=skin&board=corners&tier=ullage`. Report what you saw. If you cannot run a browser, say so and do not claim it works. Stop the dev server when done.
- [ ] **Step 6: Commit** `feat(app): add the skin skirmish screen behind ?mode=skin`

### Task 7: Docs

**Files:**
- Modify: `docs/specs/replayability-design.md` (section 10, step 2b: plan 1 built, plan 2 pending, link to `docs/specs/skin-skirmish-design.md`), `docs/backlog.md` (any minors from this branch, and the board count: six, against the target of 12 to 16, as a curation item for Tracy)
- Modify: `CHANGELOG.md` only if a user-visible change shipped (it did not; the lever is debug-only), so leave it alone and say so.

- [ ] **Step 1:** Update the spec step, and log every deferred minor from the reviews in the backlog with one line each (what, where, why it was left).
- [ ] **Step 2:** Run Prettier on the files you edited, then `mise run check`.
- [ ] **Step 3: Commit** `docs: record the skin skirmish game`

---

## Order and size

Seven tasks, in order. Tasks 1 to 3 are pure sim and depend on each other's interfaces; 4 is a measurement and may stop the plan with a finding; 5 and 6 are the app; 7 is docs. Subagent-driven is the better fit: the interfaces chain, the rules are subtle (a wrong spread rule invalidates every later task), and Task 6 needs a by-eye check the controller should see.
