# Backlog

Known follow-ups that no plan owns yet. When one is picked up, move it into a plan and delete it
here. When a review defers a minor, either fix it in the same change or add it here, with where it
came from. A confirmed bug is not a backlog item: file it as a GitHub issue labelled `bug`.

## Event deck (from plans 2 and 2b)

### Needs a decision or new evidence

- **Criterion 2 rests almost entirely on family dinner.** The fixed-shape-plan miss rate (at least
  25%) is carried by one event. Retune the events or the criterion at the next balance pass.
- **Thin balance margins.** Cleared floor 0.022 against 0.02, criterion 2 at exactly 25%, the
  adaptive bot's goal rate 0.96 against 0.95. Do not move a threshold without new evidence.
- **Spec 9.9 (hand band) is still open.** Do not set it from an adaptive bot's goal rate (see 6.4).

- **Tap size on a phone.** The skin board keeps the lung battle's camera framing. In a 360 px wide
  frame its tiles are about 36 px across, larger than the lung battle's on the same screen but under
  the 44 px comfort size. If a real device says it is too small, give the 5x5 board its own camera
  extent in `main.ts` (`createScene` is framed once for the lung board).

- **The "N+" badge at the dot cap.** A player tile past 8 dots would read "9+" next to 8 drawn
  cells (the badge is the true count; the drawing stops at 8). No seeded game passed 6, so it has
  not shown up. Revisit if a real game does.

### Waiting on a feature

- **The draw (spec 6.2, step 4).** Once a seed changes the hand: widen the solvability and
  hand-legality tests past seeds 1..3 and 1..20 (they repeat one case today, see the comments), and
  rewrite the later-week draw test, which is near true by construction.
- **An event with a pill chance above the late night's 50%.** Then `slipCause`'s event branch needs a
  test, and the game night card face (`sim/life/preview.ts`) must use `slipChanceFor` instead of the
  fixed late-night percentage. The test "can keep its fixed late-night percentage" fails first.
- **An event that drops energy on day 1.** `createLife` applies no start-of-week drop, so it would
  silently do nothing. The test "needs every energy drop to land on day 2 or later" fails first.
- **A rain event** (deferred by plan 2). Needs its own spec lines.

### Test and code hygiene

- `bestCache` in `src/sim/life/bots.ts` is keyed by week, event and seed but not by `PARAMS`. A test
  that changes `PARAMS` mid-run could read a stale plan. Fix when a test first needs it.
- Audit the comments in `src/sim/life/calendar.ts` that still describe the late night alone where
  the week's event now applies. One was fixed in `9536448`; others may remain.
- Session logs gained an `event` entry type. A reader older than that change rejects it; nothing in
  the repo reads logs elsewhere. Keep `schema: 1` unless a reader appears.

## Harder summer (from plan 3)

### Needs a decision or new evidence

- **The harder-mode copy is a draft awaiting Tracy's wording.** See `src/app/arcs.ts` and
  `HARDER_LINE` in `src/app/arcModel.ts`.
- **Should the Arc 2 intro card mention the harder mode?** Today it shows the standard text.
- **Is the harder summer too hard?** The thoughtful bot clears only about 72% of full fights (week 1
  about 67%). Either soften the fight, or bring back the week-2 recovery lever with an energy floor
  (289 of 300 harder week 2s start at the cap of 6 today, so it changes little).
- **Further tiers.** An easier one, or a third harder one.
- **Debug only: `?difficulty=harder` sticks.** It stays in the URL for the page session (menus strip
  only mode, seed, variant, arc and part), so after a debug start the standard "Arc 2: Summer" item
  still plays harder. Same as `?event`, `?goal` and `?med`; strip `difficulty` with them if it ever
  matters.
- **Debug only: `?med=` or `?week=` with `?difficulty=harder`.** It rebuilds the life via
  `createLife({ energy: opts.energy })` in `src/app/run.ts`, so week 1 starts at standard energy
  while the fight clock stays harder.

### Needs a real device

- Look at the narrow phone layout of the arc picker with the extra item.
- See the title's Continue line for a held harder run.
- Play a full harder week through to the fight.

### Test and code hygiene

- Task 1: the cap on recovery is not tested with a harder campaign at high energy.
- Task 1: the recovery test checks only the preview (`nextCycle` reads `weekEndPreview`).
- Task 1: no clamp or comment for large `startEnergyLess` deltas.
- Task 3: the default `listBest` path in `bestsText` is untested (needs a localStorage stub).
- Task 3: no test of the 50-entry cap with mixed difficulties.
- Task 4: the `HARDER_LINE` test asserts the literal draft string.
- Task 4: no test that the two screens call `restartRequest`.
- Task 5: the standard item's full byte-identity is not asserted on a populated list.

## Skin skirmish (from plan 1)

### Needs a decision or new evidence

Balance (measured in `skin.balance.test.ts`, 100 games per cell, not asserted):

- Length: a game takes a median of about 44 moves in total (about 22 turns each), max 52, far
  longer than the lung skirmish's ~3 turns. Spec open question 4; a cap is the remedy if testers
  agree.
- **All player-facing text on the skin screen is a draft** (title, intro, legend, "Spreading...",
  end lines). The intro uses "Cutibacterium acnes" in plain text; no organism name is italicised
  anywhere in the app. A long chain takes several seconds at 250 ms a wave.
- **The skin skirmish is live in the campaign (plan 3).** The week-end card offers Lungs and Skin,
  the last pick preselected. Draft copy still to reword: the week-end sentence ("Where will you look
  for it, in the lungs or on the skin?"), the button labels, and the outcome card, which shares the
  lung skirmish's "All quiet" and "Still stirring" wording.
- **A half-played skin game restarts** if the player leaves and continues (the campaign holds no
  skin state by design). The same week replays the same board and game.
- **The side panel is empty (dark) during a skin skirmish**, beside the board. The lung battle
  fills it with the week's cards. Decide whether the skin skirmish should show something there.
- **A skin skirmish's tissue is a stand-in.** It records the lung skirmish's median loss per grade
  (`skinTissueStandIn`: 0 cleared, 7 notCleared) so it scores alike. The session log's `tissueLost` and the
  campaign summary's tissue total carry that number, tagged `game: "skin"` in the log; read it as
  a stand-in, not a measurement. Re-measure the medians if lung skirmish balance changes.
- **A skirmish's session-log `result` is now `cleared` or `notCleared`.** A lung skirmish used to log
  `contained` or `neededBackup`, and a lost skin skirmish `contained`. Check nothing outside the repo
  (a facilitator sheet, say) reads the old values.
- **`OutcomeOverlay.show` still takes six arguments** for full battles and arc cards, and
  branches on `arcEnd` and `arcCard`. The skirmish card now has its own entry (`showSkirmish`);
  narrowing `show` is the review's candidate 6.
- **The skin game's help card text (`SKIN_HELP`) is a draft**, written by an implementer, not Tracy.
- **Not checked by eye:** Escape on the skin intro card (opens the menu over it, like other screens)
  and Continue after a finished skin game (it advances like Next).
- **Only a lost skin game and the week-end card were checked by eye in the campaign**; a win
  (cleared) is covered by tests only. Check a win on the next by-eye pass.
- Play again (standalone `?mode=skin` only) may redraw the same board when no `board` param is
  given. In the campaign, `pickBoard(seed, avoid)` never repeats a board back to back.

### Needs a real device

- The skin screen now plays on the real board (the 5x5 sits in the lung framing). It was checked
  only in 360x740 and 1280x720 browser windows. Still needed on a physical phone: the layout, tap
  comfort, and whether the board reads in grayscale.

### Test and code hygiene

- `rules.ts`: no test for the 1000-wave safety cap throw. `neighborsOf` does not range-guard its
  tile argument (`playMove` validates first).
- `src/ui/menu.ts`: no test for the `firstButton` focus change (a browser test on a question card
  such as the replace-confirm one, or a DOM environment). The
  unused `MenuModel.body` and `MenuModel.tight` options and `.zs-tight` were removed.
- `src/app/skinScreen.ts`: the legend colour `#173e57` is a literal copy of the
  `#dock [role="status"]` rule in `index.html`; a shared token would stop them drifting.
- The `screenKindFor` "skin" case test is weak; the exhaustive switch already forces the case.
- `stepFrames` in `src/app/skinModel.ts` rebuilds the placed tile, repeating the placement in
  `src/sim/skin/rules.ts`; consider having `SkinStep` carry an `afterPlace` snapshot so the two
  cannot drift.
- Balance test: the ullage/ullage mirror run duplicates the (ullage, ullage) cell, and the moves
  columns pool random-player and ullage-player games.

### Play screens (drift left after the screen shell)

- Battle's Escape else-branch calls `controller.select(null)` on every result that is not
  `openMenu`, even with the outcome card up. Harmless, but it is a reaction the shell cannot name.
- The skin menu can open before Start (Escape or the menu button on the intro card).
- The interlude passes a help `seenKey` it never uses, because it never calls `showFirstTime`.
- `skinScreen` builds DOM with inline CSS strings (`style.cssText`); the other screens use classes.
- **The play screens are only partly tested.** The shell's own logic is unit-tested, and the browser
  smoke tier (`mise run test:e2e`, `e2e/`) now boots every start URL at desktop and 360px sizes and
  walks Escape, Back and leaving a play screen on the Arc 1 fight and the Arc 2 week. Still by eye:
  the interlude cards (the two-week summary, the quiet week, the epilogue; see #26), the week-over panel,
  and anything that needs a campaign played through (a UI bot would duplicate the sim's balance
  bots). Still open: a DOM test environment (happy-dom or jsdom, set per file with
  `// @vitest-environment`) for unit-level focus and keyboard checks, for example `menu.ts`
  `firstButton` and the skin screen's keys (the browser test for those is #31). The standalone `?mode=` debug screens
  have no game menu, so their Escape and Back are not covered.

### Skin week (after the sim took it over)

- `playCampaign`'s balance bot plays lung skirmishes only, so a skin week has no balance coverage in
  the campaign tests. Covering it needs a policy for how a bot plays skin (the skin bots exist in
  `src/sim/skin/bots.ts`).
- A skin week left mid-game now leaves a `BattleStarted` (with `game: "skin"`) and no
  `BattleEnded` in the session log, as a lung skirmish always has. Anything reading the log should
  expect an unmatched start.
- By eye, not yet seen after this change: a finished skin game's outcome card and Next, and week 2
  offering a different board than week 1 (both covered by sim tests only).

### Life model (after the split)

- `lifePanelModel` has no test for `endLabel` being empty on a standalone week with no battle due (it
  needs a viral-doctor week), nor for `nudge` and `banner.canBook`, which depend on `canBookBanner`.
- Seen by eye after the split: picking an activity (hint, slot targets), placing it, the week-over
  panel with the Lungs/Skin choice, and standalone `?mode=life`. Not seen: tapping a slot first, the
  "Can't do that" hint, the symptom banner and doctor nudge, and later weeks.
- Older plans and specs under `docs/` still name `lifeModel.ts`, which is now split into
  `lifeOdds.ts`, `lifePlan.ts`, `lifeWeek.ts` and `lifeStatus.ts`. They are historical, so they were
  left as written.

### Routing and the history guard (after they left `main.ts`)

- `mount` in `src/app/main.ts` is now only an executor of `planRoute`'s plan, but the executor
  itself (dispose, build the scene root, set the address, hold or clear the run, call the right
  `mountX`) has no unit test. The browser tier covers its outcome: every start URL boots, leaving a
  play screen clears the panel and dock, and Back and Escape behave (`e2e/`). What it does not
  check is the executor's detail: holding or clearing the run, and the address it sets. The startup
  code (`parseStart`, `parseMode` into the first `go`) is covered the same way, by the start URLs.
- No shipped arc is a single-fight arc, so `planRoute`'s single-fight path is tested only with a
  stand-in `arcById`, and `main.ts`'s `arcFight` case without a `part` has never run for real.
- By eye, not yet seen after the routing change: Arc 1 part B and the arc-complete screen, the quiet
  week and summary cards, the epilogue, a reload of each `?mode=` debug URL, and Back from a fight
  and the skin game. (Back from the title is now covered by the browser tier.)

### Outcome card and skin rules (after the narrowing)

- The skin rules text has one named source in `src/app/skinModel.ts`, but only the bursting
  sentence is shared word for word. The goal and move sentences are still worded differently in the
  help dialog, the intro card and the legend, because the work kept every player-facing word as it
  was. Pick one wording for each and collapse the constants.
- Other screens' copy is still inline (the quiet-week and summary cards in `interludeScreen.ts`,
  the menus, the life screen). Moving it into named constants would make the tests match the
  constants, and make a later i18n pass easier.
- `outcomeCardView` is tested, but the overlay that paints it (the compare table, the carry rows
  and the "meaning" box) is DOM code with no test; it is checked by eye.
- Seen by eye: the standalone, campaign-week and Arc 1 Part B (Part A skipped) cards, and the skin
  intro and legend. Not seen: the skin help dialog (it needs a campaign skin week), Part B's
  before-and-now table with real Part A rows (Part A has to be played first), and the cards for an
  all-clear and a contained grade.

### About

We should have an "About" item in the menu that shows a popup and includes
the release version number. This way we can have issues reported against
a particular version.

