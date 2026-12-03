# Zebra Wars

A game that teaches how an immune system fights a disease over a run of weeks. The player plans each week, then plays a small or full battle against the pathogens that landed.

## Language

**Week**:
One cycle of the campaign: a life phase, then a battle or a quiet week, then an outcome.
_Avoid_: turn (a turn is one move inside a battle), round

**Full battle**:
The large lung battle a week ends in when something serious landed.
_Avoid_: big fight

**Skirmish**:
The small battle a week ends in when nothing serious landed. It comes in two games, the lung skirmish and the skin skirmish.
_Avoid_: mini-battle

**Lung skirmish**:
A skirmish played on the lung board, with a battle state behind it.

**Skin skirmish**:
A skirmish played on the skin board against C. acnes. It has no tissue of its own, so it scores like a lung skirmish.
_Avoid_: acne game

**Outcome**:
The graded result of a battle, full or skirmish, and what the campaign records for the week: grade, energy, tissue lost and turns played.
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
The game's tagline for the rhythm of play: plan the week, battle in the body, then look back at how it went. It names the beats, not screens.
_Avoid_: reflect (as a name for the outcome card or any other single screen)

**Summary**:
The screen at the end of a campaign, with the score, the goals met and a line for each week.
_Avoid_: week summary (no such screen)

**Quiet week**:
The one week with no battle, when a viral doctor visit finds nothing landed.

**Reservoir**:
A hidden pathogen carried from a battle into the following weeks. A skirmish never creates or touches one.

## Campaign

**Arc**:
A self-contained story the player picks from the arc picker. Arc 1 is the tutorial fight and Arc 2 is the summer.
_Avoid_: scenario (the internal name for a battle setup)

**Campaign**:
The run of weeks played inside an arc. Only Arc 2 has one; Arc 1 is a single fight with no weeks.

## Planning

**Day**:
One of the three days of a week. Each day has two time slots.

**Time slot**:
One of a day's two places to put an activity: daytime or evening. A time slot with nothing planned is a rest.
_Avoid_: slot (bare, in player-facing text), morning (as a name for the first slot)

**Activity**:
Anything the player puts in a time slot: going out, a sleepover, the doctor visit, or a rest. The side panel shows each one as an activity card.
_Avoid_: card (bare; it also names the full-screen cards. "Activity card" is fine for the on-screen tile)

**Doctor visit**:
The activity that reveals hidden germs. The doctor may find the symptom was only viral, which leaves nothing to fight.
_Avoid_: doctor card (say "activity card" for the tile), the doctor (bare)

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

**Germ**:
What attacks the player's immune cells in a battle. A specific kind, such as Streptococcus, goes by its own name.
_Avoid_: pathogen, organism

**Turn**:
One round of orders and resolution inside a battle, full or skirmish. A turn is never a week.
_Avoid_: round

## Week

**Life phase**:
The planning half of a week, before any battle.
_Avoid_: phase (bare), planning phase
