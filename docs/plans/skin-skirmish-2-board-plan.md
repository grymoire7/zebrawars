# Skin skirmish plan 2: the skin game on the real board

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Play the skin skirmish on the real game board (tissue, lighting, camera) with one cell per dot, and delete the DOM grid.

**Architecture:** `boardView` already reads only `state.board`, so its state type narrows and the skin game feeds it a `Board` whose blocked tiles carry inflammation (the existing flame look). The lung views' look constants (neutrophil colour and flat shape, bacterium bead and outline) move into one shared render module. A new skin piece view draws one cell per dot plus a count badge. The skin screen mounts on the board with canvas picking, as `battleScreen` does. Rules, bots and the model stay as plan 1 built them. Each game keeps its own rules module and controller; only the stage is shared.

**Tech Stack:** TypeScript, three.js, Vite, vitest, plain DOM. Run everything through `mise` (`mise run check`).

**Spec:** `docs/specs/skin-skirmish-design.md` (sections 3.1 and 9). Plan 1: `docs/plans/skin-skirmish-1-game-plan.md` (built, on this branch).

## Global Constraints

- Branch `feat/skin-game`, no worktrees. Conventional commits. No release, tag or push.
- Player-facing text says "disease", never "character". Organism names only through `src/sim/organisms.ts`.
- No screen is monochrome: the skin screen sits on the board (the canvas and backdrop), with its intro card as `createMenu` with `overBoard`.
- A phase's controls live in that phase's area: the status line and the end buttons go in the bar under the board (`env.panels.bar`).
- Marks must not rely on colour alone: the badge text from `tileMark` (`N+` player, `N×` germ, `■` blocked is not drawn as a badge) plus the different cell shapes carry the side.
- A tile's dots: the sim tracks the true count and never limits it. The view draws one cell per dot up to `DOT_CAP = 8` (a tile can be handed one dot by each of 4 neighbours mid-chain on top of 4 it already holds, so 8 is the most we expect), and the badge always shows the true count, so a larger count only costs cells, never correctness. A settled tile never exceeds its capacity (at most 4).
- Respect `calm()` (`src/render/motion.ts`): no pops or drifting under reduced motion.
- The lung battle must look and play exactly as before. Existing tests stay green and untouched except where a task says otherwise.
- Do not edit `docs/specs/clinician-brief-nih.md`.
- Never skip a test because no test file exists: create the file, or extract a pure function and test that.

## Review Focus

- **Eight or more dots on one tile mid-chain.** Up to eight cells are drawn, none overlap exactly, none leave the tile, and the badge reads the true count even above eight (test `dotSlots` for every n from 0 to 12, and a model test that reports the largest count seen in any frame of seeded games).
- **Keyboard only.** A player can play a whole game with Tab, Shift+Tab, Enter and Space, and the highlight is visible on the board.
- **Tap on a blocked tile, on the gap between tiles, or on a germ's tile.** Nothing happens and nothing is highlighted (the existing `canPlay` guard; hover shows nothing for illegal tiles).
- **Tap while a chain is spreading or the germ is thinking.** Ignored (`busy`).
- **Leaving mid-chain** (Title, or the browser back button). Timers cleared, every mesh and material disposed, no draw after dispose. Play again remounts cleanly.
- **Reduced motion.** No pop, no bob, frames still advance so the game is playable.
- **Lung views unchanged** after the shared-constants move (full test suite, plus a by-eye check of a lung battle).
- **5x5 inside the lung board's camera framing.** It must be centred and readable on a 360x740 portrait phone and a 1280x720 desktop.

---

### Task 1: The board takes any `{ board }`, and a skin board from a skin state

**Files:**
- Modify: `src/render/boardView.ts` (the `BattleState` parameter types)
- Modify: `src/app/skinModel.ts`, `src/app/skinModel.test.ts`

**Interfaces:**
- Consumes: `createBoard(width, height): Board` from `src/sim/board.ts`; `SKIN_SIZE`; `PARAMS.maxInflammation`; `SkinState`.
- Produces: `BoardSource = Pick<BattleState, "board">` exported from `boardView.ts`; `createBoardView(scene, source: BoardSource)` and `BoardView.update(source: BoardSource)`. In `skinModel.ts`: `boardOf(state: SkinState): Board`, a 5x5 board whose blocked tiles have `inflammation = PARAMS.maxInflammation` and every other tile 0.

- [ ] **Step 1: Write the failing test** in `skinModel.test.ts`: `boardOf` on the `plus` board (use `newGame(boardById("plus"))`) has width 5 and height 5, `inflammation === PARAMS.maxInflammation` on exactly the tiles in `state.blocked`, and 0 everywhere else.
- [ ] **Step 2: Run it.** `mise exec -- npx vitest run src/app/skinModel.test.ts`. Expected: FAIL, `boardOf` is not exported.
- [ ] **Step 3: Implement `boardOf`** in `skinModel.ts`, and export `BoardSource` from `boardView.ts`, changing the `state: BattleState` parameters of `createBoardView` and `BoardView.update` (and the internal `lastState` and `colorTile` types) to `BoardSource`. The lung callers still pass a `BattleState`, which satisfies it.
- [ ] **Step 4: Run** `mise run typecheck` and the test file. Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `refactor(render): let the board view take any state with a board`.

### Task 2: Shared look constants for neutrophil cells and bacterium beads

**Files:**
- Create: `src/render/pieces.ts`, `src/render/pieces.test.ts`
- Modify: `src/render/swarmView.ts`, `src/render/pathogenView.ts` (use the shared module; the look does not change)

**Interfaces:**
- Produces from `pieces.ts`:
  - `NEUTROPHIL_COLOR: number` (`hex("swarm")`), `NEUTROPHIL_FLATTEN: readonly [number, number, number]` (`[1.3, 0.6, 1.3]`, the x, y, z scale the swarm view applies to each cell).
  - `BEAD_OUTLINE: number` (`0.022`, today's `OUTLINE`).
  - `addBead(body: THREE.Group, fill: THREE.Material, outline: THREE.Material, sphere: THREE.BufferGeometry, x: number, y: number, z: number, r: number): void`, the code of `pathogenView`'s `addSphere` with its materials and geometry passed in.
  - `DOT_CAP = 8` and `dotSlots(n: number): readonly { x: number; z: number }[]`: for `n` from 0 to any size, `min(n, DOT_CAP)` positions in tile-local units, every one within radius 0.34 of the tile centre, pairwise at least 0.12 apart, deterministic, and the same first `k` positions whatever `n >= k` (so a cell never jumps when another arrives). Lay them out as a centre point then rings (1 centre, then 6 on a ring of radius 0.22, then 1 on an outer ring is acceptable), or any layout that meets those bounds.

- [ ] **Step 1: Write the failing tests** in `pieces.test.ts`: for every n from 0 to 12, `dotSlots(n).length === Math.min(n, DOT_CAP)`, all within 0.34 of the origin, all pairwise at least 0.12 apart; and for every k and n with `n >= k`, `dotSlots(n).slice(0, k)` equals `dotSlots(k)`.
- [ ] **Step 2: Run it.** Expected: FAIL, module missing.
- [ ] **Step 3: Implement `pieces.ts`**, then switch `swarmView.ts` to `NEUTROPHIL_COLOR` and `NEUTROPHIL_FLATTEN`, and `pathogenView.ts` to `addBead` and `BEAD_OUTLINE`. Values must be identical to today's, so nothing changes on screen.
- [ ] **Step 4: Run** `mise run test` (whole suite, including `playback.test.ts`). Expected: PASS.
- [ ] **Step 5: Commit** `refactor(render): share the neutrophil and bead look between the lung views and the skin game`.

### Task 3: The skin piece view

**Files:**
- Create: `src/render/skinPieceView.ts`
- Modify: `src/app/skinModel.ts`, `src/app/skinModel.test.ts` (one pure helper)

**Interfaces:**
- Consumes: `dotSlots`, `DOT_CAP`, `NEUTROPHIL_*`, `addBead` from `pieces.ts`; `labelMaterial`, `sizeLabel` from `labels.ts`; `calm()`; `tileMark`/`tileView` from `skinModel.ts`; `KIND_COLOR.strep` from `pathogenView.ts` for the *C. acnes* bead (the spec says it is drawn like one sphere of a strep).
- Produces: `createSkinPieceView(scene: THREE.Scene, tilePosition: (c: Coord) => THREE.Vector3): SkinPieceView` with `show(tiles: readonly SkinTile[], pop?: readonly number[]): void` (rebuilds the cells on every tile, `pop` tiles do a short scale pulse), `tick(dt: number): void` (pulse and idle bob, both skipped under `calm()`), and `dispose(): void` (removes the group, disposes every geometry, material and label texture it made). In `skinModel.ts`: `maxDots(frames: readonly SkinFrame[]): number`, the largest `dots` on any tile in any frame.

- [ ] **Step 1: Write the failing test** for `maxDots` in `skinModel.test.ts`: `maxDots(stepFrames(before, step))` equals the largest `dots` over every tile of every frame, on a hand-built `stateFrom` position where a placed dot makes a corner burst (use `testSupport.ts`'s `stateFrom`). A second test plays 20 seeded bot-vs-bot games on every board and prints the largest `maxDots` it saw; it asserts only that every frame's tile counts add up (total dots on the board equals the moves made), never that the largest is at most `DOT_CAP`.
- [ ] **Step 2: Run it.** Expected: FAIL, `maxDots` missing. If the printed largest count is above 8, note it in the ledger; nothing else changes, because the badge carries the true count.
- [ ] **Step 3: Implement `maxDots`**, then `skinPieceView.ts`: a player dot is one flattened ellipsoid (`NEUTROPHIL_COLOR`, scale `NEUTROPHIL_FLATTEN` times 0.11); a germ dot is one bead (`addBead`, radius 0.11, the strep material). Each tile's cells sit at `dotSlots(count)` offsets from `tilePosition`. Each occupied tile gets a count badge sprite from `labelMaterial(tileMark(view))`, positioned like `pathogenView`'s badge. Blocked tiles draw nothing (the board's flame is the mark).
- [ ] **Step 4: Run** the test file and `mise run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(render): draw skin skirmish dots as single cells`.

### Task 4: Mount the skin screen on the board

**Files:**
- Rewrite: `src/app/skinScreen.ts`
- Modify: `src/app/zoreoModel.ts` (`screenKindFor` "skin" returns "battle", so Zoreo looks at the board), `src/app/zoreoModel.test.ts` or the existing test for `screenKindFor` (update its expectation)
- Test: `src/app/skinModel.test.ts` (one pure helper below)

**Interfaces:**
- Consumes: `boardOf` (Task 1), `createBoardView`, `createSkinPieceView` (Task 3), `ScreenEnv` (`canvas`, `camera`, `root`, `panels.bar`, `ui`), `tileId`/`coordOf` from `src/sim/board.ts`, plan 1's `playMove`, `chooseMove`, `stepFrames`, `canPlay`, `statusLine`, `newGame`.
- Produces: `mountSkin(env, req)` with the same signature. In `skinModel.ts`: `tileAt(coord: Coord | null): number | null`, the tile index for a picked coordinate (null for null or out of the 5x5); and `cycleTile(state: SkinState, from: number | null, dir: 1 | -1): number | null`, the next tile the player can play in row-major order from `from` (wrapping, skipping blocked, germ-owned and unplayable tiles; with `from` null it starts at the first or last playable tile), or null when there is none.

- [ ] **Step 1: Write the failing tests** in `skinModel.test.ts`: `tileAt({x:0,y:0}) === 0`, `tileAt({x:4,y:4}) === 24`, `tileAt({x:2,y:1}) === 7`, `tileAt(null) === null`, `tileAt({x:5,y:0}) === null`; and for `cycleTile` on the `plus` board (blocked tiles 7, 11, 12, 13, 17) with a fresh game: from null forward gives 0, from 0 forward gives 1, from 24 forward wraps to 0, from 0 backward wraps to 24, from 6 forward skips the blocked 7 and gives 8; with a germ on tile 8 and the player on tile 6, forward from 6 skips 7 and 8 and gives 9; and with the winner set (use `stateFrom` and a finished game) it returns null.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement `tileAt`, then rewrite `skinScreen.ts`** on the board, as `battleScreen.ts` does: create the board view from `boardOf(state)`, the piece view, set `canvas.style.touchAction = "none"`, pick with `view.pick` on `pointermove` (hover only when `canPlay`) and `pointerdown` (play when `canPlay`, then `animate` exactly as plan 1: frames at `WAVE_MS`, germ reply after `REPLY_MS`, `later()` timers). The intro is a `createMenu` card with `overBoard: { look: "Look at the board", show: "Show the rules" }`, the existing intro text and a "Start" button; the status line and, at the end, "Play again" and "Title" buttons go in `env.panels.bar`. `dispose` aborts the pointer listeners, clears timers, disposes both views, clears `panels.bar` and `env.ui`. Keyboard, as the lung battle does it: `Tab` and `Shift+Tab` call `cycleTile` and highlight the result with `view.setHover` (preventing the default, as `battleScreen` does), `Enter` or `Space` plays the highlighted tile when `canPlay` allows it (not when a focused button would take the key), and `Escape` clears the highlight. Delete the DOM grid, `TILE_BASE`, `TILE_LOOK`, and any `legend` paragraph the card no longer needs (keep the legend wording in the bar).
- [ ] **Step 4: Run** `mise run typecheck`, `mise run lint` and the touched tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): play the skin skirmish on the real board`.

### Task 5: Clean up what the DOM grid needed, check it by eye, record it

**Files:**
- Modify: `src/ui/menu.ts` and `index.html` only if `MenuModel.body`, `MenuModel.tight`, the first-own-button focus, or `.zs-menu.zs-tight` are now unused by every caller (search first; delete the ones nothing uses and their tests)
- Modify: `docs/backlog.md`

- [ ] **Step 1: Search** for remaining uses of `body:`, `tight:` and `focusFirstButton` on menus. Remove each that is now dead, with its test, and keep any another screen still uses.
- [ ] **Step 2: Run** `mise run check`. Expected: PASS (typecheck, lint, format, tests, build).
- [ ] **Step 3: By-eye check** with Claude in Chrome: `http://localhost:5199/?mode=skin&board=plus&tier=claim&seed=1` at 360x740 and 1280x720. Check: the board is centred and readable; blocked tiles show the flame; a played move puts a neutrophil cell on the tile and `1+` on its badge; a germ reply puts one bead and `1×`; a chain animates wave by wave; a tile with many dots shows every cell and the true count; reduced motion has no pops; a lung battle (`?mode=battle`) looks unchanged. If the 5x5 looks too small inside the lung framing, ledger that as a ruling and stop: the fix is a camera extent change in `main.ts`, which needs Tracy's eye.
- [ ] **Step 4: Update `docs/backlog.md`**: the skin screen is now on the board; keep the real-device check (phone layout and tap comfort) listed as still needed.
- [ ] **Step 5: Commit** `docs: record the skin skirmish on the real board`.
