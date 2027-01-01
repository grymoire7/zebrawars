# Replayability: staying engaged for weeks

Status: partly built (proposal of 2026-11-26). Steps 1 to 3 of section 10 are built: the variant line, the
harder mode, the skin skirmish and the life-event deck. The rest is tracked in GitHub issues: step 4 was settled in
#130 and is built through #144 to #149; step 5 was settled in #131 and is
designed in `class-trip-design.md`; step 6 is in #132. Section 3 describes the game before any of this was built.

## 1. Intent

Fun comes first and learning is subordinate to it. The reason is retention: a player who stays engaged
for weeks absorbs more of what the game teaches than one who plays twice. So replayability is not a
polish item. It is how the learning goal gets met.

"Engaged for weeks" is a high bar. The game today is one summer, two weeks long, with a best-score line
as its only reason to start again. This spec says what is missing and proposes an order for fixing it.

## 2. What a replayable game needs

Five factors, from general game design:

1. **Variety between runs:** different content, different starting conditions, randomness that changes
   decisions (not only outcomes).
2. **Meaningful decisions:** several viable strategies, real trade-offs, consequences that carry forward.
3. **A mastery curve:** easy to learn, hard to master, with failure that feels fair.
4. **Short, clean loops:** a clear result each run and a fast restart.
5. **Reasons to return:** unlocks, goals beyond the first win, social hooks, hidden content.

## 3. Where Zebra Wars stands

| Factor | State | Verdict |
| --- | --- | --- |
| Short loops with a clear result | Two-week summer. Score splits into Choices (luck-free) and Outcome (luck included). Best scores persist in localStorage. | Strong |
| Meaningful decisions | Risky and smarter versions of each card, a 13-point goal that costs some safety, leaky vs sealed in battle. | Good |
| Fair failure | No game over. Choices and luck are shown separately (see the outcomes-not-blame decision). | Good |
| Variety between runs | Hands are authored: week 1 and week 2 are always the same five cards. Seeds change the dice, not the decisions. Nine activities, four organisms, one board. | **Weak** |
| Mastery curve | Smart bot meets the week goal in about 95% of weeks. A smart week is nearly solved. | **Weak** |
| Reasons to return | A best-score line. No unlocks, no harder mode. | **Weak** |
| Disease variants | XL and AR differ by one parameter today (the residual kill chance, `residualByVariant`). Parameters-only is the intended approach (6.1). The gap is that the picker offers two variants and says nothing about being tailored. | **Thin** |
| Content depth | Two arcs ship (one is a single-use tutorial). The pitch lists seven. | **Weak** |

### 3.1 Battle phase

The battle-depth work (doors, arrivals, the clock, missed doses, the medicine roll) fixed the worst
problem in `battle-depth-design.md` section 1. Survey of 300 seeded campaigns, bots only (run with
`npx vitest run src/sim/battleDepth.balance.test.ts --silent=false`; nobody has played this build to
check the feel):

| Fight | Thoughtful bot clears | `engulfAll` (no thought) clears |
| --- | --- | --- |
| Full, after a smart week | 98% | 43% |
| Full, after a risky week | 33% | 12% |
| Skirmish, after a smart week | 98% | 88% |

Full fights now run about 5 turns and mindless play loses them. What is still thin:

- **Most fights a smart player sees are skirmishes** (435 skirmishes to 165 full battles in the smart
  bot's campaigns), and mindless play clears 88% of them in about 3 turns.
- **Full fights after a smart week are solved at the policy level.** Life choices decide the result,
  which is intended (skill moves the result within the range prep sets), but it leaves a low skill
  ceiling for a player on their fifth summer.
- **The verb set is small.** Move, engulf, wall off, spend a charge, with three identical swarms on
  one lung board.
- **One objective.** Every fight is "clear the board".
- **One board.** The pitch plans lymph node, liver and skin maps; none exist. Airway terrain and the
  lung cue are deferred until after the demo.

## 4. Goals

- A player who has finished one summer has a reason to start another, and a reason to do it again the
  week after.
- Two runs of the same arc differ in which decisions the player faces, not only in which dice land.
- A smart week stays a real puzzle after the fifth play.
- A player can pick their own variant, including a less common one, and knows the game was adjusted
  for it (see 6.1).
- Every new piece is data: easy to add, easy to correct when a clinician answers.

## 5. Non-goals

- No curative therapies as gameplay (unchanged, `fodder.md`).
- No unit types that make some immune cells look unaffected, no macrophage or monocyte allies, no
  interferon-gamma, viruses stay background (unchanged clinical corrections).
- No accounts, no server, no cloud save. Anything stored stays in the player's browser.
- No penalty loops. Retention comes from interest, not from streaks that punish missing a day.
- Nothing that shifts blame onto the player for an infection.

## 6. Design

### 6.1 Choosing a disease experience

Today XL and AR are picked on the title screen and differ in parameters only. Proposal: keep that one
question (which variant) and grow it into a list. The question is not a patient history. It asks which
disease experience the player wants to play, and the game adjusts its parameters for that choice.

- **One question, for now.** The existing title-screen picker, reworded if needed as "which would you
  like to play?". We do not ask about severity, past infections or prophylaxis. Most players are
  young and have too little history for those to mean anything, and the game is not collecting a
  history. No new clinician item is needed for the question itself.
- **The list includes variants that get less attention.** The point is that a player with a rarer
  variant finds theirs on the list and knows the game was tuned for them. A new variant needs a
  clinician's guidance on its parameters (open question 9.8), not a new kind of content.
- **The choice is a profile**, and a profile is data: parameter overrides (exposure weights, residual
  kill chance, flare timers) first. Tags that select cards and events, and which arcs and maps apply,
  are available later if a variant earns content of its own.
- **It is stored in localStorage only**, and the player can change it any time. That is also a replay
  lever: a player can try another variant's experience.
- **A disease module becomes** parameters plus a tagged pool of cards, events and arcs. That is the
  shape a SCID game with many more variants would need, so build it this way once and reuse it. With
  more variants the picker grows to a short list, not a questionnaire.

**What "feeling seen" means here.** The main difference between variants is how severe the disease
tends to be, which shows up as parameters, not as content a player would recognise as theirs. So the
recognition comes from the choice itself: finding your variant on the list and being told the game
was adjusted for it. We do not invent variant-only cards or events to make a difference visible.

One cheap addition keeps that promise honest. When a variant is picked, show one plain line on the
picker or the arc intro that acknowledges the tailoring, for example "Game settings have been
adjusted for this variant." It says only that the game was tailored to the experience the player
chose. It does not say what changed, and it never says one variant has it harder or easier than
another, which would be a clinical claim and a bold one. The same line works for every variant, so it
needs no per-variant copy and no clinical check.

Later option, not now: residual oxidase activity predicts severity better than inheritance pattern
(`pitch-4.md`, Research findings), so an optional "mild or severe" choice could one day sit beside the
inheritance picker. It would need a clinician and a reason a young player could answer. Out of scope
here.

### 6.2 Hands drawn from a list of fair hands

Settled 2026-12-31 in #130. This replaces an earlier proposal to draw one activity per role from a pool of
24 to 30. Measuring every hand the nine existing activities can make (126) showed that the draw does not
need a bigger pool first, and that fairness has to be checked per hand anyway, which leaves roles with
nothing to do.

**What makes a hand fair.** Risk is the chance of at least one exposure from a plan's activities.

| Rule | Week 1 | Week 2 |
| --- | --- | --- |
| No event: smarter versions alone reach at most 12 points | at 5 energy | at 6 energy |
| No event: some plan reaches the goal of 13 at 40% risk or less | at 5 energy | at 6 energy |
| No event and every event: some plan reaches 13, at any risk | at 5 and 4 energy | at 6 and 5 energy |
| At most three activities that bring Aspergillus | yes | yes |
| The trip | never | allowed |

- Today's pool gives 17 fair hands for week 1 and 27 for week 2, and both authored hands are among them.
  The risk ceiling sits above the authored hands' safest winning plans (35% and 23%).
- Most unfair hands are too easy, not impossible: with no event, every hand can reach 13, but the smarter
  versions alone reach it in 55 of 126 hands at 5 energy and 92 at 6.
- 4 energy in week 1 is the harder summer. A week 2 that starts at 4 or less can still be unwinnable
  under some events, as the authored one is.
- The trip leaves the country, so it belongs to the last week only.

**The draw.**

- A hand is a pure function of the seed and the week. Energy, variant, difficulty, battle results and past
  play never change it. It has its own salted stream, so no existing dice move.
- Seed 1 keeps the authored hands, and a player's first summer is seed 1. Once the browser holds a finished
  Arc 2 score, a start from the arc picker uses a random seed.
- Week 2 repeats at most two activities from week 1 (180 different summers from nine activities), and at
  most one once the pool reaches fifteen.
- The lists are generated offline and committed as data, so the browser never searches. A test fails when
  they no longer match the rules.
- A hand that spoils the balance goes on a short "left out" list with a reason. Existing activities keep
  their numbers, because changing them would change the first summer.

A held summer needs no migration: a save from another version of the game is already dropped.

### 6.3 A larger activity pool

New activities follow the draw in two batches, from nine to fifteen, and then stop until players have said
what they think. They lean away from Aspergillus, which four of the nine already bring.

| Activity | Smarter version | Germ |
| --- | --- | --- |
| Pool party at a friend's house (never a public pool) | none | Streptococcus |
| Drive-in movie | none | Streptococcus |
| Outdoor concert, runs late | leave before the encore | Streptococcus |
| Catching minnows at the pond | watch from the dock | Streptococcus and Staphylococcus aureus |
| Hayride at the county fair | rides and food, no hay | Aspergillus |
| Potting herbs with Grandma | pick and cook them instead | Aspergillus |

**The clinical gate.** An activity can go ahead on a working assumption when its hazard is in the published
guidance in `clinician-research-notes.md`, or when it is a low-risk social activity like band practice.
Scuba, live trees, reptiles, amphibians and koji wait for a clinician: the CDC advises against reptiles and
amphibians, but their germ, Salmonella, is not in the game. Caves stay with the camping arc.

Each activity needs points, energy and odds tuned against 6.2, an icon and a colour (never colour alone),
and copy that says "disease" and never "character".

Cheaper multipliers than more activities, in order of payoff: events (6.4), arcs (6.6), then the cast.

### 6.4 Life events (week-phase Option B)

`week-phase-design.md` Option B describes the idea; this spec adopts it as the solvability fix.

One event is drawn per week by seed and shown on the calendar at week start, so it shapes the plan.
Examples: rain on day 2 (outdoor cards lose points), exam review (an evening is taken), a stomach bug
(one energy lost, a dose slip unless the player rests), a hectic night at home (the usual dose
reminder gets missed). Event copy never implies anyone's fault. Missed doses come from events and
cards, never from a toggle.

Why it matters here: a memorised best plan stops working. The player has to re-plan around something
they did not choose, which is the closest the life phase gets to tactics.

Events can carry profile tags, but they do not have to. At first a profile changes how often and how
hard events land, not which events exist (see 6.1).

The side-effect morning (push through, skip today, or call the care team) listed as a post-beta
extension in the same doc fits here as the one deliberate-skip event. "Skip today" is the only place
the game lets a player choose to miss a dose, so it needs no-blame copy and an explicit decision
against `fodder.md` before it is built.

Events and the fairness rules (6.2) interact, because an event moves the points a hand can earn. The
offline enumeration has to cover hands with events, which is a reason to build events before the
draw.

The event deck's balance does not use an adaptive bot's goal rate, which stays near 95% by
solvability. It uses solvability, how many events break a memorised plan (at least one in week 1, at
least two in week 2; the fixed week-1 shape also needs one) and the risky bot's goal rate. The count
is per event, so it does not move with how often each event is drawn. The fairness rules (6.2) do not
use the adaptive rate either.

### 6.5 Battle variety

Battle variety has to come from content the sim already handles well, within the clinical limits in
section 5. In order of fit:

1. **Boards with real geometry.** Each should change tactics, not only art. The skin board is built, as
   its own game. Next is the lymph node, with a channel that carries germs toward an exit
   (`class-trip-design.md` section 4); a liver board with walls is the fallback. The deferred airway
   terrain belongs here.
2. **Pathogens that behave differently.** Today the difference is size plus leaky vs sealed. Candidates
   (all need a clinical story): one that spreads along edges, one that stays hidden until it grows.
3. **Objectives beyond "clear the board".** Contain it before it reaches a marked tile, finish inside a
   shorter clock, keep a reservoir site from flaring.
4. **Tools unlocked by arc.** Each arc introduces at most one tactic, as the pitch says.
5. **Fewer trivial fights.** If skirmishes remain 70% of what a smart player sees, give them a reason
   to exist (a one-line objective or a different board) or make them rarer. Open question 9.5.

### 6.6 Arcs as the replay story

The pitch lists arcs 3 to 7 (summer, trip, camping, holidays, gut flare). Only the summer exists. A new
arc is the one build that delivers a new card pool, a new map and a new objective together, so it is
the best single investment for variety, and it forces the engine to generalise beyond one sample.

Cost: each arc needs clinician answers for its hazards (camping and holidays raise several open
items). The next arc should be chosen partly by which has the fewest open clinical questions.

Settled 2027-01-01 in #131: the next arc is the class trip (`class-trip-design.md`). Camping follows it. The
holidays and the gut flare wait for a clinician.

### 6.7 Reasons to return

Cheap first, bigger second.

- **Daily or weekly seed.** The same seed for everyone that day, local only, no leaderboard. It gives a
  reason to open the game again without a streak that punishes absence.
- **Unlocks that widen options, not power.** Completing an arc could add cards to the pool. Progress
  is stored locally and is never required to play. Today nothing carries between summers, so this is
  also the only thing that gives a second summer any memory of the first.
- **Harder modes.** A smaller energy budget, a tougher goal, a stricter clock. Cheap because they are
  parameters. Built in plan 3 as one parameter set on the summer arc: week 1 starts with 1 less
  energy (4, not 5) and the full fight lasts 1 turn fewer (5, not 6; skirmishes keep 4). A tougher
  goal was ruled out: a goal of 14 leaves week 2 with no winning plan under three of the four events.
  A third lever, less energy recovered between weeks, was tried and dropped: it left 46% of week 2s
  identical to standard and made 3.7% unwinnable under three events. In 289 of 300 harder week 2s
  energy still starts at the cap of 6, so the mode changes week 1's energy, the fight clock, and
  week 2 only through what the fights carry over. The thoughtful bot clears about 72% of full fights
  (standard 96%). It is a third picker item with its own best scores.
- **Hidden content.** Rare events and rare-site surprise battles, framed as uncommon (already adopted
  in the pitch).

**No seed code.** Nobody has asked to share a week, and `?seed=` already covers demos, debugging and issue
reports, so a shareable code is not planned (#130).

**One high score.** Each arc keeps one high score per variant and difficulty, whatever hands were dealt, as
arcade games do. Players never see seeds.

## 7. Constraints

- Clinical corrections in `fodder.md` win over this document.
- The sim stays pure data and plain JSON; organism names reach the player only through
  `src/sim/organisms.ts`.
- Player-facing text says "disease", not "character". No screen is monochrome. A phase's controls live
  in that phase's area.
- The profile choice reveals which disease a player has, and X-linked also implies sex and family
  genetics, so treat it as health-adjacent: local only, never sent anywhere, never encoded in a shared
  URL or seed, and never shown on a screen meant for sharing. A shared seed must work for a player on
  any profile, so the profile is applied on the receiving side. The existing `?variant=` parameter,
  which campaign mode writes into the URL (`src/app/main.ts`), is a debug lever and must not become
  the shared form.
- Sessions stay short. A new week or fight must not make the game longer to play.
- Balance tests must cover drawn summers and profiles, not only the two authored weeks.

## 8. Evidence and its limits

- The bot numbers in section 3 come from simulated players. Bots find solutions a human may not, so
  "solved" means a solution exists and is easy to describe, not that every player finds it.
- Two patient testers, one adult and one juvenile, have played the game, and their play informed the
  difficulty work. The structured patient session in the beta plan (B9) is still pending. Neither
  tester has played enough repeat summers to show how long engagement lasts. That is the data this
  proposal needs most, and it is cheap to gather: ask each tester to play a third and a fourth summer
  once the draw exists. The juvenile tester's repeat plays count most, since the audience is 13 and up.
- There is no measure of "weeks" today. `sessionLog` is local only and there is no server (section 5),
  so engagement can only be observed by asking testers and by looking at their local logs with their
  consent. Decide how before claiming the goal is met (open question 9.12).
- No clinician has yet answered the items that gate new cards and arcs.

## 9. Open questions

1. ~~**What does the intake ask?**~~ Settled 2026-11-26: inheritance type only, framed as which
   disease experience to play. No severity or history questions, so no new clinician item.
2. **Does a profile change content, or only parameters?** Settled 2026-11-26: parameters first, plus a
   plain line acknowledging the tailoring. Variant-only content waits until a variant has a difference a
   patient would recognise.
3. ~~**Do the first-summer hands stay authored?**~~ Settled 2026-12-31: yes, as seed 1 (6.2).
4. ~~**How many cards before the draw ships?**~~ Settled 2026-12-31: the draw ships with the nine, then the
   pool grows to fifteen (6.3).
5. **What happens to skirmishes?** Working assumption: give them a light objective rather than remove
   them, since "there is always a battle" is a standing decision.
6. ~~**Which arc next?**~~ Settled 2027-01-01: the class trip (6.6).
7. **Is a daily seed welcome to this audience?** It may feel like homework. Ask a tester before
   building it.
8. **Which variants go on the list, and what are their parameters?** Needs a clinician, but only when
   a variant beyond XL and AR is added. Working assumption: ship XL and AR, add rarer variants one at a
   time as parameter guidance arrives, and start with whichever the patient testers ask for. The AR
   value in `residualByVariant` is itself a working assumption, and the delivered clinician brief
   already asks about it (2.1b). The brief is closed to new items while it awaits a response, so
   anything new here waits for the next contact with a clinician.
9. ~~**What are the hand-band thresholds?**~~ Settled 2026-12-31: see the table in 6.2.
10. ~~**How do existing best scores migrate?**~~ Settled 2026-12-31: the highest becomes the arc's one high
    score (6.7).
11. ~~**Does the draw replace week 1 and week 2 for new players?**~~ Settled 2026-12-31: no (6.2).
12. **How is engagement over weeks observed?** Working assumption: ask the two testers to keep
    playing and to share their local session log if they are willing. No analytics (section 5).

## 10. Suggested order

Order and dependencies only. Hours and slices belong in the plan.

0. Run the patient session (B9), and ask the two testers whether they would keep playing and what
   would bring them back, and whether anyone would want to replay a week with family or a clinician.
   It has no build dependency and tells us which of the steps below matter.
1. Turn the title-screen picker into a profile (6.1): the same single question, with parameters
   behind each answer and a line acknowledging the tailoring. Small, and it does nothing for
   retention by itself.
2. Cheap levers for the battle and for return visits: a light objective for skirmishes (6.5, 9.5)
   and one harder mode as a parameter set (6.7).
   - 2a, the harder mode: built (less energy in week 1, a one-turn shorter full fight; the
     week-2 recovery lever was dropped).
   - 2b, the skirmish objective: built as the skin skirmish, offered in the campaign on skirmish
     weeks; see `docs/specs/skin-skirmish-design.md`.
3. Add the life-event deck (6.4): built. It works with the authored hands, it is the fix for the easy week
   that the beta plan already names, and the later hand enumeration needs it in place.
4. Draw each week's hand from the list of fair hands, then grow the pool to fifteen (6.2, 6.3): #144 to
   #149. The draw comes first, reversing this section's earlier order.
5. Build the class trip, starting with the spike that tests its channel (`class-trip-design.md` section 5).
6. Revisit tuning with patient data from repeat plays, then decide on a daily seed and unlocks.
