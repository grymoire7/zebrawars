# Zebra Wars

A game that teaches how an immune system fights a disease over a run of weeks. The player plans each week, then plays a small or full battle against the germs they were exposed to.

## Language

These terms apply in code and schemas as well as in player-facing text: name identifiers and fields after them, and keep clear of what an entry says to avoid. Reasonable exceptions are fine, such as a bare word in code that can only mean one thing where it is used. Some entries note the exceptions they already allow.

**Week**:
One cycle of the campaign: a life phase, then a battle (full or a skirmish), then an outcome.
_Avoid_: turn (a turn is one move inside a battle), round

**Full battle**:
The large lung battle a week ends in when the player was exposed to something serious.
_Avoid_: big fight

**Skirmish**:
The small battle a week ends in when there was no serious exposure. It comes in two games, the lung skirmish and the skin skirmish.
_Avoid_: mini-battle

**Lung skirmish**:
A skirmish played on the lung board, with a battle state behind it. It is the full battle scaled down for length and difficulty: the same rules, with smaller settings (docs/adr/0001).

**Battle settings**:
One battle kind's values for the rules both kinds share: turns, threats, arrivals, the digest turn, missed-dose growth, whether reservoirs and the doctor visit reach the board, energy by grade, move range, and #87's rules (vessels, germ placement, big germ size, fight heat), the same in both kinds. The full battle and the lung skirmish each have one set (`PARAMS.battle`). A battle carries the settings it was built with, and the battle code reads those, never the kind, so one battle can differ from its kind's defaults (the duel board, the rule tests' fixture, keeps fixed starts, with no placement).
_Avoid_: skirmish rules, full-battle rules (there is one set of rules)

**Skin skirmish**:
A skirmish played on the skin board against C. acnes. It has no tissue health of its own, so it scores like a lung skirmish.
_Avoid_: acne game

**Outcome**:
The graded result of a battle, full or skirmish, and what the campaign records for the week: grade, the energy the player starts the next week with, tissue health and turns played.
_Avoid_: result (bare)

**Outcome card**:
The card that shows an outcome right after a battle.

**Grade**:
The category an outcome falls into, named by its title. A full battle is All clear, Contained or Backup arrived; a skirmish is All quiet or Still stirring.
_Avoid_: score (that means points), grade letter (there are no letters)

**Skirmish outcome**:
The outcome of either skirmish game.
_Avoid_: skirmish result

**Plan, Battle, Reflect**:
The game's tagline for the rhythm of play: plan the week, battle in the body, then look back at how it went. The summary screen is titled Reflect; no other single screen is.
_Avoid_: reflect (as a name for the outcome card or any screen other than the summary)

**Summary**:
The screen at the end of a campaign, with the score, the goals met and a tile for each week. Its title is Reflect.
_Avoid_: week summary (no such screen)

**Aftermath**:
What the week after a skirmish that left loose germs opens with: the player feels worn out or a spot flares up, and loses 1 energy that week. It is not a symptom and hides no germs.
_Avoid_: symptom (it never brings the doctor), flare-up (one of its two forms, not its name)

**Reservoir**:
A hidden germ carried into the following weeks, from a battle or a quiet exposure. It stays quiet until the doctor finds it or it turns active; a skirmish never creates or touches one.
_Avoid_: carry-over, carried load (a germ's load inside a swarm is a different thing)

## Campaign

**Arc**:
A self-contained story the player picks from the arc picker. Arc 1 is the tutorial, one infection fought twice, before and after the diagnosis, Arc 2 is the summer, and Arc 3 is the class trip (planned).
_Avoid_: scenario (the internal name for a battle setup)

**Campaign**:
The run of weeks played inside an arc. Arc 2 has one, and so will Arc 3; Arc 1 is two short fights with no weeks.

**Held summer**:
The Arc 2 campaign in progress that waits for the player when they leave it for the title. The game holds one at a time and saves it in the browser, so it survives a reload or a closed tab. It is let go when the summer finishes, a new one replaces it, or the game is reset for a new player. A save from another version of the game is dropped.
_Avoid_: saved game, save slot (there is only one), waiting run

**Continue**:
The title's way back into the held summer. A week is picked up as it was left; a fight left partway starts over from turn 1.
_Avoid_: resume (in player-facing text), load

## Planning

**Day**:
One of the three days of a week. Each day has two time slots.

**Time slot**:
One of a day's two places to put an activity: daytime or evening. A time slot with nothing planned is a rest.
_Avoid_: slot (bare: a load slot is a different thing), morning (as a name for the first time slot)

**Activity**:
Anything the player puts in a time slot: going out, a sleepover, the doctor visit, or a rest. The side panel shows each one as an activity card.
_Avoid_: card (bare; it also names the full-screen cards. "Activity card" is fine for the on-screen tile)

**Hand**:
The five activities a week offers, not counting the doctor visit or a rest. An internal term: player-facing text says "activities".
_Avoid_: offer, deck (that is the life events'), cards

**Doctor visit**:
The activity that reveals hidden germs. The doctor may find the symptom was only viral, which leaves nothing to fight.
_Avoid_: doctor card (say "activity card" for the tile), the doctor (bare)

**Energy**:
The player's reserve for planning a week. Activities spend it and rests give a little back; it never goes below zero. How a battle ended sets how much the player starts the next week with.
_Avoid_: health (energy is not a measure of health), stamina

**Tissue**:
The lung tissue a battle protects. Heat and loose germs wear it down; the skin board is tissue too, but the skin skirmish has no tissue health of its own.

**Tissue health**:
The reading of how much tissue is left, out of 20. It starts full, and backup arrives when it falls to 10. Tissue lost is the other side of the same number (20 minus tissue health).
_Avoid_: tissue kept, tissue score

**Rest**:
The activity that gives a little energy back. A time slot left empty counts as one, and the player can also pick it to clear a filled slot.

## The player's condition

**Disease**:
The condition the player picks on the title screen and plays a run as.
_Avoid_: character (in player-facing text; it survives only as an internal term in code identifiers and per-character parameters)

**Disease variant**:
A variant of a disease, such as X-linked or autosomal recessive CGD. It changes the disease's numbers, not its mechanics.
_Avoid_: form, subtype

## Battle

**Board**:
Where a fight takes place: the lung, lymph node or skin board. The lung and lymph node boards play the same fight; the skin board is a different game.
_Avoid_: map, level

**Channel**:
The lymph node board's marked path of tiles, leading to an exit. It stands for lymph moving through the node.
_Avoid_: airway, lane, stream

**Drift**:
A loose germ being carried one tile along the channel, after the germs act. One that drifts off the exit has left the fight.
_Avoid_: flow, spread (a germ growing onto another tile), escape (a breakout is a different thing)

**Germ**:
What attacks the player's immune cells in a battle. A specific kind, such as Streptococcus, goes by its own name.
_Avoid_: pathogen, organism

**Turn**:
One round of orders and resolution inside a battle, full or skirmish. A turn is never a week.
_Avoid_: round

**Vessel**:
A fixed tile where a swarm can enter the board, with placement on (#87's rules; the battle settings' vessels). Neutrophils leave the blood through the walls of small vessels. The vessels are in the same places every battle; the board highlights them with a double red ring while the swarms are placed, and the battle bar calls them vessel entry points.
_Avoid_: spawn point, entry tile, door (a door is where an arriving germ comes in)

**Placement**:
The battle's opening, before turn 1, with placement on: the germs in view are shown with what they will do on turn 1, and the player puts each swarm on its own vessel, may pick a placed swarm back up, and taps Place. Placement rolls no dice, so turn 1's telegraph is the same whatever is placed. In code, a `Placement` is also the vessels the swarms were put on, in swarm order, which the session log records with the battle's orders.
_Avoid_: deployment, setup (setup builds the battle before placement), spawn

**Stage**:
One of a battle's two parts: placement, when placement is on, then the turns, from turn 1 to the end. Starting a fight over goes back to its first stage.
_Avoid_: phase (a life phase is part of a week), mode

**Board cursor**:
The one tile a keyboard player is on. The arrow keys move it a tile at a time over the whole board, T jumps it to the next useful tile, and Enter there does what a tap on that tile does, in placement, in a fight and on the skin board. It is not the selected swarm: moving it changes no order.
_Avoid_: highlight, selection (that is the picked swarm), focus (that is the browser's, on the board as a whole)

**Useful tile**:
A tile worth a tap now, and so a stop for T: a free vessel while placing; a target of the picked charge; a germ the selected swarm can engulf or a tile it can move to; with nothing selected, a swarm without an order (or any swarm, once each has one). On the skin board, a tile the player can play.
_Avoid_: target (that is what a charge or an engulf hits), option

**Position**:
Where a tile is, in everything the player reads or hears, on both boards: "row 2, column 3". Row 1 is the top row and column 1 the leftmost.
_Avoid_: coordinates, "3,4" (a bare pair does not say which number is the row)

**Digest turn**:
The turn after an engulf in a skirmish, when the swarm that engulfed is busy. After a pair fight, every swarm in the pair is busy.
_Avoid_: rest (that is an activity), cooldown

**Load**:
The germs a swarm carries: each sealed germ it engulfed and did not kill. The swarm card shows it as "Load 1/2". Each germ in it cuts the swarm's move range by one, and a charge can clear a germ from it.
_Avoid_: cargo

**Granuloma**:
A blocked tile that holds sealed germs for good: what walling off makes. The germs inside stay alive (they carry forward as reservoirs) and the tile never cools below a low heat. Since #112 the body makes them on its own (the body's wall-off); the wall-off order is a battle setting, off in both kinds.
_Avoid_: wall, cyst

**The body's wall-off**:
A load carried for the battle settings' autoWallAfter turns (3) without dying becomes a granuloma on the swarm's tile at the end of that turn's resolve, the whole load at once, and the swarm rests a turn (#112). The turn before, the swarm's load label says "walls off". A charge on the load or a carried kill roll that finishes the germ first prevents it.
_Avoid_: auto-wall (in player-facing text), forced wall-off

**Carried turns**:
How many resolves a germ has spent in a swarm's load since the one that loaded it (LoadedGerm.carriedTurns). The body's wall-off counts them. Not the same as a reservoir carried between weeks.
_Avoid_: age

**Breakout**:
A carried germ escaping its swarm onto a tile next to it, telegraphed the turn before (#112). Built and measured, but off in both kinds (breakoutChance 0): breakouts were too rare and too cheap to change play.
_Avoid_: escape

**Load slot**:
Room in a swarm for one germ of its load. A swarm has two; with both taken it is full. Only an engulf that may load the germ needs a free load slot: a leaky germ dies and a bite loads nothing, so a full swarm may still engulf a leaky germ or bite a big one.
_Avoid_: slot (bare: a time slot is a different thing), capacity

**Big germ**:
A germ of size 3 or more, with big germs on (#87's rules; the battle settings' big germ size). It takes a pair of swarms to engulf whole; a lone swarm only bites it. Its size badge is the only mark: the board draws no pair tag.
_Avoid_: large germ, boss

**Bite**:
What a lone swarm's engulf order does to a big germ: the germ shrinks by one and stays on its tile, and the swarm loads nothing. It is not an engulf: it kills nothing, starts no digest turn and adds no fight heat. A germ bitten below the size its telegraphed spread or spore needs does not carry it out.
_Avoid_: chip, nibble, partial engulf

**Pair**:
Two or more swarms whose engulf orders take the same big germ on one turn, a pair fight. A leaky germ dies. A sealed germ gets the kill roll and, if it survives, loads into the pair's lead swarm, the first in swarm order, which needs a free load slot; the other swarms load nothing. (If the lead's move is cut short, the next swarm in the pair with a free load slot leads instead.) Every swarm in it starts a digest turn, and each one beyond the first adds fight heat. A pair whose other swarms don't arrive (a move cut short) is a bite. Three swarms are still called a pair.
_Avoid_: team, double engulf, gang-up

**Fight heat**:
The heat a pair fight adds to its germ's tile in the turn's inflammation tick: the battle settings' fight heat (1) for each swarm beyond the first. The inflammation forecast shows it, with the cause "fight", before the turn ends. A lone engulf or a bite adds none.
_Avoid_: pair heat, crowding (crowding heat is a different cause, on the swarms' own tiles)

**Coach**:
The in-game help that runs in every fight on the lung board: the first time the player meets a mechanic, it shows one coach mark about it. It reads only the battle, the orders and the last turn's events, never which arc or part is playing, and it remembers the marks seen across fights, arcs, starting a fight over and later sessions (in `localStorage`; with storage blocked, for the session only). The player can turn it off, or start it over so every mark shows again, from the in-game menu.
_Avoid_: tutorial (Arc 1 is a story level; the coach teaches in any fight), hint, tip

**Coach mark**:
One line of coach help, keyed by the mechanic it teaches (picking a swarm, Play Turn, shells, the medication glow, a charge, a stall mark, an incoming ring and so on). Zoreo says it, in a speech bubble at the top of the board. It shows at most once at a time and only while the player plans a turn, and once it is finished, closed by the player (a tap anywhere on the bubble) or retired after two turns, it is seen and does not come back by itself. Clicking Zoreo while no mark shows opens the last mark of the current fight again; that only displays it, and changes nothing about which marks are seen or when they retire. In the game's own text a coach mark is a "tip". In code a mark's id is its mechanic (`CoachMarkId`).
_Avoid_: A1, B2 and the other part ids (the first design's names), tooltip

**Cell**:
One piece on a skin skirmish tile, the player's neutrophil or a C. acnes. Everywhere else, the player's cells are their immune cells.
_Avoid_: dot (for a skin piece in player-facing text; it survives only as an internal term in code)

## Week

**Life phase**:
The planning half of a week, before any battle.
_Avoid_: phase (bare), planning phase

## Scoring

**Score**:
The points total for a week or a campaign: the Choices score plus the Outcome score. Nothing is subtracted.
_Avoid_: points (bare, for the total; "points" means living points), grade (a grade is a category, not a number)

**High score**:
The highest score the player has reached on an arc, kept apart for each disease variant and difficulty, whatever hands they were dealt.
_Avoid_: best score, personal best

**Living points**:
What an activity adds toward the week's goal. They are not score, though they feed the Choices score.
_Avoid_: points (bare; it is also used for score), life points

**Goal**:
The week's target in living points. Meeting it earns a bonus in the Choices score, and the summary counts the goals met.
_Avoid_: target, aim (that is the battle's)

**Battle aim**:
What the player is trying to do in a fight: clear the germs from the board before the tissue wears out.
_Avoid_: goal (that is the week's living-points target)

**Choices score**:
The part of the score the player controls: the points lived, the odds pushed, the routine kept, the doctor visited and the goal bonus. The doctor visited part is the points for visiting the doctor after a symptom, and an early visit earns more than a late one. Luck never changes it.
_Avoid_: choices (bare, outside a score block); checked, doctor check or checkup (for the doctor visited part)

**Outcome score**:
The part of the score that includes the dice: the tissue health, the battle's grade and nothing left carried over. It is worth points; an outcome is the battle's graded result.
_Avoid_: outcome (bare, outside a score block), result score

## Exposure, symptoms and medication

**Exposure**:
The event of an activity bringing the player into contact with a germ, which may or may not happen. Each activity shows its chance of exposure; being exposed is not the same as being infected.
_Avoid_: infection (the germ has only arrived), landed (as the verb: say "was exposed" or "no exposure"), came home

**Quiet exposure**:
An exposure that causes no fight that week. The germ goes home as a reservoir and can surface later. It is a trait of some activities, not of a germ.
_Avoid_: latent infection, silent exposure, delayed exposure

**Medication level**:
How well the player's routine has kept up with their medication: the share of doses taken over the last three days, shown as a percentage. A missed dose lowers it for a few days.
_Avoid_: adherence, medication shield, medication meter (as a name for the level: the Medication meter only displays it), meds (as a name for the level; "meds" is fine everyday wording for the medicine itself), medicine (bare, as the level)

**Medication glow**:
The green glow around the battle board: the medication level at the start of a fight. The stronger it is, the more likely each germ is held back on a turn.
_Avoid_: aura, shield (as names for it)

**Dose**:
One day's medication, taken or missed. A routine keeps doses taken; a late night or a left-behind bag can make one slip.
_Avoid_: pill (as the name of the unit; patient medicine is not always a pill), a dose for a charge (that is the battle's)

**Charge**:
A one-shot kill the player sets for a turn in a battle: antibacterial, antifungal or strong. Doses taken earn them, and a doctor visit adds a strong one.
_Avoid_: dose (that is the daily medication), support, shot

**Symptom**:
A sign the body gives during a week, such as a low fever, a sore spot or feeling tired, that something may be wrong. It never says what is behind it, and it is the doctor's cue.
_Avoid_: sign, feels off (as names for it); flare (that is a temporary worsening, see Aftermath)

**Turns active**:
What a reservoir does when it stops hiding: it makes a full battle due and starts visible on the board. It is what the player calls the thing coming back, not a temporary worsening.
_Avoid_: flare, flared (those mean a temporary worsening), infection (a hidden reservoir already is one)

**Hidden germ**:
A reservoir on the battle board that nobody has found yet. It comes into view when a swarm steps next to it or the doctor visit finds it; it is not a separate kind of germ.
_Avoid_: hidden token, hidden pathogen, spot or carried-over spot (a sore spot is a symptom)

**Early visit**:
A doctor visit within a day of a symptom showing, before the hidden germ can grow. It costs less energy than a late visit, which is any later one; a late visit is not a failure, only costlier.
_Avoid_: prompt visit, timely visit

**Beta**:
A release of the whole game before 1.0.0: playable and shared, but still in testing. It describes the release, not one disease.
_Avoid_: preview, early access, prototype (that was the stage before the beta)
