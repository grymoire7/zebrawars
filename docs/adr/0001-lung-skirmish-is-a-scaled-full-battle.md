# The lung skirmish is a scaled-down full battle

Date: 2026-12-14. Status: accepted.

## Decision

The lung skirmish is the full battle, scaled down for length and difficulty. Every mechanic the full battle has is available in the skirmish, even when a skirmish's settings don't use it. What may differ between the two is scale: turns, threats, arrivals, which germs show up and how hard each rule bites. The rules themselves are the same.

In code, the two share one engine. A difference between them is a setting in that kind's battle parameters, never a separate code path. A new mechanic is built once, for both, with a setting each kind can turn up, down or off.

## Why

- The player should learn one fight. What they learn in a skirmish (most weeks end in one) carries straight into the full battle that matters most, and the full battle never springs a rule the skirmish didn't teach.
- Balance work on one kind should carry over to the other. #75 made the lung skirmish ask for thought with skirmish-only rules, and the full battle got none of it (#84).
- One engine means one set of tests, one turn resolution and one place to look for a bug.

## Where the code stands (2026-12-14)

Most of the engine is shared already: one `BattleState` with a `kind`, one `battleFromLoadout`, one `resolveTurn`. These spots diverge:

- **Rule switches by kind.** `PARAMS.digest.kinds` turns the digest turn on for skirmishes only. `PARAMS.setup.missedDoseGrowth` grows every germ in a full battle and one germ per dose in a skirmish. Both are settings, which fits this decision, but they live in separate places instead of one per-kind set.
- **Separate setup paths.** A skirmish draws its threats from `skirmishExposures` and splits them with `skirmishWaves`. A full battle places exposures from the week and builds second groups with `fullWaves` (doors, a size smaller). These could be one setup with per-kind settings.
- **Skirmish settings live in the campaign.** `PARAMS.campaign.skirmish` holds the skirmish's turns, threats, tiles and energy, apart from the battle settings they scale.
- **Mechanics a skirmish never meets.** Skirmish threats are leaky strep only, and a skirmish leaves reservoirs and the doctor visit off the board, so walling off, charges against sealed germs and hidden germs never come up. That is allowed (a skirmish may leave a mechanic unused), but it should be a choice in its settings.

Update (#86): these are gathered into one set of battle settings per kind, `PARAMS.battle.full` and `PARAMS.battle.skirmish` (`BattleSettings` in `src/sim/types.ts`). One `loadoutFromLife` builds either kind from them with `battleWaves`, and the skirmish's leaky-strep threats and its board without reservoirs or the doctor visit are values in its settings.

## Consequences

- New battle mechanics (#84) are designed for both kinds. The design says what each kind's setting is, even when the skirmish's is "off".
- Gathering the divergences above into one per-kind set of battle settings is #86.
- The skin skirmish is a different game and is outside this decision.
