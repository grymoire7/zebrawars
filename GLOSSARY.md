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

**Skirmish outcome**:
The graded result of either skirmish game, and what the campaign records for the week: grade, energy, tissue lost and turns played.
_Avoid_: skirmish result

**Quiet week**:
The one week with no battle, when a viral doctor visit finds nothing landed.

**Reservoir**:
A hidden pathogen carried from a battle into the following weeks. A skirmish never creates or touches one.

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
