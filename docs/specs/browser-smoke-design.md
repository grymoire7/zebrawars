# Browser smoke tier

Short design. Size: a small project (new tooling, one test file, one task, one workflow step).

## Intent

Screen wiring (boot, Escape, Back, dispose, focus) and layout (below the fold, 360px phones, a
blank or monochrome canvas) are checked by eye today, and bugs surface late in manual play. The
backlog records this under "The play screens have no tests" and "Needs a real device or a DOM test
setup". Add a browser tier that runs the real built app, so those failures show up as a red test.

## Goals

- Load every start URL in a real browser and fail on a console error, an uncaught exception, the
  no-WebGL card, a blank canvas or a monochrome screen.
- Do that at desktop size and at 360px wide, and check the main button is reachable (inside the
  viewport, or the card visibly scrolls to it).
- Walk the menu: from the title into each mode, then Escape and Back out, checking each step is
  clean. This covers the dispose and history-guard wiring.
- Run on request (`mise run test:e2e`) and as a gate before a release tag. About 25-35s.

## Non-goals

- Not part of `mise run check`, pre-commit or pre-push (pre-push is already long because of the
  balance suites).
- No full campaign playthrough and no interlude cards (they need a played campaign). That is a
  second slice.
- No DOM-environment tier (happy-dom or jsdom). It stays a possible later, per-file addition.
- No visual-regression screenshots.

## Anti-goals

- A flaky test that gets ignored. Prefer fewer, deterministic assertions over broad ones.
- Slowing the fast suite: the e2e files must not be picked up by `mise run test`.

## Approaches considered

- **A. Entry tour only.** Fastest to build, about 15-25s. Misses the navigation wiring.
- **B. Entry tour plus navigation (chosen).** A, plus click through modes and Escape/Back. About
  10s more. Covers the wiring the backlog lists.
- **C. Full campaign by clicking.** Reaches the interlude cards but is slow, brittle, and
  duplicates what the sim's balance bots do. Deferred.

Build B in two steps: A first, then the navigation checks on the same setup.

## Design

- **Runner:** Playwright Test (`@playwright/test`), Chromium only. Tests in `e2e/`, config in
  `playwright.config.ts`. Vitest's `include` list is already explicit, so it does not pick them
  up.
- **Target:** the built `dist/`, served by `vite preview`, started by Playwright's `webServer`
  option. Tests the artifact that ships. Relative `base: "./"` works under preview.
- **WebGL in headless:** launch Chromium with software rendering (SwiftShader flags). Verify this
  first. `src/app/boot.ts` falls back to the no-WebGL card when no context is available, so the
  tests assert that card is absent.
- **Start URLs:** title (no params), `?variant=` (arcs), `?arc=N` for each arc, `?mode=life`,
  `?mode=battle`, `?mode=skin`, and the default campaign.
- **Checks per URL:** collect `console` errors and `pageerror`; wait for the first interactive
  element; the canvas has more than one distinct colour; the page is not black/white/grey only
  (the UI rule in `CLAUDE.md`); the primary button is in the viewport or reachable by scrolling.
- **Navigation checks:** title to each mode, Escape and Back out of it, and no error or leftover
  panel after each step.
- **Tasks and CI:** `mise run test:e2e` builds, then runs Playwright. The deploy workflow gains
  `npx playwright install --with-deps chromium` (browser cached) and a `mise run test:e2e` step
  before the SFTP upload. `check` is unchanged.

## Constraints

- Node comes from mise (Node 26); run npm through `mise exec`.
- Strings in tests come from the named UI-copy constants, not literals (project rule).
- Player-facing text says "disease", not "character".

## Left to the builder

- Exact SwiftShader flags, and whether CI needs different ones from a Mac.
- How to detect "monochrome" and "blank" cheaply (screenshot pixel sampling is the likely way).
- Which element counts as each screen's primary button (read the screens).
- Where the preview port goes (avoid 5199, which pitchfork uses).
- Tests may need small `data-testid` hooks or stable roles in a few screens; add the minimum.
