# Replayability: staying engaged for weeks

Status: proposal, 2026-11-26. Nothing here is built. Slices and schedule go in `../plans/beta-plan.md` (or a new
plan) once the open questions in section 9 are answered, not in this spec.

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
| Reasons to return | A best-score line. No unlocks, no shared seed, no harder mode. | **Weak** |
| Disease variants | XL and AR are parameters only. | **Weak** |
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
  lever: a player can try the other experience, or a friend's.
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

### 6.2 Hands from slot roles

Replace authored hands (`handFor(week)`) with a seeded draw, one card per **slot role**. A role is a
job a card does in a hand. Drawing one card per role guarantees every hand has the same shape (some
risk, some safety, some fun), so difficulty stays in a predictable band and balance tests cover roles,
not every possible hand.

| Role | Example pool |
| --- | --- |
| Soil or dust hazard | yard, woodworking, crawlspace |
| Water hazard | lake, lagoon, hot tub |
| Travel or seasonal | trip, camping, holiday tree |
| Social, with a medicine risk | sleepover, game night |
| Safe fun | band, soccer |

With about six cards per role, five roles give 6^5 = 7,776 hands from about 30 cards. The role
pools are filtered by profile tags (6.1) and by arc.

- The authored hands for week 1 and week 2 stay available as the tutorial-friendly default for a
  player's first summer. Random draws start on the second summer. (My call; open question 9.3.)
- A hand must pass a **solvability check** at draw time: the goal is reachable by at least one plan
  at or below a risk ceiling. The check reuses the enumeration in `score.enumeration.test.ts`.
- Each role's pool must have comparable value ranges (points, exposure, energy) so one role cannot
  carry or sink a week.

### 6.3 A larger card pool

Variety is what is missing, so the pool has to grow. Target about 24 to 30 cards before the draw ships,
five roles by about five or six cards.

Each card needs: a risky and a smarter version, an exposure source and organism, an icon and colour
(never colour alone), copy that says "disease" and never "character", and a clinical check. The
clinician check is the bottleneck, so cards whose danger is uncertain wait (Salmonella and reptiles,
koji, as already recorded in `week-activities-design.md`).

Cheaper multipliers than raw cards, in order of payoff: events (6.4), arcs (6.6), then the cast. Five
events times 20 cards is more variety than 25 more cards.

### 6.4 Life events (week-phase Option B)

`week-phase-design.md` Option B describes the idea; this spec adopts it as the solvability fix.

One event is drawn per week by seed and shown on the calendar at week start, so it shapes the plan.
Examples: rain on day 2 (outdoor cards lose points), exam review (an evening is taken), a stomach bug
(one energy lost, a dose slip unless the player rests), a night shift (nobody home to remind you).
Missed doses come from events and cards, never from a toggle.

Why it matters here: a memorised best plan stops working. The player has to re-plan around something
they did not choose, which is the closest the life phase gets to tactics.

Events can carry profile tags, but they do not have to. At first a profile changes how often and how
hard events land, not which events exist (see 6.1).

The side-effect morning (push through, skip today, or call the care team) listed as a post-beta
extension in the same doc fits here as the one deliberate-skip event.

### 6.5 Battle variety

Battle variety has to come from content the sim already handles well, within the clinical limits in
section 5. In order of fit:

1. **Maps with real geometry.** Lymph node, liver and skin boards from the pitch. Each should change
   tactics, not only art: different chokepoints, different spread paths. The deferred airway terrain
   belongs here.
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

### 6.7 Reasons to return

Cheap first, bigger second.

- **Shareable seed.** A short code or URL that reproduces a hand and event. "Try my week." Works with
  the slot draw because the seed fully determines it. No server.
- **Daily or weekly seed.** The same seed for everyone that day, local only, no leaderboard. It gives a
  reason to open the game again without a streak that punishes absence.
- **Unlocks that widen options, not power.** Completing an arc could add cards to the pool or a
  profile-specific card. Progress stored locally, never required.
- **Harder modes.** A smaller energy budget, a tougher goal, a stricter clock. Cheap because they are
  parameters.
- **Hidden content.** Rare events and rare-site surprise battles, framed as uncommon (already adopted
  in the pitch).

## 7. Constraints

- Clinical corrections in `fodder.md` win over this document.
- The sim stays pure data and plain JSON; organism names reach the player only through
  `src/sim/organisms.ts`.
- Player-facing text says "disease", not "character". No screen is monochrome. A phase's controls live
  in that phase's area.
- The profile choice reveals which disease a player has, so treat it as health-adjacent: local only,
  never sent anywhere, and never encoded in a shared URL or seed. A shared seed must work for a
  player on any profile, so the profile is applied on the receiving side.
- Sessions stay short. A new week or fight must not make the game longer to play.
- Balance tests must cover roles and profiles, not only the two authored weeks.

## 8. Evidence and its limits

- The bot numbers in section 3 come from simulated players. Bots find solutions a human may not, so
  "solved" means a solution exists and is easy to describe, not that every player finds it.
- Patient testers have played the game, which is why the balance targets (goal 13, careless backup
  rate) exist. More sessions, and sessions on repeat plays, would show how long engagement lasts. That
  is the data this proposal needs most, and it is cheap to gather: ask a tester to play a third and a
  fourth summer once the draw exists.
- No clinician has yet answered the items that gate new cards and arcs.

## 9. Open questions

1. ~~**What does the intake ask?**~~ Settled 2026-11-26: inheritance type only, framed as which
   disease experience to play. No severity or history questions, so no new clinician item.
2. **Does a profile change content, or only parameters?** Settled 2026-11-26: parameters first, plus a
   plain line acknowledging the tailoring. Variant-only content waits until a variant has a difference a
   patient would recognise.
3. **Do the first-summer hands stay authored?** Working assumption: yes, so the tutorial arc and first
   summer stay predictable, and random draws start on the second summer.
4. **How many cards before the draw ships?** Working assumption: about 24, with at least four per role.
5. **What happens to skirmishes?** Working assumption: give them a light objective rather than remove
   them, since "there is always a battle" is a standing decision.
6. **Which arc next?** Working assumption: pick by fewest open clinical items, then by which new map it
   brings.
7. **Is a daily seed welcome to this audience?** It may feel like homework. Ask a tester before
   building it.
8. **Which variants go on the list, and what are their parameters?** Needs a clinician, but only when
   a variant beyond XL and AR is added. Working assumption: ship XL and AR, add rarer variants one at a
   time as parameter guidance arrives, and start with whichever the patient testers ask for.

## 10. Suggested order

Order and dependencies only. Hours and slices belong in the plan.

1. Turn the title-screen picker into a profile (6.1): the same single question, with parameters
   behind each answer and a line acknowledging the tailoring. Tags for cards and events can follow.
2. Role-tag the existing nine cards, build the slot-role draw and the solvability check (6.2). This
   needs no new content and is tuning-neutral for the authored first summer.
3. Grow the card pool toward the section 6.3 target, and ship the shareable seed (6.7) with the draw.
4. Add the life-event deck (6.4).
5. Build the next arc with a new map and objective (6.5, 6.6).
6. Revisit tuning with patient data from repeat plays, then decide on a daily seed and unlocks.
