# Main-routing plan: pull routing, URL policy and the history guard out of `main.ts`

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `src/app/main.ts` (388 lines) keeps the scene, the frame loop, the screen environment and startup. What it decides moves into tested modules: which screen a request mounts and what that does to the URL and the held run; how a run's options are read from the query; and the history guard's Back handling.

**Architecture:** Three new modules, each pure or behind a small adapter. (a) `src/app/runOptions.ts`: `runOptionsFromQuery(q, overrides)` replaces `newRun`'s reads of `window.location`. (b) `src/app/router.ts`: `planRoute(req, current, deps)` returns data, not effects: the final screen to mount (with a `newRun` options object where a run is started), the new URL, and what to do with the held run, `arcFightInPlay` and the tutorial's `partA`. It resolves its own chains ("continue", `arcPlay` before the intro is seen, the hidden epilogue), so `mount` no longer calls itself. The held-run store, `epilogue.on` and `arcById` come in as `deps`; the URL is computed from a `URL` passed in, so tests need no `window`. (c) `src/app/historyGuard.ts`: `createHistoryGuard(adapter)` owns `armed`, `swallow`, `syncGuard` and the `popstate` logic; the adapter is `state()`, `push()`, `back()`, `replace(url)`; a browser adapter wraps `window.history`, an in-memory one serves the tests. `main.ts` executes the plan (create the run, hold or clear it, set the URL, mount the screen).

**Tech Stack:** TypeScript, three.js, Vite, vitest, plain DOM. Run everything through `mise` (`mise exec -- npx vitest run <file>`, then `mise run check`).

**Spec:** the grilling decisions below (no separate spec). Terms are in `GLOSSARY.md`. Candidate 5 of the architecture review of 2026-12-01.

## Decisions settled with Tracy

1. Three pieces, one commit each, in this order: run options, route planner, history guard. `main.ts` keeps the scene, the frame loop, building the screen environment, the Zoreo corner, `beforeunload` and the startup code.
2. `planRoute` returns data, not effects. Its output names the screen to mount, the URL, and the held-run, `arcFightInPlay` and `partA` changes. `main.ts` executes it. The held-run store (`heldRun`, `holdRun`, `clearHeld`), `epilogue.on` and `arcById` are passed in as `deps`.
3. The planner resolves redirects itself ("continue", `arcPlay` without the intro seen, the hidden epilogue) and returns one final plan; no recursive `mount`.
4. `createHistoryGuard(adapter)` takes a small adapter (`state()`, `push()`, `back()`, `replace(url)`), with a browser adapter and an in-memory one for tests. The tests cover what the comment in `main.ts` describes: Back never leaves play, a swallowed pop, the stack never grows, leaving for a menu pops the guard.
5. `runOptionsFromQuery(q, overrides)` is pure, with a test for each parameter (seed, med, week, reservoirs, goal, event, variant, difficulty). Every branch must read the same query it reads today (see Review Focus 1).

## Global Constraints

- Branch `refactor/main-routing` (main is the default branch). Conventional commits, one commit per task. No tag, no version bump, no push. No worktrees.
- Behaviour is unchanged: every request mode still mounts the same screen with the same options, the same URL, and the same held-run, `arcFightInPlay` and `partA` effects, and the browser's Back works as before. Existing tests stay green; change one only where a task says so.
- The new modules do not import `three` or touch `window`/`document` (the browser adapter is the only file that does, and it is a few lines in `main.ts` or a tiny `browserHistory.ts`). `src/sim` is untouched.
- Order of effects within a branch matters where one reads the other. Today `newRun` reads `window.location.search` at call time; in the branches below it sees the URL as it stands at that moment (the previous screen's, or this branch's edited one). Only `mode`, `seed` and `variant` are ever edited before a `newRun` and the last two are also passed as arguments, so every branch parses the same options. Prove this with tests (Task 1) rather than assume it.
- Player-facing text says "disease", never "character". No screen is monochrome.
- There is no DOM test environment. Logic goes in pure functions with unit tests; wiring is checked by eye and the report says exactly what was and was not checked. Never skip a test for lack of a test file: create it.
- Run Prettier only on files you edit (unquoted file list), never `mise run format`. Run `mise run check` alone before each commit.

## Review Focus

1. Every `newRun` call site (`arcPlay` campaign, `campaign`, standalone `life`) parses the same options before and after (Task 1).
2. For every `ScreenRequest` mode, the plan's screen, URL (every param added or deleted), held-run effect, `arcFightInPlay` and `partA` match what `mount` did; read `mount` branch by branch against the planner (Task 2).
3. The chains resolve to the same final screen: continue (every `resumeTarget` result), `arcPlay` to `arcIntro`, the hidden epilogue to the summary (Task 2).
4. The guard's `armed`, `swallow` and `popstate` behaviour is identical, including a Back that changed screens and the stale-address tidy-up (Task 3).
5. By eye: the title, the arc list, a campaign week, a fight, the skin game, and browser Back from each behave as before; reload a debug URL (`?mode=battle`, `?mode=skin`).

---

### Task 1: `runOptionsFromQuery`

**Files:**
- Create: `src/app/runOptions.ts`, `src/app/runOptions.test.ts`
- Modify: `src/app/main.ts` (`newRun`)

- [ ] **Step 1: Write the failing tests.** `runOptionsFromQuery(q: URLSearchParams, o: { seed?, variant?, arc?, difficulty?, standalone })` returns the `RunOptions` `newRun` builds today: `event` from `parseEvent`, `week` (an integer >= 1, else undefined), `seed` (override, else a finite `seed` param, else `PARAMS.defaultSeed`), `reservoirs` from `parseReservoirs`, `med` clamped to 0..1 (undefined when absent or not finite), `goalTarget` from `parseGoal`, `variant` (override, else `ar` when `variant=ar`, else `xl`), `arc`, `difficulty` (override, else `parseDifficulty`), `standalone`. Cover each parameter, the defaults, the overrides beating the query, and the same query read for the campaign, `arcPlay` and standalone cases (a query with `mode=life&seed=5` and one without `mode` give the same options).
- [ ] **Step 2: Run** `mise exec -- npx vitest run src/app/runOptions.test.ts`. Expect failure (module missing).
- [ ] **Step 3: Implement** `runOptionsFromQuery`, copying `newRun`'s logic exactly. `main.ts`'s `newRun` becomes `createRun(runOptionsFromQuery(new URLSearchParams(window.location.search), {...}))`.
- [ ] **Step 4: Run** the test file, then `mise run check`.
- [ ] **Step 5: Commit** `refactor(app): a run's options are read from the query by a pure function`.

---

### Task 2: `planRoute`

**Files:**
- Create: `src/app/router.ts`, `src/app/router.test.ts`
- Modify: `src/app/main.ts` (`mount`)

- [ ] **Step 1: Write the failing tests.** For each `ScreenRequest` mode (`continue`, `epilogue`, `title`, `arcs`, `arcComplete`, `arcIntro`, `arcPlay` for a campaign arc, a tutorial part A and B, and a single-fight arc, `skin`, `summary`, `campaign`, `skinWeek`, `life`, `battle`, the interlude modes `quiet` and `summary` and `epilogue`) assert the plan: the final screen, the URL after (parameters added and deleted), the held-run effect (hold the new run, clear, clear for a given run, or keep), `arcFightInPlay`, and `partA` (kept for part B, cleared otherwise). Cover the chains: `continue` with no held run (title), with each `resumeTarget` result (`life`, `battle`, `skin`, `quiet`, `summary`, `nextWeek`), `arcPlay` of a campaign arc without `introSeen` (the intro), the epilogue with `epilogue.on` false (the summary). Use fake deps (a held-run store with `get`, `hold`, `clear`; `epilogueOn`; `arcPlayKind`).
- [ ] **Step 2: Run** the file. Expect failure.
- [ ] **Step 3: Implement.** Move `mount`'s decisions into `planRoute(req, current: URL, deps)` and have `mount` execute the plan: run `corner.set`, dispose the old screen, build the new scene root and `env` as today, apply the URL, apply the held-run effect, create a run from the plan's options where the plan asks for one, and call the right `mountX`. Keep the order of effects inside each branch exactly as in the current `mount` (a branch that mounts before `setUrl` still does). `run.ui("continue", ...)` stays an effect the executor performs. The `next()`-then-`screenAfterWeek` step for `nextWeek` is an effect too; keep it in the executor and say so.
- [ ] **Step 4: Run** the new tests, then `mise run check`.
- [ ] **Step 5: By eye** (`pitchfork start web`, `http://localhost:5199/`): from the title start Arc 2, play to the skin game and leave to the arc list; Continue lands on the skin intro; the tutorial parts and a single-fight arc finish to the arc-complete screen; `?mode=battle`, `?mode=skin`, `?mode=life` and `?mode=campaign` load directly and a reload keeps them. Report what you saw and what you could not check.
- [ ] **Step 6: Commit** `refactor(app): which screen a request mounts is decided by a tested planner`.

---

### Task 3: `createHistoryGuard`

**Files:**
- Create: `src/app/historyGuard.ts`, `src/app/historyGuard.test.ts` (and `src/app/browserHistory.ts` if the adapter is more than a few lines)
- Modify: `src/app/main.ts`

- [ ] **Step 1: Write the failing tests** with an in-memory adapter (a stack of entries with a current index, `push`, `back`, `replace`, and a way to fire `popstate`): arming on a play screen pushes one guard entry; Back (a popstate) calls the screen's Back handler and pushes the guard again, so the stack never grows; leaving for a menu screen pops the guard with one `back` whose popstate is swallowed; two nested swallows; the stale-address tidy-up on the page's own entry (`replace(cleanUrl)`), re-arming after it; Back on a menu screen (not armed) is left to the browser; a Back that changed screens does not push a second guard.
- [ ] **Step 2: Run** the file. Expect failure.
- [ ] **Step 3: Implement.** `createHistoryGuard(adapter, onBack)` returns `sync(want)`, `setUrl(url)` and the popstate handler; it holds `armed`, `swallow` and `cleanUrl`, calling the existing pure `historyStep`, `isGuardState` and `GUARD_STATE` from `navGuardModel.ts` unchanged. `main.ts` builds the browser adapter over `window.history`, registers the popstate listener, and calls `guard.sync(screen?.back !== undefined)` in `go`.
- [ ] **Step 4: Run** the new tests, then `mise run check`.
- [ ] **Step 5: By eye:** browser Back from a life week opens the menu and Back again closes it; Back from the title is the browser's own; leaving a play screen for the arc list and pressing Back does not return to the play screen's guard entry. Report what you saw and what you could not check.
- [ ] **Step 6: Commit** `refactor(app): the history guard is a module behind an adapter, with tests`.

---

### Task 4: Backlog and docs

**Files:**
- Modify: `docs/backlog.md`

- [ ] **Step 1:** Log what the work found and left: anything in `main.ts` that stayed untested (the executor itself, the frame loop, `beforeunload`); any parse or URL quirk found (for example parameters that are read but never cleaned); what was and was not seen by eye.
- [ ] **Step 2: Run** `mise run check`.
- [ ] **Step 3: Commit** `docs: log what the main.ts routing work left`.
