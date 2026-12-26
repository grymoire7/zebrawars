# Full battle strategy depth

> Status: built. Section 1 is the measurement (step 1 of #84). The design is the spec in #87: big germs that need a pair or a bite, fight heat, and swarm placement at fixed vessels. It is on in every battle since #98. Section 2 covers walling off (#112).

Tracy's playtest read: in the full battle, the obvious strategy (spread out and attack) is enough, and losing more often to the dice wouldn't fix that. This file starts with the numbers behind that read. The design pass will add its sections below.

ADR 0001 applies to everything here. The lung skirmish is the full battle scaled down, so any mechanic the design picks comes with a setting for both kinds (the skirmish's may be off).

## 1. Measurement

### 1.1 The spread-out-and-attack player

`BOTS.spacedAttack` (`src/sim/battle/bots.ts`) plays the obvious strategy as #84 describes it. It engulfs whatever it can take, otherwise walks toward the nearest germ while staying off the tiles around the other swarms, and it spends charges eagerly. It never steps in a spread's way and never walls off. The battle-depth survey (`src/sim/battleDepth.balance.test.ts`) replays every full battle with it, next to the players already there. Full battles, 300 seeds, tissue lost per battle, then the share needing backup and the share cleared:

| Week | Attack the nearest germ (`engulfAll`) | Spread out and attack | Thoughtful | Lookahead |
| --- | --- | --- | --- | --- |
| smarter | 4.81, 13%, 42% | 1.42, 8%, 86% | 0.74, 1%, 92% | 0.17, 0%, 96% |
| risky | 9.06, 60%, 14% | 4.73, 29%, 43% | 3.77, 18%, 35% | 0.67, 5%, 73% |
| mixed | 8.15, 51%, 19% | 4.10, 25%, 49% | 2.94, 10%, 47% | 0.36, 1%, 79% |
| risky, no doctor | 9.52, 66%, 9% | 6.23, 36%, 25% | 5.17, 26%, 20% | 1.00, 8%, 53% |
| skipMeds | 8.01, not run, 54% | 4.07, 17%, 63% | 2.64, 12%, 71% | 0.69, 1%, 76% |

Spreading out and spending charges halves what attacking the nearest germ loses. The thoughtful player's extra rules (stand on a spread about to land, wall off a full swarm) buy about one more tissue and a third less backup, but fewer clears, because walling off ends a fight as contained. The lookahead player is far ahead of all three. Read at face value, the obvious strategy is not close to the best one.

### 1.2 Where the lookahead player's lead comes from

A throwaway analysis (`src/sim/zz84analysis.balance.test.ts` on the local branch `spike/84-measure`, not on `main`) took the lookahead player apart and rebuilt the careful player one rule at a time, on the risky and mixed weeks. Careful is one of the thoughtful player's two lines. The thoughtful player plays careful and also saveForCharge (careful, but it leaves a sealed germ to a charge that covers it) and keeps the better result, so on the risky week it does a little better than careful alone (3.77 lost and 18% backup against 4.36 and 27%). Rules are easier to add to one line, so the rebuild starts from careful.

**Where the two disagree.** On the 888 risky, mixed and no-doctor full battles where lookahead beats the thoughtful player, the analysis replayed lookahead's game. On each turn it asked careful what it would order from the same position. The most common disagreement: careful walls off and lookahead moves instead (1488 swarm turns). Next came the two moving to different tiles (1358), careful holding while lookahead moves (917) and the reverse (626). They chose a different charge on 399 turns. The two usually first disagree on turn 2.

**Taking the lookahead player apart.** Its score has a few terms. Dropping any one of them shows what it leans on:

| Risky week, lookahead without | Lost | Backup | Cleared |
| --- | --- | --- | --- |
| (nothing dropped) | 0.67 | 5% | 73% |
| charges | 5.30 | 54% | 25% |
| distance to germs and doors | 7.13 | 61% | 32% |
| tissue in its score | 2.81 | 13% | 44% |
| distance to doors only | 0.72 | 4% | 56% |
| the load penalty | 0.62 | 4% | 77% |
| its second planning pass | 0.86 | 8% | 72% |

Charges and getting close to germs carry it, which every player already does. Scoring the tissue a turn costs (foreseeing the heat damage) matters too: without it, lookahead loses four times as much. Coordinating the swarms (the second pass) and guarding doors add little. A careful player with a door-guarding rule added did no better.

**Where the careful player loses tissue.** Each point of tissue lost was traced to what stood on the tile that drained it:

| Risky week | Crowded swarms | Fresh granuloma | Loaded swarm standing still | Germ | Total |
| --- | --- | --- | --- | --- | --- |
| careful | 1.91 | 1.03 | 0.49 | 0.82 | 4.36 |
| spread out and attack | 1.65 | 0 | 2.20 | 0.48 | 4.73 |
| lookahead | 0 | 0.15 | 0.08 | 0.42 | 0.67 |

Most of what the careful player loses, it does to itself. Its swarms touch when they engulf or block (it only keeps them apart while walking), walling off heats a tile, and a loaded swarm that stands still heats its own. The germs cost it under one tissue a battle.

**Rebuilding the careful player.** Three rules a player can learn from the heat on the board: no order ends next to another swarm, a loaded swarm keeps moving, and nobody walls off.

| Risky week | Lost | Backup (tissue / germs loose at the clock) | Cleared |
| --- | --- | --- | --- |
| careful | 4.36 | 27% (25% / 16%) | 23% |
| careful + heat rules | 1.48 | 18% (5% / 18%) | 50% |
| careful + heat rules, double loading | 1.29 | 15% (3% / 15%) | 51% |
| lookahead | 0.67 | 5% (1% / 5%) | 73% |

(A battle can need backup for both reasons.) The heat rules close most of the tissue gap: backup from low tissue goes from 25% to 5%. The mixed week tells the same story (3.49 lost down to 0.88; lookahead 0.36).

What's left is finishing on time. The rebuilt player still leaves germs loose when the clock runs out in 15-18% of risky weeks, against 5% for lookahead. Those are almost all sealed germs (staph, Burkholderia, mold), left while the swarms are empty or half full and a charge often still unused. Taking a second sealed germ into a half-full swarm helps a little. Choosing the charge before the swarm orders, or leaving sealed germs to the charges, doesn't help.

### 1.3 What the numbers say

- **For tissue, the playtest read holds.** Most of the strong player's lead in tissue comes from spreading out properly: no swarms touching, loads kept moving, no walling off. Once a player knows that crowding and loads heat the tissue, those rules are obvious, and nobody would feel them as strategy. A player who follows them loses about 1-1.5 tissue on a risky week, against 0.67 for lookahead.
- **For finishing, it doesn't.** The heat rules close only part of the backup gap (careful 27%, heat rules 18%, lookahead 5%) and about half the clear gap (23%, 50%, 73%). The rest is germs still loose at the clock.
- **Walling off is a trap today.** It costs the swarm two turns, heats a tile and ends the fight as contained instead of cleared. With the heat rules, dropping it improves every measure, and it raises clears for every player. A mechanic the best play ignores isn't a decision.
- **The one decision with some depth is finishing on time:** which swarm takes which sealed germ, when to double load, and where the charges go, so nothing is loose when the clock runs out. That gap (about 10 points of backup on risky weeks) is where strategy lives today, if anywhere. No simple rule tried here closes it.
- **Doors barely matter.** Guarding the door of a second group due soon changes almost nothing, for the lookahead player or the careful one.

### 1.4 Questions for the design pass

Constraints from #84 still hold: neutrophil count is never a lever (`fodder.md`), and any mechanic has a setting for both kinds (ADR 0001). The spikes on #67 (`spike/engulf-heat`) measured three candidates on full battles as a side effect. A digest turn moved risky-week backup from 18% to 26% and clears from 35% to 50%. Engulf heat moved backup to 29-43%, but only punished clumping, which section 1.2 shows a player avoids anyway. Dodging germs weren't measured in full battles, where germs live long enough for dodging to matter.

1. If spreading out is the best play and obvious, should the design reward bunching up sometimes, so spacing becomes a choice? Two examples: swarms that work together on a big germ, or a germ that only a pair can take.
2. Should walling off become worth it, or go? Today it never pays.
3. Finishing on time is the only real puzzle. Is the clock plus sealed germs the decision to build on (more sealed germs than the swarms can swallow, charges that answer only some of them)?
4. The lessons from the lung skirmish and the skin game still apply: more threats than the swarms can answer at once, a cost on each action, a move that can backfire, and an opponent that answers what you do (germs that dodge or move toward a crowd).

## 2. Walling off (#112)

Question 2 above, answered after #87's rules shipped. The numbers come from 300 seeded campaigns per week, full battles. They live in the comments on #112 and in `src/sim/carried.balance.test.ts`.

### 2.1 Re-measured

Under #87's rules, walling off still never paid. The lookahead player walled off in 2-4% of battles and did slightly worse when it did. Careful with the old wall rules lowered backup a little, but lost about 1.5 more tissue and its clears collapsed to single digits. Narrower rules tied careful or did worse. Examples: wall off only when a shelled germ is loose, only when no empty swarm is free, or only in the last turns.

### 2.2 Decision

Tracy kept granulomas, because the disease is named for them. A granuloma that didn't heat would not match reality: in CGD a granuloma stays inflamed and keeps the germs inside alive. What didn't match was that only the player decided when one formed. Two rules were built behind `BattleSettings.carried`:

- **Breakout.** A germ carried a turn may be telegraphed to escape onto a tile next to its swarm. Walling off, a charge on the load, its kill roll or a swarm on the tile stops it. Measured on, it changed almost nothing. Medicine finishes most carried germs before a breakout can happen. The swarm swallows any germ that breaks out straight back, which only gives the medicine another roll. Breakouts that came out 1 or 2 sizes bigger changed nothing either. So breakouts stay off (breakoutChance 0).
- **The body walls off.** A load carried three turns becomes a granuloma on its own. Measured at 2, 3 and 4 turns: at 2 the strong player loses 4-6 points of clears, and at 4 it hardly ever fires. At 3 it walls off in about one risky full battle in eight and costs 1-2 points of clears. It is on in both kinds; a lung skirmish carries nothing, so the rule is idle there.

With the body walling off, the wall-off order gives the strong player nothing: on risky weeks, 1.19 lost and 68% cleared with it, against 1.18 and 69% without. It is now a setting (`wallOffOrder`), off in both kinds, so the button, its coach mark and its Help line are gone. The #83 targets hold.

### 2.3 What the player sees

The turn before the body walls a load off, the swarm's load label reads "load 1/2, walls off". The swarm card, the Key and a coach mark explain it; the coach mark also says where the disease's name comes from. The outcome card lists the germ as walled off in a granuloma. Arc 1 keeps the rules off.
