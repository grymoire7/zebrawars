# Project Context

This is a typescript project using raw-http.

Read .codesight/wiki/index.md for orientation (WHERE things live). Then read actual source files before implementing. Wiki articles are navigation aids, not implementation guides.
Read .codesight/CODESIGHT.md for the complete AI context map including all routes, schema, components, libraries, config, middleware, and dependency graph.
The codesight wiki is kept up-to-date with a pre-commit hook.

## Commands

Node comes from mise (`mise.toml`, Node 26); plain `node` in a non-interactive shell may be a different version. Tasks are defined in `mise.toml`; `mise tasks` lists them and `mise run <task>` runs one (use `mise exec -- npm ...` for anything else).

- `mise run test` is the fast unit suite (about 6s). The balance suites, which simulate whole campaigns (`*balance*.test.ts`, about 80s), run separately in `mise run test:balance`. A `*.report.test.ts` file prints a table and asserts nothing, so no suite runs it; `mise run report:skirmish` prints the skirmish one.
- `mise run check` runs typecheck, lint, format:check, test, test:balance and build; `mise run check:fast` is the same without `test:balance`. The individual tasks are `typecheck`, `lint`, `format:check`, `test`, `test:balance` and `build`.
- `mise run test:e2e` builds, then runs the browser smoke tests (`e2e/`, Playwright with Chromium) against the built game: every start URL at 1280x800 and 360x740, plus Escape and Back through the menus (about 2 minutes). Run it on request. The deploy workflow runs these tests, split over four runners, before uploading a release; `check` and the git hooks do not. The first run needs `npx playwright install chromium`. When a test finds a real bug, file a GitHub issue labelled `bug` and mark the test `test.fixme` with the issue number.
- Git hooks live in `.githooks/`; run `mise run hooks:install` once per clone. Pre-commit runs prettier and eslint on staged files plus `mise run test`, then regenerates the codesight wiki. Pre-push runs `mise run check`, or `mise run check:fast` when the balance suites have already passed on the same inputs (`src/sim/`, dependencies and toolchain config, ignoring the version number). It records each pass in `.git/balance-passed`. `ZW_SKIP_BALANCE_TESTS=1 git push` skips the balance suites (for example, after a wording-only change in `src/sim/`) and records nothing, so the next push runs them. Never use it when pushing a version tag: the deploy workflow does not run the balance suites.
- `pitchfork start web` (daemon in `pitchfork.toml`) serves the dev server at http://localhost:5199/. `mise run dev` runs it in the foreground.
- Run `mise run format` only when the whole tree is yours; otherwise run Prettier on the files you edited.

## Releasing

Production (the DreamHost site a remote reviewer plays) only changes when a version tag is pushed. Work lands on `main` without shipping. `.github/workflows/deploy.yml` runs `mise run check:fast` and, on four runners at once, the browser smoke tests, each against its own build of the same commit. When all pass, it uploads the `dist/` from the check job over SFTP. It leaves the balance suites to the pre-push hook. `workflow_dispatch` redeploys an older tag.

1. Bump `"version"` in `package.json` (semver; the tag must be `v` plus that version or the workflow fails).
2. Commit, then `git tag vX.Y.Z` and `git push origin main vX.Y.Z`. The hook runs the checks, so there is no need to run `mise run check` by hand first.

The repo needs four Actions secrets: `DREAMHOST_HOST`, `DREAMHOST_USERNAME`, `DREAMHOST_PASSWORD` and `DREAMHOST_REMOTE_PATH` (the folder on the host the site is served from, for example `/home/USER/zebrawars.example.com/`). The build uses relative asset URLs (`base: "./"` in `vite.config.ts`), so it works from any folder. The upload deletes remote files that are no longer in `dist/`, so point the path at a folder this site owns.

## UI rules

- No screen is ever monochrome (black, white and grey only). Every full-screen card built with `createMenu` sets `scene: { wordmark: false }` (the title scene) or sits over the board (`overBoard`). A new menu, intro, question or ending card that omits both renders on a black page.
- Player-facing text says "disease", not "character". "Character" stays only as an internal term (identifiers, per-character parameters in code and clinical docs).
- A phase's controls live in that phase's area (the battle bar under the board for a fight). The side panel may mirror them but never holds the only copy; information cards may stay in the panel.

## Agent skills

### Issue tracker

Issues live in GitHub Issues (`gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md`.
