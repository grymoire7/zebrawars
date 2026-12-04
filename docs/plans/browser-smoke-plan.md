# Browser smoke tier Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run the built game in a real headless browser, load every start URL at two sizes, walk the menus with Escape and Back, and fail on any console error, blank or monochrome screen, or unreachable main button.

**Architecture:** Playwright Test (Chromium only) in `e2e/`, serving `dist/` through `vite preview` with software WebGL. A small helper module holds the checks (error collector, pixel analysis, reachability); two spec files use it (entry tour, then navigation). One mise task runs it; the deploy workflow runs it before the upload. `mise run check` is unchanged.

**Tech Stack:** `@playwright/test`, `pngjs` (decode screenshots; the builder may swap it for another way to read pixels), TypeScript, mise, GitHub Actions.

**Spec:** `docs/specs/browser-smoke-design.md`

## Global Constraints

- Not part of `mise run check`, pre-commit or pre-push. The fast suite (`mise run test`) must not pick up `e2e/` (vitest's `include` is explicit; keep it that way).
- Chromium only. Tests run against the built `dist/` served by `vite preview`, never the dev server.
- Preview port is not 5199 (pitchfork uses it) and not 4173 (`mise run demo` uses it). Use 4180.
- Node comes from mise (Node 26); run npm through `mise exec -- npm ...`.
- UI copy in tests comes from the named constants (e.g. `TITLE`, `MENU_LABELS`, the `keep` label in `gameMenuModel.ts`), not literals. Import only from modules that have no Vite-only imports (`?raw`, `import.meta.env`); if a constant sits in such a module, move it out or read the label from the page instead.
- Player-facing text says "disease", not "character".
- Every screen is non-monochrome (no black, white and grey only). That is the rule the colour check enforces.
- Real bugs the tests uncover (in any task) are filed as GitHub issues with the `bug` label (`gh issue create --label bug`), not added to `docs/backlog.md`. The failing test is marked `test.fixme` with a `// #<issue>` comment, and the issue numbers go in the task report. Closing the issue later is done by a commit with `Closes #N`.
- Conventional commits, no co-author trailer. Prettier only on files you edited. The pre-commit hook runs the fast suite.
- Run Prettier and ESLint on the new `e2e/` files; `eslint .` already covers them.

## Review Focus

- Chromium launches but WebGL is unavailable: the no-WebGL card shows and every test would pass on a blank page. The suite must fail on that card (Task 1).
- Escape pressed on the title or an arc picker, where there is no game menu: it must do nothing harmful (no error, card still there) (Task 3).
- Browser Back pressed on the first screen: it must not leave the page or throw (Task 3).
- A screen mid-transition when sampled: wait for a settled state (the primary control visible) before screenshotting, or colour checks flake (Task 2).
- A console `error` from a favicon or other asset 404 under preview: decide once, in the collector, what is ignored, and say why in a comment (Task 2).

---

### Task 1: Playwright tooling and one WebGL test

**Files:**

- Create: `playwright.config.ts`, `e2e/tsconfig.json`, `e2e/boot.spec.ts`
- Modify: `package.json` (devDependencies, scripts `test:e2e`, `typecheck`), `mise.toml` (task `test:e2e`), `.gitignore` (`test-results/`, `playwright-report/`), `eslint.config.js` (ignore the two output folders)

**Interfaces:**

- Produces: `mise run test:e2e` (builds, then runs Playwright); Playwright `baseURL` `http://localhost:4180/` so specs use relative `page.goto("./?mode=life")`; a `webServer` that runs `npm run preview -- --port 4180 --strictPort`.

- [ ] **Step 1: Write the failing test.** In `e2e/boot.spec.ts`, test `"the title loads with WebGL and no console errors"`: go to `./`, wait for `role=dialog` visible, assert its text contains `TITLE`, assert the no-WebGL card (`role=alert`, heading `NO_WEBGL.title` from `src/app/webglModel.ts`) is absent, assert zero `console` errors and zero `pageerror` events.
- [ ] **Step 2: Install and configure.** `mise exec -- npm i -D @playwright/test pngjs @types/pngjs`. Config: one project (Chromium), `webServer` as above with `reuseExistingServer: !process.env.CI`, `use.launchOptions.args` with the software-GL flags (start with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`; keep only what is needed), `workers: 1` is not required, `retries: 0`. `e2e/tsconfig.json` extends the root, `include: ["./", "../playwright.config.ts"]`, `types: ["node"]`. Add `&& tsc -p e2e/tsconfig.json --noEmit` to `typecheck`.
- [ ] **Step 3: Add the task.** `mise.toml` task `test:e2e`, description "Browser smoke tests against the built game (about 30s; not part of check)", `run = "npm run build && npx playwright test"`. Add `test:e2e` to `package.json` scripts as `playwright test`.
- [ ] **Step 4: Run it.** `mise run test:e2e`. Expected: 1 passed. If the no-WebGL card shows, fix the launch flags until it does not; note the final flags in a comment in the config.
- [ ] **Step 5: Confirm `mise run test` still passes and does not list `e2e/`**, then run `mise run lint`, `mise run typecheck` and `mise run format:check` one after another.
- [ ] **Step 6: Commit** `chore: add a Playwright browser smoke tier`.

### Task 2: Entry tour (step A)

**Files:**

- Create: `e2e/support.ts`, `e2e/pixels.spec.ts`, `e2e/tour.spec.ts`
- Possibly modify: a screen's markup to add a minimal `data-testid` where no role or name identifies the main control

**Interfaces:**

- Produces in `e2e/support.ts`:
  - `watchErrors(page: Page): () => string[]` returns a getter for collected `console` errors and `pageerror` messages (ignoring only what the file's comment justifies).
  - `distinctColours(rgba: Uint8Array, step?: number): number` counts distinct quantised colours.
  - `isMonochrome(rgba: Uint8Array, tolerance?: number): boolean` true when every sampled pixel has near-equal R, G and B.
  - `screenPixels(page: Page, locator?: Locator): Promise<Uint8Array>` screenshots (page or element) and decodes to RGBA with `pngjs`.
  - `expectSettled(page: Page): Promise<void>` waits until a `role=dialog` or the dock/board primary control is visible, then one animation frame.
  - `expectPrimaryReachable(page: Page): Promise<void>` the screen's main button is inside the viewport, or its scrollable ancestor can bring it into view (check `scrollHeight > clientHeight` and `overflow` on that ancestor).
- Produces: `START_URLS: readonly { name: string; url: string }[]`.

- [ ] **Step 1: Write the failing pixel tests** in `e2e/pixels.spec.ts` (no page; plain Playwright tests of the pure helpers): `isMonochrome` is true for a grey ramp and for pure black, false for one saturated pixel among greys; `distinctColours` is 1 for a flat fill and above 8 for a gradient.
- [ ] **Step 2: Run** `npx playwright test e2e/pixels.spec.ts`; expect FAIL (not defined). Implement the four helpers' pure parts, run again, expect PASS.
- [ ] **Step 3: Define `START_URLS`** for: title `./`, arcs `./?variant=xl`, tutorial `./?arc=1`, summer `./?arc=2`, and the debug entries `./?mode=life`, `./?mode=battle`, `./?mode=skin`. (`?mode=` counts as a debug start, so it bypasses the title; check `src/app/arcModel.ts` `parseStart`.)
- [ ] **Step 4: Write `e2e/tour.spec.ts`.** For each entry, for viewports 1280x800 and 360x740, a test named `"<name> at <w>x<h>"` that: goes to the URL; calls `expectSettled`; asserts no no-WebGL card; asserts `watchErrors` getter is empty; asserts `!isMonochrome(...)` on the whole page; on entries with a board (`?mode=battle`, `?mode=life`, `?mode=skin`, `?arc=...`) asserts `distinctColours` of the `#board` pixels is above a threshold you pick from a first run (write it as a named constant with a comment); calls `expectPrimaryReachable` on screens with a main button (title, arcs, arc intro). Choose the primary control per screen by role and constant name; add a `data-testid` only where that fails.
- [ ] **Step 5: Run** `mise run test:e2e`. Expect all pass. Then deliberately break one thing to prove the check bites: serve with a throw added to a screen's mount, or set a card's background to grey, confirm the matching test fails, and revert. Note in the commit body that this was done.
- [ ] **Step 6: Check timing** (`npx playwright test --reporter=list`); the tour should be well under 30s. If not, share one page per viewport or run files in parallel.
- [ ] **Step 7: Lint, typecheck, format; commit** `test: tour every start URL in a real browser at two sizes`.

### Task 3: Navigation walk (step B)

**Files:**

- Create: `e2e/navigation.spec.ts`
- Modify: `e2e/support.ts` (a `settle` for after clicks, if Task 2's `expectSettled` does not already fit)

**Interfaces:**

- Consumes: `watchErrors`, `expectSettled`, `isMonochrome`, `screenPixels` from `e2e/support.ts`.

- [ ] **Step 1: Write the tests** (each starts at `./`, collects errors, and ends by asserting the getter is empty and the page is not monochrome):
  - `"the title leads to the arc picker and Back returns"`: click the first variant button, `expectSettled`, expect the arc picker dialog; click its Back button; expect the title dialog again.
  - `"Escape on the title and arc picker does nothing"` (Review Focus): press Escape on each; the dialog is still there, no errors.
  - `"browser Back on the first screen stays on the page"` (Review Focus): `page.goBack()` from a fresh load; the URL origin and path are unchanged or the page is still the game; no errors.
  - `"a play screen opens the game menu with Escape and closes it with Escape"` for `./?mode=life` and `./?mode=battle`: Escape shows a dialog containing the `keep` label from `gameMenuModel.ts`; Escape again closes it; no errors.
  - `"leaving a play screen through the menu disposes it"`: from `./?arc=2`, open the menu, choose `MENU_LABELS.chooseArc`, expect the arc picker, then expect no leftover play panel (the panel and dock are empty or hidden) and no errors after 500 ms of ticks.
  - `"browser Back from a play screen opens the menu"` (the history guard): from `./?mode=life`, `page.goBack()` shows the game menu, not a navigation away.
- [ ] **Step 2: Run** and expect them to fail first only where the wiring genuinely differs from what you assumed; read the screens and the history guard (`src/app/historyGuard.ts`) to correct the test, not the screen. Where a test exposes a real bug, do not fix the screen in this plan. File a GitHub issue with `gh issue create --label bug` (title naming the screen and symptom; body with the test name, the URL, the steps and the observed versus expected behaviour). Then mark that one test `test.fixme` with a comment `// #<issue number>` so the tier stays green, and list the issue numbers in your report. Real bugs go to GitHub, never to `docs/backlog.md`, which is for lower-urgency items.
- [ ] **Step 3: Run the whole tier** (`mise run test:e2e`); total should be about 35s or less.
- [ ] **Step 4: Lint, typecheck, format; commit** `test: walk the menus with Escape and Back in a real browser`.

### Task 4: Release gate and docs

**Files:**

- Modify: `.github/workflows/deploy.yml`, `CLAUDE.md` (the `AGENTS.md` it links to), `docs/backlog.md`, `CHANGELOG.md` if it records tooling

**Interfaces:**

- Consumes: the `test:e2e` mise task from Task 1.

- [ ] **Step 1: Workflow.** After "Check and build" and before the SFTP upload, add a step caching `~/.cache/ms-playwright` keyed on the lockfile hash, a step `mise exec -- npx playwright install --with-deps chromium`, and a step `mise run test:e2e`. Keep the order so a failing browser run blocks the upload. The task runs a second build; that is accepted for simplicity (note it in a comment).
- [ ] **Step 2: Commands section of `AGENTS.md`:** add `mise run test:e2e` (browser smoke tests on the built game; about 30s; run on request and by the release workflow, not by the hooks) and update the line listing what `check` runs only if it changes (it does not).
- [ ] **Step 3: Backlog.** In the "Needs a real device or a DOM test setup" section and the "play screens have no tests" item, record what the browser tier now covers (boot, Escape, Back, dispose, 360px reachability) and what is still open (interlude cards, week-over panel, a played campaign, a DOM tier for unit-level focus checks).
- [ ] **Step 4: Run** `mise run check` and `mise run test:e2e`; both pass. Run `git diff --stat` to confirm only the intended files changed.
- [ ] **Step 5: Commit** `ci: run the browser smoke tests before a release deploys`.

## Self-review notes

- Spec coverage: every URL at two sizes with error, WebGL-card, blank, monochrome and reachability checks (Tasks 1, 2); Escape and Back walk (Task 3); `test:e2e` and the release gate (Tasks 1, 4); `check`, hooks and fast suite untouched (Global Constraints, Task 1 step 5).
- Out of scope, as in the spec: campaign playthrough, interlude cards, DOM tier, visual regression.
