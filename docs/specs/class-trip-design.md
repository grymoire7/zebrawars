# The class trip (Arc 3)

Status: designed, not built (2027-01-01, settled in #131). The lymph node board's channel has to pass section 5
before anything else here is built. Nobody outside the project has given feedback on it yet, and no clinician has
answered. Terms follow `GLOSSARY.md`.

## 1. Intent

In order, for when they pull apart:

1. **A new battle decision.** It is what a fourth or fifth play needs, and playtests asked for decisions, not odds.
2. **One idea to learn.** A symptom can show up long after the exposure, so tell your care team where you have been.
3. **New activities.**

**Why the trip.** Its hazards rest on assumptions the summer's trip card already makes, and it brings a new board.
Camping is as clean clinically but brings no board; it comes next. The holidays wait on live trees and
Salmonella. The gut flare waits on steroids, which no clinician has been asked about.

## 2. The arc

- Two weeks: week 1 away in Vietnam, week 2 back home.
- It stands alone. It is always in the arc picker and takes nothing from a summer, neither germs nor choices.
- Standard difficulty only. A harder form waits until players have finished the arc.
- Its own high score per disease variant, like any arc.
- The danger is always the soil and the water, never the place, the people or their food. A reader who knows
  Vietnam checks the text before release.

## 3. The weeks

### 3.1 Activities

One catalogue, in which each activity lists the arcs it belongs to. Week 1 draws from the away activities. Week 2
draws from the summer's, without "Leave for Vietnam". The draw and the fairness rules are the summer's
(`replayability-design.md` 6.2): week 1's rules for week 1, week 2's for week 2.

| Away activity | Smarter version | Germ |
| --- | --- | --- |
| Wading into the rice fields | walk the raised paths in closed shoes | Burkholderia, quiet |
| Soccer on a muddy field with the host school | play on the indoor court | Burkholderia, quiet |
| Planting trees with the host school | paint the mural instead | Burkholderia, quiet |
| Swimming under a waterfall | the hotel's chlorinated pool | Streptococcus and Staphylococcus aureus |
| Overnight train with the class | none (the meds may be in the other bag) | Streptococcus |
| Karaoke night, runs late | leave early | Streptococcus |
| Night market with friends | none | Streptococcus |
| Cooking class | none | Streptococcus |

This is a draft. Numbers come from tuning, and Tracy approves the people and the wording. Caves stay with the
camping arc.

Variety: eight activities make 56 hands before the rules. At the summer's week 1 rate (17 of 126) about seven would
pass, which is an estimate. Week 2 has 15 fair hands without the trip card, measured with today's nine activities;
#148 and #149 add more.

### 3.2 Events

Week 1 has its own four, each reusing an effect the deck already has. Week 2 keeps the summer's.

| Away event | Effect, as today's |
| --- | --- |
| Long bus ride | takes a daytime slot (exam review) |
| Dinner with the host family | takes an evening (family dinner) |
| Jet lag | 1 less energy on day 2 (stomach bug, without its dose risk) |
| Time-zone mix-up | the meds reminder may get missed (busy night) |

### 3.3 The quiet exposure

Burkholderia from an away activity causes no fight in week 1. It goes home as a reservoir and surfaces in week 2.

- It belongs to the activity, not the germ. The summer's trip card brings the same germ and still fights that week.
- The day log still says the player was exposed, so the odds stay honest, with a line that some germs take their time.
- The week-end card's "No serious exposure this week" (`SKIRMISH_WEEK_LINE`) is false after one and needs its own line.
- Week 2 follows today's reservoir rules. The symptom (a sore spot) always shows; a fight comes only if the player
  sees the doctor or the germ turns active. Nothing forces one.
- Streptococcus and Staphylococcus aureus from an away activity fight in week 1, as in the summer.
- With no exposure, week 2 is an ordinary home week.

### 3.4 A fever while away

The viral fever and the doctor visit keep their rules. Only the words change: you call your care team, and they help
you get seen nearby. The game never teaches a player to wait out a fever until they are home.

## 4. The lymph node board

### 4.1 What it stands for

Lymph drains from tissue into a node on one side, seeps through its sinuses and leaves on the other, toward the next
node and in the end the blood. The node catches germs on the way through. A germ that reaches the exit is one it
missed.

This is general physiology, not sourced for CGD. Much of the real filtering is done by macrophages, which CGD
affects. So the text says "the node filters" and never shows or implies healthy macrophages.

### 4.2 The rule

The same fight and the same engine as the lung board (ADR 0001), on the same 7x7 grid, with one addition. It applies
to the full battle and the skirmish.

- A short, fixed **channel** of tiles leads to an exit, with an arrow on each tile.
- After germs act, each visible germ on the channel **drifts** one tile toward the exit. The telegraph shows it.
- A swarm or a granuloma on the next tile stops it, as standing on a spread's target does today. Swarms never drift.
- A sealed germ that drifts off the exit leaves the fight and is carried forward as a reservoir.
- A leaky germ that does so leaves the player worn out: 1 less energy next week, the aftermath a lost skirmish
  already causes.
- Either way the fight can no longer end All clear. The battle aim does not change, so there is no second objective.

The spike settles the channel's length and path, where germs enter, how it sits with the vessels, and the length of a
full battle: the shortest of six, seven or eight turns that passes. A straight channel across the board is seven tiles,
too long for a germ to drift in six turns, so it cuts a corner (about five tiles) or germs start partway along. The lung
board stays at six turns.

It must read at 360 px wide without opening the Key. Branching airways were dropped for failing that.

### 4.3 Which fights use it

- **Week 1:** every fight that would be on the lung board, skirmishes included, so a small fight teaches the channel.
- **Week 2:** a fight with the trip's germ in it. Any other is in the lungs, where Aspergillus belongs. Mold that joins
  the trip's germ fights in the node too, a simplification.
- The skin skirmish stays on offer in both weeks.

## 5. What the channel must prove

#112 built a rule that sounded good and changed nothing. So, before any art or story, bots must show all three:

1. A player who guards the channel clears clearly more often than one who ignores it.
2. "Spread out and attack" does worse than in the same fights with the channel off.
3. The strong player still meets the #83 targets.

Then Tracy plays it on a phone and decides. If it fails, the next candidate is a liver board with walls.

## 6. Working assumptions

The clinician brief is closed, so these wait for the next contact:

- Burkholderia from warm soil and muddy water can stay quiet, then show up in a lymph node. The MSD Manual says
  melioidosis can "remain latent for years", and that localized infection is most common where the germ entered the skin
  or lungs "and associated lymph nodes". It is not specific to CGD.
- Streptococcus and Staphylococcus aureus can fight in a lymph node.
- The lymph picture in 4.1.
- The first play of the arc uses seed 1 and later ones a random seed, as the summer does (#147). Carried over from the
  summer, not discussed on its own.

Source: [MSD Manual, melioidosis](https://www.msdmanuals.com/en-gb/professional/infectious-diseases/gram-negative-bacilli/melioidosis)

## 7. What feedback could overturn

- **Patient organizations:** the setting, the tone, and whether a germ that comes home late frightens more than it helps.
- **A clinician:** the quiet exposure, the germs in the lymph node, and the smarter versions.
- **Players:** the channel itself.

## 8. Tickets

Parent: #150.

| Ticket | What | Waits for |
| --- | --- | --- |
| #151 | Spike: does a channel make the fight a better decision? | nothing |
| #152 | A rough playable channel for the phone playtest | #151 |
| #153 | Playtest the channel on a phone: go or drop | #152 |
| #154 | The lymph node board | #153 |
| #155 | Arcs bring their own activities, events and boards | #153, #146, #147 |
| #156 | The quiet exposure, and its return at home | #154, #155 |
| #157 | The away week's activities and events | #156 |
| #158 | The class trip's story text, review and release | #157 |
