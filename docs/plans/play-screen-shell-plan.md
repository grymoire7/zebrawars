# Play-screen shell plan: one module for what the four play screens copy

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `skinScreen`, `lifeScreen`, `interludeScreen` and `battleScreen` share one module for the game menu, Escape and Back handling, "Next" after a week, and the screen's lifetime, so each file keeps only what is its own (board, panel, turn loop) and the lifetime drift between the copies goes away.

**Architecture:** A new `src/app/screenShell.ts` (`createScreenShell(env, run, options)`) owns four things. (1) The game menu: the caller passes a menu config or `null`; the shell never decides whether a screen has a menu. (2) Escape and Back: the shell feeds the existing pure `escapeAction` and `backAction` with state the screen supplies through getters, does the menu part itself, and hands any other result back to the screen. (3) `nextWeek()`, built on one pure function, `screenAfterWeek(campaign)`, that `main.ts` also calls. (4) The lifetime: `own(thing)` registers disposables (disposed in reverse order), `later(fn, ms)` replaces skin's hand-rolled timers, the shell owns the abort signal and, on dispose, clears every panel slot. The key and Back handling are plain functions over fake-able inputs, so they are unit-tested without a DOM. The seven battle views that have no `dispose()` get one first, so battle can register them.

**Tech Stack:** TypeScript, three.js, Vite, vitest, plain DOM. Run everything through `mise` (`mise exec -- npx vitest run <file>`, then `mise run check`).

**Spec:** the grilling decisions below (no separate spec). Terms are in `GLOSSARY.md`. The review that raised this is candidate 2 of the architecture review of 2026-12-01.

## Decisions settled with Tracy

1. The shell owns exactly four things: the game menu, Escape and Back dispatch, `nextWeek`, and the lifetime. Help, Tab handling, intro cards, and each screen's board, panel and turn loop stay in the screens.
2. All four screens move, one commit each, in this order: interlude, skin, life, battle. Battle is last. If battle needs a battle-only option on the shell, stop and put that one decision to Tracy with the specifics; do not decide to defer it up front.
3. Lifetime problems are fixed by the shell for free. Escape and Tab quirks keep their current behaviour per screen and are logged on the backlog (Task 8), not changed here.
4. The caller passes a menu config or `null`. Each screen keeps its own rule for whether it has a menu (skin: `run && help && !run.standalone`; life: `!run.standalone`; battle: a run or an arc fight; interlude: always).
5. Key and Back handling are plain functions taking fake-able inputs (a menu with `open`, `close`, `isOpen`; getters for "something else is open" and "a pick is pending"). No new dev dependency. The real `window` listener is a few lines, checked by eye.
6. The shell calls the pure `escapeAction` and `backAction` with screen-supplied getters, does the menu part (open or close), and passes any other result back to the screen, so battle's `select(null)` and skin's reactions stay in the screens.
7. Lifetime: `shell.own(...)` registers what a screen creates; the shell disposes in reverse order. It owns the abort signal and `shell.later(fn, ms)`. On dispose it clears all panel slots (coach, status, scroll, bar, dock, ui).
8. One pure function over the campaign says which screen follows a finished week. The shell's `nextWeek()` and `main.ts`'s `"nextWeek"` resume branch both call it.
9. The seven battle views with no `dispose()` (aura, pathogen, granuloma, telegraph, order, fx, playback) get one in this plan, with tests where a view builds without a renderer. Resources shared and cached across views (`labels.ts` sprite materials) are never disposed.
10. By-eye checks per migrated screen are a stopgap, not a standard. Task 8 adds a backlog item for testing the screens properly, naming the tooling it needs.

## Global Constraints

- Branch `refactor/play-screen-shell` (main is the default branch). Conventional commits, one commit per task. No tag, no version bump, no push. No worktrees.
- Behaviour of every screen is unchanged, except what Decision 3 and 7 fix: leaked battle views now freed, panel slots cleared on every dispose, skin's timers owned by the shell. Existing tests stay green; change one only where a task says so.
- `src/sim` is untouched. The shell is app code: it may import `ScreenEnv`, `Run`, `createGameMenu` and the pure models, and must not import three.js (views are registered as `{ dispose(): void }`).
- Do not edit the pure `escapeAction` and `backAction` behaviour; the shell calls them as they are.
- Player-facing text says "disease", never "character". No screen is monochrome. A phase's controls stay in that phase's area.
- There is no DOM test environment. Logic goes in pure functions with unit tests; wiring is checked by eye and the report says exactly what was and was not checked. Never skip a test for lack of a test file: create it.
- Run Prettier only on files you edit (`mise exec -- npx prettier --write <files>`), never `mise run format`. Run `mise run check` alone (not in parallel with other commands) before each commit.

## Review Focus

1. A skin or battle `Next` and `main.ts`'s Continue after a finished week land on the same screen for every campaign state (summary when done, life otherwise) (Task 1).
2. Every new `dispose()` frees geometry and its own materials and textures, never a shared cached one, and leaves nothing in the scene (Task 2).
3. The key and Back handling gives the same results as today for each screen's getters: menu open, help open, pick pending, probe open (Task 3).
4. Dispose order: abort signal first, then registered things in reverse order, then panels cleared. Nothing is disposed twice, and a late timer after dispose never fires (Task 3).
5. Each migrated screen: menu opens and closes with Escape and with Back, Next works, Continue on a held summer works, and leaving and returning leaves nothing from the old screen on the page (Tasks 4 to 7, by eye).

---

### Task 1: One function for "what follows a finished week"

**Files:**
- Create or modify: `src/app/arcModel.ts` (next to `resumeTarget`), `src/app/arcModel.test.ts`
- Modify: `src/app/main.ts` (the `"nextWeek"` branch)

- [ ] **Step 1: Write the failing test.** `screenAfterWeek(campaign)` returns `{ mode: "summary", run }` when the campaign mode is `done`, otherwise `{ mode: "life", run }`. The signature takes the run (it needs it for the request); tests build a run with `createRun` as the existing `arcModel.test.ts` does. Cover: a mid-summer week (life) and the last week (summary).
- [ ] **Step 2: Run** `mise exec -- npx vitest run src/app/arcModel.test.ts`. Expect failure (function missing).
- [ ] **Step 3: Implement** `screenAfterWeek(run: Run): ScreenRequest` that reads `run.campaign().mode`. In `main.ts`, the `"nextWeek"` branch calls `run.next()` then `mount(screenAfterWeek(run))`.
- [ ] **Step 4: Run** the test file, then `mise run check`.
- [ ] **Step 5: Commit** `refactor(app): one function says which screen follows a finished week`.

---

### Task 2: `dispose()` for the battle views

**Files:**
- Modify: `src/render/auraView.ts`, `pathogenView.ts`, `granulomaView.ts`, `telegraphView.ts`, `orderView.ts`, `fxView.ts`, `playbackView.ts`, and `swarmView.ts` if its cleanup is not already a public `dispose()`
- Test: one `*.test.ts` per view that can be built without a renderer (follow `boardView.test.ts` and `skinPieceView.test.ts`: collect owned geometries, materials and textures, listen for their `dispose` events, call `view.dispose()`, assert all freed and the scene empty)

- [ ] **Step 1: Read** each view. List every geometry, material, texture and scene child it creates. Mark anything cached or shared across views (`labels.ts` sprite materials say "never dispose"); those must not be freed.
- [ ] **Step 2: Write the failing tests** for each view you can build in vitest. If a view cannot be built without a renderer or a DOM, write the test for the pure part you can reach and say in the commit message which view has no dispose test and why.
- [ ] **Step 3: Run** each new test file. Expect failures (no `dispose`).
- [ ] **Step 4: Implement** `dispose(): void` on each view interface and factory: remove its children from the scene and free what it owns. `playbackView` composes the other views it is handed (`board`, `swarms`, `pathogens`, `granulomas`, `fx`): it frees only what it created itself; the screen registers the others.
- [ ] **Step 5: Run** `mise run check`.
- [ ] **Step 6: Commit** `fix(render): give the battle views a dispose so a left battle frees its meshes`. If the views are large, commit in two or three steps with the same `fix(render)` scope.

---

### Task 3: The shell, its pure key handling, and its tests

**Files:**
- Create: `src/app/screenShell.ts`, `src/app/screenShell.test.ts`, and, if the key and Back dispatch is better kept pure and apart, `src/app/screenShellModel.ts` with its test
- Reference: `src/app/gameMenuModel.ts` (`escapeAction`), `src/app/navGuardModel.ts` (`backAction`), `src/ui/gameMenu.ts` (`createGameMenu`), `src/app/sessionOptions.ts`, `src/app/facilitator.ts`

No screen uses the shell yet, so the tree stays green.

- [ ] **Step 1: Write the failing tests** (no DOM). Use fake menu and help objects (`{ open, close, isOpen }`), fake key events (`{ key: "Escape", defaultPrevented: false, preventDefault() {} }`), and fake disposables.
  - `handleEscape(e)`: menu open gives `closeMenu` and closes it; another thing open gives `none` and does nothing; a pick pending gives `cancelPick` and calls the screen's `onPickCancel`; otherwise it opens the menu. `defaultPrevented` events do nothing. A screen with a `null` menu never opens one. An `onOther(result)` callback receives results the shell does not act on, so battle's `select(null)` stays in battle.
  - `handleBack()`: same inputs as `backAction` (menu open, help open, blocked); closes the menu, calls `help.close`, opens the menu, or does nothing.
  - Lifetime: `own(a)`, `own(b)` dispose as `b` then `a`; the abort signal aborts before the first dispose; `later(fn, ms)` runs `fn` once after `ms`, never after dispose; disposing twice does nothing the second time; every panel slot is cleared on dispose (fake `env.panels` with `replaceChildren` spies).
  - `nextWeek()` calls `run.next()` and `env.go(screenAfterWeek(run))`.
- [ ] **Step 2: Run** the test file. Expect failures.
- [ ] **Step 3: Implement** `createScreenShell(env, run, options)`, returning `{ signal, menu, own, later, nextWeek, handleEscape, handleBack, dispose }`.
  - `options.menu` is a config (the arguments `createGameMenu` takes today, built by a small helper from `where`, `items` and `on`) or `null`. When given, the shell builds the menu with the same facilitator block every screen uses (`sessionOptions(run)`, `resetForNewPlayer`, `toTitle`), and registers it with `own`.
  - `options.otherOpen()` and `options.pick()` are the getters for the Escape and Back inputs; `options.blocked()` is optional (battle's probe).
  - `options.onPickCancel()` and `options.onOther(result)` are the screen's reactions.
  - The real listeners: `shell.listen()` adds the window keydown (Escape only) and registers its removal with `own`. Back returns from the shell so a screen can expose it as `Screen.back`.
  - `dispose()`: abort the signal, dispose registered things in reverse order, then `replaceChildren()` on all of `env.panels` and `env.ui`.
- [ ] **Step 4: Run** the new tests, `mise run typecheck`, `mise run lint`.
- [ ] **Step 5: Commit** `feat(app): add the screen shell for the play screens' menu, keys and lifetime`.

---

### Task 4: Move `interludeScreen` onto the shell

**Files:**
- Modify: `src/app/interludeScreen.ts`

Interlude first: it is the smallest, has no turn loop, and its menu is never `null`, so it shapes the shell on the easy case.

- [ ] **Step 1:** Replace the screen's own `AbortController`, `createGameMenu` block (lines ~66 to 96), Escape handler (~99 to 111), Back handler (~232 to 241), quiet-button Next (~156 to 163) and dispose list with the shell. Keep `FINISHED_NOTE` as the shell menu config's `leaveNote`, `LIFE_LINES` help, the `kept` and `recordOnce` state, and the three card models. The `"life"` class on `#app` still adds and removes in the screen (it is the screen's own).
- [ ] **Step 2: Run** `mise run check`.
- [ ] **Step 3: By eye** (`pitchfork start web`, `http://localhost:5199/?mode=campaign`): reach a quiet week and the epilogue; open the menu with the button, close it with Escape, and open and close it with the browser Back; press the quiet week's Next; leave and return. Record exactly what you saw. State what you could not check.
- [ ] **Step 4: Commit** `refactor(app): the interlude screen uses the screen shell`.

---

### Task 5: Move `skinScreen` onto the shell

**Files:**
- Modify: `src/app/skinScreen.ts`

- [ ] **Step 1:** Replace the `disposed` flag, timers `Set` and `later()`, the `AbortController`, the menu block (~131 to 167), `onNext` (~200 to 205), the Escape handler (~307 to 322), the Back handler (~376 to 387) and the dispose list. Keep the intro card, `SKIN_HELP`, Tab handling, and the board and piece views (registered with `shell.own`). The menu rule stays `run && help && !run.standalone`; otherwise pass `null`. `canvas.style.touchAction` is now reset on dispose through `shell.own` (Decision 3).
- [ ] **Step 2: Run** `mise run check`.
- [ ] **Step 3: By eye:** play a skin week to its card; open and close the menu with Escape and Back before and after Start; Next after the card; leave mid-game and return; standalone `?mode=skin` still plays with no menu. Report what you saw and what you could not check.
- [ ] **Step 4: Commit** `refactor(app): the skin screen uses the screen shell`.

---

### Task 6: Move `lifeScreen` onto the shell

**Files:**
- Modify: `src/app/lifeScreen.ts`

- [ ] **Step 1:** Replace the `AbortController`, the menu block (~138 to 173), the Escape handler (~583 to 599), the Back handler (~604 to 615) and the dispose list. Keep the planner state, the `kept` map, `model()`, `LIFE_LINES` help and the `"life"` class. The menu rule stays `!run.standalone`; otherwise `null`. `onStartBattle` keeps calling the run itself (it is not "Next").
- [ ] **Step 2: Run** `mise run check`.
- [ ] **Step 3: By eye:** open and close the menu with Escape (including with an activity or slot pending, which Escape cancels first), with Back, and with help open; play a week; leave and return (the planner state is restored); standalone `?mode=life` has help and no menu.
- [ ] **Step 4: Commit** `refactor(app): the life screen uses the screen shell`.

---

### Task 7: Move `battleScreen` onto the shell

**Files:**
- Modify: `src/app/battleScreen.ts`

Battle is last and the largest. Keep its three `run`-is-null variants (standalone: no menu; arc and tutorial: menu with no session; campaign: full) in the screen: the screen passes `null` or a config, and the shell never learns about them.

- [ ] **Step 1:** Replace the `AbortController`, the menu block (~197 to 234), the Next handler (~382 to 393, run branch; the `arcEnd.onDone()` branch stays), the Escape part of the keydown (~735 to 768, keeping `controller.select(null)` as the `onOther` and `onPickCancel` reactions), the Back handler (~804 to 815, `blocked: probe.isOpen()`) and the dispose list. Register every view with `shell.own(...)`: the board view, aura, pathogen, granuloma, swarm, telegraph, order, fx and playback (Task 2 gave them `dispose`), plus `hud`, `outcomeOverlay` and `controller` if they have a dispose. Tab handling stays in the screen.
- [ ] **Step 2: If a battle-only option on the shell turns out to be needed, stop.** Do not add it. Report the exact case and the options to Tracy.
- [ ] **Step 3: Run** `mise run check`.
- [ ] **Step 4: By eye:** a lung skirmish and a full battle in the campaign (menu, Escape with a swarm selected, Back, outcome card, Next); an arc fight (menu with no session); the tutorial; standalone `?mode=battle` (no menu, the hud's reset). Leave a battle and return to the title: nothing from the battle remains in the scene.
- [ ] **Step 5: Commit** `refactor(app): the battle screen uses the screen shell`.

---

### Task 8: Backlog and docs

**Files:**
- Modify: `docs/backlog.md`

- [ ] **Step 1:** Log the drift we chose not to fix, one line each: battle's Escape else-branch calls `select(null)` on every non-`openMenu` result (even with the outcome card up); skin's menu can open before Start; interlude passes a help `seenKey` it never uses; `skinScreen` builds DOM with inline CSS strings while the other screens use classes.
- [ ] **Step 2:** Add the testing item: the play screens have no tests. Name the tooling it needs: a DOM test environment (happy-dom or jsdom) for the menu, Escape, Back and dispose wiring; and a headless browser test (for example Playwright) for flows that need WebGL, a real board and a campaign played through. Note what the shell already makes testable without either.
- [ ] **Step 3:** Remove from the backlog anything this plan fixed (none expected); do not touch the by-eye notes for the skin screen.
- [ ] **Step 4: Run** `mise run check`.
- [ ] **Step 5: Commit** `docs: log the play screens' remaining drift and the missing screen tests`.
