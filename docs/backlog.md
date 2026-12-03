# Backlog

Known follow-ups that no plan owns yet. When one is picked up, move it into a plan and delete it
here. When a review defers a minor, either fix it in the same change or add it here, with where it
came from.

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
- **The skin screen's keyboard handling has no test.** Tab, Enter, Space and Escape live in the
  screen (not unit-testable without a DOM); the pure parts (`cycleTile`, `tileAt`) are tested.

### Needs a real device or a DOM test setup

- Look at the narrow phone layout (about 360px) with an event on: banner, blocked cell, calendar.
- See the stomach bug's day-2 energy line and the energy readout on screen.
- Click the blocked family-dinner cell and confirm it does nothing and reads "taken by".
- The event banner's show and hide and the blocked cell's look are drawn but untested; there is no
  DOM test environment. Add one (happy-dom) if more of the life screen needs tests.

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
- Task 1: the recovery test checks only the preview (`nextCycle` reads `carryPreview`).
- Task 1: no clamp or comment for large `startEnergyLess` deltas.
- Task 3: the default `listBest` path in `bestsText` is untested (needs a localStorage stub).
- Task 3: no test of the 50-entry cap with mixed difficulties.
- Task 4: the `HARDER_LINE` test asserts the literal draft string.
- Task 4: no test that the two screens call `restartRequest`.
- Task 5: the standard item's full byte-identity is not asserted on a populated list.

## Skin skirmish (from plan 1)

### Needs a decision or new evidence

Balance (measured in `skin.balance.test.ts`, 100 games per cell, not asserted):

- A random player's pooled win rate against the easiest tier (claim) is 48%, close to the 50%
  line. On `scatter` a random-move player beats every tier (64% vs claim, 54% vs press, 65% vs
  ullage), and on `inner-corners` random play beats claim (69%) and press (51%). On those two
  boards the board, through first-mover advantage, decides the result more than the tier does.
  Flag for Tracy's curation: drop, rework or accept `scatter` and `inner-corners`.
- The first mover wins ullage against ullage 74% on `scatter` and 75% on `inner-corners`; `plus`
  leans the other way (38%). Curation: these boards may be too lopsided.
- Length: a game takes a median of about 44 moves in total (about 22 turns each), max 52, far
  longer than the lung skirmish's ~3 turns. Spec open question 4; a cap is the remedy if testers
  agree.
- **Six boards ship, against the spec's target of 12 to 16.** Tracy supplies more. The Infection!
  file has no more distinct 5x5 boards: Sparkle is `columns`, The Cross is `plus`.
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
  (`skinTissueLost`: 0 cleared, 7 loose) so it scores alike. The session log's `tissueLost` and the
  campaign summary's tissue total carry that number, tagged `game: "skin"` in the log; read it as
  a stand-in, not a measurement. Re-measure the medians if lung skirmish balance changes.
- **A skirmish's session-log `result` is now `cleared` or `loose`.** A lung skirmish used to log
  `contained` or `neededBackup`, and a lost skin skirmish `contained`. Check nothing outside the repo
  (a facilitator sheet, say) reads the old values.
- **`OutcomeOverlay.show` still takes six arguments** for full battles and arc cards, and
  branches on `arcEnd` and `arcCard`. The skirmish card now has its own entry (`showSkirmish`);
  narrowing `show` is the review's candidate 6.
- **The skin game's help card text (`SKIN_HELP`) is a draft**, written by an implementer, not Tracy.
- **The outcome overlay's `window` keydown listener is never removed** (the lung battle has the
  same leak; harmless, it only touches detached nodes). An abort signal or `dispose()` would close it.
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
- `src/ui/menu.ts`: no test for the `firstButton` focus change (no DOM test environment). The
  unused `MenuModel.body` and `MenuModel.tight` options and `.zs-tight` were removed.
- `src/app/skinScreen.ts`: the legend colour `#173e57` is a literal copy of the
  `#dock [role="status"]` rule in `index.html`; a shared token would stop them drifting.
- After Start the focus lands on the body and nothing is announced; a screen-reader cue is a
  possible improvement.
- The `screenKindFor` "skin" case test is weak; the exhaustive switch already forces the case.
- `stepFrames` in `src/app/skinModel.ts` rebuilds the placed tile, repeating the placement in
  `src/sim/skin/rules.ts`; consider having `SkinStep` carry an `afterPlace` snapshot so the two
  cannot drift.
- Reduced motion (`calm()` in `src/app/skinScreen.ts`) skips the pop animation but keeps the
  250 ms per wave, so a long chain still takes several seconds; shorten `WAVE_MS` under `calm()`.
- Balance test: the ullage/ullage mirror run duplicates the (ullage, ullage) cell, and the moves
  columns pool random-player and ullage-player games.

- **The interlude cards (the two-week summary, the quiet week, the epilogue) are a wall of text.**
  Their buttons sit below the fold, and it is not obvious that the card scrolls, so players try Escape
  to dismiss what looks like a message with no options. Escape now does nothing on these cards (it
  used to open the menu over them, which was surprising). Redesign them so the actions are visible
  without scrolling and the summary reads at a glance.

### Play screens (drift left after the screen shell)

- Battle's Escape else-branch calls `controller.select(null)` on every result that is not
  `openMenu`, even with the outcome card up. Harmless, but it is a reaction the shell cannot name.
- The skin menu can open before Start (Escape or the menu button on the intro card).
- The interlude passes a help `seenKey` it never uses, because it never calls `showFirstTime`.
- `skinScreen` builds DOM with inline CSS strings (`style.cssText`); the other screens use classes.
- **The play screens have no tests.** The shell's own logic is unit-tested, and the pure Escape and
  Back rules were already, but nothing covers how each screen wires them. Two kinds of tooling are
  missing: a DOM test environment (happy-dom or jsdom) for the menu, Escape, Back and dispose
  wiring; and a headless browser (for example Playwright) for flows that need WebGL, a real board
  and a campaign played through. Until then these screens are checked by eye. The shell already
  lets a screen's lifetime (timers, listeners, panel clearing, dispose order) be tested without
  either, since it takes the environment as an argument.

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

- `pickCard` exists in both `src/app/lifeScreen.ts` (for the status strip) and
  `src/app/lifePanelModel.ts` (for the hint and the Exposure preview). Share one helper.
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
  `mountX`) has no test; it is checked by eye. A DOM test environment (see the play-screens item
  above) would cover it. The startup code (`parseStart`, `parseMode` into the first `go`) is the
  same: untested wiring.
- Browser Back twice from a campaign week: the first Back opens the menu, the second tried to
  leave the page (the "Leave site?" warning for the held summer) instead of closing the menu. It
  behaves the same on `main` before this work, so it predates it. The likely cause is Chrome
  skipping history entries pushed without a click, which the guard's re-push after each Back is;
  not confirmed. Worth a look in a real browser, and on the Android back gesture.
- No shipped arc is a single-fight arc, so `planRoute`'s single-fight path is tested only with a
  stand-in `arcById`, and `main.ts`'s `arcFight` case without a `part` has never run for real.
- By eye, not yet seen after the routing change: Arc 1 part B and the arc-complete screen, the quiet
  week and summary cards, the epilogue, a reload of each `?mode=` debug URL, and Back from the
  title, a fight and the skin game.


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

## Glossary alignment (from the GLOSSARY.md sessions)

Code and docs that still use a word the glossary avoids. Align the code with the glossary term, then
delete the item.

- **character to disease.** `changeCharacter` (menu item id) in `src/app/gameMenuModel.ts`,
  `gameMenu.ts`, `screenShell.ts`, `battleScreen.ts`, `interludeScreen.ts`, `skinScreen.ts` and
  `lifeScreen.ts`; "per-character" in comments and docs in `src/app/arcs.ts`, `src/sim/types.ts`,
  `campaign.ts`, `params.ts` and `life/loadout.ts`. The player-facing label already reads "Change
  disease". The `arcs.ts` comment says "form of CGD": say "disease variant".
- **pathogen to germ.** About 43 files use `pathogen` for what the glossary calls a germ: `src/sim`
  (`pathogens.ts`, `battle/`, `life/`), `src/render` (`pathogenView.ts`, `telegraphView.ts`),
  `src/app` and `src/ui`. Includes `PathogenKindId`, `PATHOGEN_KINDS` and the `organisms.ts` name
  layer (`organism` is also avoided). `PathogenForm` (round, rod, mold) is a germ's shape: rename it
  so it cannot be mistaken for the avoided "form" of a disease variant. `organisms.test.ts` forbids
  "pathogen" in player-facing string literals; keep it passing through the rename.
- **phase.** The glossary defines only "life phase". Rename the playback `Phase` type
  (`move`, `engulf`, `pathogen`, `tick`) in `src/render/playback.ts` and the `Phase` function type
  in `src/sim/battle/resolve.ts`, for example to `ResolveStep`. Bare "phase" should not mean either.
- **Unchecked words.** `round` never appears as a game term in `src/`. The shape uses ("round dots")
  are fine.
- **arc and campaign.** `help.ts` (the "An arc" entry, around line 76) says "an arc has one or more
  weeks to play", which is wrong for Arc 1, a single fight. Reword it so only Arc 2's campaign has
  weeks. In `src/app/arcs.ts`, `ArcPlay` kind `"campaign"` already matches the glossary.
- **time slot.** `src/app/lifeStatus.ts:95` calls the first slot "morning"; the glossary name is
  "daytime". Player-facing "slot" on its own ("the next free slot", in `help.ts` and the doctor
  banner text) should read "time slot". The code identifier `slot` can stay.
- **activity and rest.** The glossary treats a rest as an activity, and the player sees it as one (a
  "Rest" activity card). The code models it as an empty slot plus a `"rest"` pick id:
  `pending.activity as HandCardId | "rest" | null` in `src/app/lifeScreen.ts:100` and
  `src/app/lifePanelModel.ts:66`, and `HandCardId` in `src/sim/life/types.ts:29` has no rest.
  Consider making rest a real activity in the life model. Separately, `card` for an activity
  (`HandCardId`, `cardDef`, `cardStyle.ts`) is internal; `lifePanelModel.ts:74` treats the doctor as
  "not an activity", which the glossary now contradicts.
- **doctor visit.** The player-facing "Book the doctor" button and banner can stay. Rename "doctor
  card" in comments and the life panel model (`doctor` in `src/ui/lifePanel.ts:36`, "doctor card" in
  `src/app/lifeWeek.ts:151`) to doctor visit or activity card where it is prose.
- **outcome, summary and Reflect.** Consider re-titling the end-of-campaign summary (at least in
  player-facing text) as "Reflect", to match the Plan, Battle, Reflect tagline; the screen is
  `mode: "summary"` in `src/app/screen.ts`, built in `summaryModel.ts` and `interludeScreen.ts`. The
  `help.ts:77` entry says the player will "see a summary of how things went" each week, and
  `docs/specs/clinician-brief-nih.md:57` says "the week summary"; each week's outcome card is what
  the player sees after a battle, and the only summary is the one at the end. Reword both. Also
  rename the `outcome.ts` "outcome card" prose and `weekOutcome` (`src/sim/score.ts:161`, a score,
  not an outcome) when the scoring cluster is done. `tutorialModel.ts:149` mentions a "grade letter"
  that does not exist.
- **grade `loose` to `notCleared`.** The skirmish grade `"cleared" | "loose"` becomes
  `"cleared" | "notCleared"`; titles stay "All quiet" and "Still stirring". Locations: `src/sim/skirmish.ts`
  (12-35), `src/sim/battle/outcome.ts:104`, `src/sim/campaign.ts` (337, 564, 583), `src/sim/validate.ts:219`,
  `src/sim/sessionLog.ts:121`, `src/sim/params.ts` (`energy.loose`, `skinTissueLost.loose`,
  `skirmish.loose`), `src/app/run.ts:94`, `src/app/skinScreen.ts:210`, `src/app/interludeScreen.ts`
  (152, 164), `src/app/campaignModel.ts:311` and `src/ui/outcome.ts:87`. Check whether saved runs or
  session logs store `"loose"` before renaming. The prose "loose germs" can stay.
- **weekOutcome to weekOutcomeScore.** `weekOutcome()` (`src/sim/score.ts:161`) returns the Outcome
  score, not an outcome; also `OutcomeParts`, `WeekScore.outcome`, `CampaignScore.outcome` and the
  "Outcome" labels in `src/app/summaryModel.ts`, `arcModel.ts:64` and `battleModel.ts`. Player-facing
  "Choices" and "Outcome" may stay inside a block already labelled as a score. The HUD and life-panel
  "Score" cells show only the Choices score so far ("Outcome next"): label them accordingly.
- **points to living points.** Bare "points" means living points in `src/app/lifeWeek.ts:272-274`
  (card face "+4 points, -2 energy, +40 score"), `lifeStatus.ts`, `summaryModel.ts:116`
  ("N of T points") and `campaignModel.ts:344`, but means score in `src/app/arcModel.ts:64`
  ("N points (Choices ..., Outcome ...)"): say "score" there, and "living points" for the rest.
- **goal to battle aim (battle sense).** `src/ui/help.ts:27` ("Your goal" for clearing the board) and
  `src/app/skinModel.ts:147` (`SKIN_HELP_GOAL_LABEL`) use "goal" for the battle aim. The player-facing
  label may stay; rename the identifier. `--zw-goal` / `color: "goal"` (`battleModel.ts:114`,
  `lifeStatus.ts:64,147`, `arcModel.ts:269`, `palette.ts`) is a colour token shared by both senses:
  check which it means before renaming.
- **skinTissueLost is a stand-in.** `PARAMS.campaign.skirmish.skinTissueLost` (`src/sim/params.ts:516`),
  used in `src/sim/skirmish.ts` (14-45) and `validate.ts:223`, is not skin tissue health: the skin
  skirmish has none, so the figure only lets it score like a lung skirmish. Name it as a stand-in.
- **carry wording.** "Carrying forward" (the reservoir rows), "carried-over spot" and "still carried by a
  swarm" are all used for different things in `src/ui/outcome.ts` (111, 156, 205-212, 344),
  `src/app/campaignModel.ts` (218, 225, 337) and `interludeScreen.ts` (130-168). The glossary term for
  a reservoir carried into later weeks is Reservoir; energy is "the energy you start next week with".
  The `PARAMS.campaign.carry` group and `carryPreview` (`outcomeExtra.ts`, `interludeScreen.ts`) name
  reservoirs and energy together: split or rename. The swarm "load" sense goes with the battle cluster.
- **landed to exposure.** "Landed", "came home" and "brought in" all mean "was exposed". Player-facing:
  `src/ui/help.ts:113` ("If something landed"), `src/ui/lifePanel.ts:632-635` ("What landed", "No
  exposures landed."), `src/app/lifeWeek.ts:90` ("Exposure to X landed") and `:249` ("Nothing big
  landed"), `src/app/summaryModel.ts:50-51` ("something came home"). Identifiers: `landed` in
  `src/sim/life/types.ts` (`ExposureRoll.landed`, `LandedExposure`), `lifeWeek.ts`, `lifeOdds.ts:145`,
  `lifePanel.ts:74`, `summaryModel.ts`, `outcomeExtra.ts` and `src/sim/sessionLog.ts:85,257`
  (check whether saved session logs store `landed` before renaming). Comments in `src/sim/skirmish.ts:4`,
  `campaign.ts` (51, 59, 151) and `types.ts:179`.
- **medication level and aura.** The medication level is also called a "medication shield" in
  `src/app/lifeScreen.ts:192`, a "Medication meter" in `src/ui/help.ts:97` and `lifePanel.ts`, and
  "meds" or "medicine" in `src/app/arcs.ts` (86, 121), `src/sim/params.ts` (the `meds` group and
  comments), `src/sim/score.ts` (`meds`, the "routine kept" part) and `src/app/lifeOdds.ts:189`
  (`medDosesKept`). "Aura" for the battle glow (`types.ts:153`, `PARAMS.meds.auraStallChance`) matches
  the glossary. The player-facing "Medication" label can stay; fix the "shield" wording.
- **dose and charge.** The battle HUD calls a charge a "dose": "Dose set: ...", "Clear the dose" and the
  "Dose" label (`src/ui/hud.ts` 531-641), "Take it back" copy in `help.ts:50`, and "the antibacterial
  dose kills it first" (`src/app/info.ts:115`). Say "charge". In code, `support` means charge:
  `SupportOrder`, `SupportUsed`, `SupportEvent`, `src/sim/battle/support.ts`, `controller.ts:83`,
  `battleModel.ts`, `playback.ts`, `orderView.ts`; rename to charge (`ChargeKind` and `MedCharges`
  already match). Check `docs/specs/battle-depth-design.md` for "support".
- **pills to meds.** Patient medicine may not be a pill, so everyday wording moves from "pills" to
  "meds" (or "medication"). Player-facing: `src/ui/help.ts` (97, 101), `src/app/lifeWeek.ts` (54, 96),
  `lifeStatus.ts` (96-100), `lifePlan.ts` (261-262), `src/sim/life/calendar.ts:371`, `cards.ts`
  (73, 82, 91, 92), `events.ts` (40, 49, 50) and `preview.ts` (58, 63). The same word is in comments
  (`params.ts`, `calendar.ts`, `types.ts`, `score.ts`, `campaignBots.ts`) and in `docs/specs`
  (`week-phase-design.md`, `b1a-design.md`, `week-activities-design.md`, `pitch-4.md`). The
  "pill" shapes in `render/` (`fxView.ts`, `playbackView.ts`, `launch.ts`) and the "pill" UI badge
  sense are a different word and can stay; the thrown capsule there is Zoreo's attack, not a dose.
- **flare to turns active.** A reservoir that stops hiding is "flared", but the glossary keeps "flare" for
  the temporary worsening in Aftermath. Rename `flared`, `ReservoirFlared`, `flareChance` and
  `PARAMS.life.carry.flare` (`src/sim/life/types.ts` 95-96 and 263-264, `body.ts` 114-118,
  `calendar.ts` 481-618 and 696-703, `loadout.ts` 143-194, `preview.ts` 82-119, `params.ts`
  478-481 and 527) to `active` wording. Player-facing: "Something left over flared up"
  (`src/app/campaignModel.ts:255`), "flared up this week" (`:226`) and the "Your symptoms are spiking:
  something is flaring up" beat (`:69-71`; a symptom does not spike, the reservoir turned active).
  The `Aftermath` kind `"flareUp"` and "A spot flares up" (`campaignModel.ts:78`) match the glossary
  and stay. Also fix the `loadout.ts:189` comment: "an active infection" is fine in a comment.
- **hidden germ.** The same thing is a "hidden token" (`hiddenTokens` in `src/sim/campaign.ts` 148, 288,
  325; `hidden` in `src/sim/types.ts:60` and `battle/`), a "hidden spot" (`src/app/campaignModel.ts:55`),
  a "carried-over spot" (`campaignModel.ts:218`) and "hidden, not yet found" (`src/ui/outcome.ts:214`).
  Say hidden germ in player-facing text; "spot" clashes with the sore-spot symptom. The `hidden` flag
  and `source: "hidden"` (`types.ts:223`) can stay as identifiers.
- **checked to doctor visited.** The doctor-visit part of the Choices score is "checked", which does not
  say what it rewards. Rename `checked` in `src/sim/score.ts` (22, 112-121, 154-156), `PARAMS`
  (`checked: { early: 20, late: 10 }`, `src/sim/params.ts:554`) and the "checked" label in
  `src/app/summaryModel.ts:63`; grep for any other score block or test that prints it.
