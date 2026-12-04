# Activity, not card: identifiers, and rest as a real activity (#20)

Status: approved and implemented (#20). Parent: #1. Settles the "activity and rest" item in `docs/backlog.md`.

## Intent

`GLOSSARY.md` says an **activity** is anything the player puts in a time slot, shown in the side
panel as an _activity card_, and lists bare `card` as a term to avoid (it also names the full-screen
cards). The code calls an activity a `card` throughout, so the code and the glossary disagree. The
glossary also says a rest is an activity and an empty slot counts as one; the code models rest as an
empty slot plus a `"rest"` sentinel that is not in `HandCardId`. This change makes the code say what
the glossary says: one word (`activity`) for the thing in a slot, and rest as an ordinary activity.

## Goals

- No bare `card` identifier for an activity remains in `src`. "Card" stays where the glossary allows
  it: the on-screen tile ("activity card") and full-screen cards (outcome, menu, arc, epilogue,
  intro, wall, score, charge order, and so on).
- Rest is a real activity: it has an id, a definition, and sits in the plan like any other. No
  `"rest"` sentinel, no `| "rest" | null` casts, no `null` slot meaning rest.
- `mise run check` passes.

## Non-goals

- No change to game balance: a rest still gives `restEnergy` (PARAMS.life.restEnergy), exposes
  nothing, and adds no living points. The balance suites must give the same results.
- No change to player-facing text, except where it says "card" for an activity.
- Not renaming full-screen card identifiers (`outcomeCardView`, `arcCard`, `ChargeOrderCard` ...).
- No reader for old session logs or saved values (pre-1.0, decided on an earlier ticket).

## Anti-goals

- A blanket find-and-replace of `card`. About 1,150 hits, most legitimate full-screen-card code.
- Two representations of rest left behind (an id _and_ a null).

## Constraints

- Game state is plain, `readonly`, JSON-round-trippable data (tests do `JSON.parse(JSON.stringify())`).
  Comparing placements by reference breaks after a round trip, so compare by id.
- `cardDef` is hot in the planner (60% of a balance run's CPU at one point); definitions stay cached,
  one per id.
- CLAUDE.md UI rules: player-facing text says "disease"; a phase's controls live in the phase's area
  (the rest button stays where the other activity tiles are).

## Approaches

- **A. Rest gets an id and a definition; empty slots stay `null`.** Smallest, but rest has two
  representations (id and null).
- **B. Every slot holds an activity; an unplanned slot holds rest.** Chosen.
- **C. Rename now, make rest real in a follow-up.** Touches the same types twice and keeps the
  sentinel one more cycle.

Chosen: **B**, because rest is already decided to be real, and doing it while `HandCardId` is being
rewritten avoids a second pass and a second representation.

## The design

### Rename map (internal terms)

| Now                                                           | After                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------ |
| `CardId` / `HandCardId`                                       | `ActivityId` / `OfferedActivityId` (base activities a week deals)  |
| `CardDef`, `cardDef`, `CARD_DEFS`, `CARD_IDS`, `isCardId`     | `ActivityDef`, `activityDef`, `ACTIVITY_DEFS`, `ACTIVITY_IDS`, `isActivityId` |
| `DOCTOR_CARD`                                                 | `DOCTOR_ACTIVITY`                                                  |
| `placeCard`, `unplaceCard`, `pickCard`, `onPickCard`          | `placeActivity` (no `unplace`, see rest below), `pickActivity`, `onPickActivity` |
| `cardChoices`, `cardPreview`, `cardRoll`, `CardPreview`       | `activityChoices`, `activityPreview`, `activityRoll`, `ActivityPreview` |
| `Placement.card`, event field `card`                          | `Placement.activity`, event field `activity`                       |
| events `CardPlaced`, `CardRemoved`, `CardPlayed`              | `ActivityPlaced`, `ActivityPlayed` (see rest below)                |
| `cardStyle.ts`, `cardTint`, `cardAccent`, `cardBadge`, `CARD_ICON`, `CARD_FAMILY`, `CardFamily` | `activityStyle.ts`, `activityTint`, `activityAccent`, `activityBadge`, `ACTIVITY_ICON`, `ACTIVITY_FAMILY`, `ActivityFamily` |
| `LifeCardModel`, `CardText`, `weekCardLines`                  | `LifeActivityModel`, `ActivityText`, `weekActivityLines`           |
| `handFor`, field `hand`                                       | `offeredFor`, field `offered`                                      |
| CSS/theme `card-<family>` keys and `--zw-card-*` variables    | `activity-<family>`, `--zw-activity-*`                             |

Everything on the keep list (full-screen card identifiers) is left alone. The builder works from
`grep` on the names above, not on the word `card`. The session log's JSON field and event names
change with the types; no wire-name compatibility is kept.

### Rest as an activity

- `"rest"` joins `ActivityId`. It has a definition like any other: label "Rest", no exposure, zero
  living points, and an energy gain of `PARAMS.life.restEnergy`. Its icon and `card-rest` style
  already exist and become the `rest` entry of the activity tables.
- Rest is not dealt: it is not in `offered`, and is always available as a pick (as the rest button
  is today). The rest button becomes an ordinary activity tile.
- `Plan` slots are `Placement` (never `null`). A new week initializes every slot to rest. Use one
  frozen shared `REST_PLACEMENT` constant for initialization; all logic compares `slot.activity
  === "rest"`, never by reference.
- Placing an activity replaces whatever is in the slot. "Clearing" a slot is placing rest in it, so
  `unplaceCard` is deleted and `placeActivity(…, "rest")` is the one entry point.
- Slot rules that exist today still apply to rest where sensible: a slot blocked by an event
  (`SlotBlocked`) cannot be changed; rest has no overnight/evening-only restrictions; energy limits
  never block rest because it gives energy.
- Events: `CardRemoved` is dropped (placing rest emits `ActivityPlaced` with `activity: "rest"`).
  `Rested` is dropped; at day end each slot emits `ActivityPlayed`, including rest, and the energy
  gain comes from the activity's definition, not a null check (`calendar.ts:519`).
- Glossary: the Time slot and Rest entries already match the new model ("a time slot with nothing
  planned is a rest"), so GLOSSARY.md needs only the _Avoid_ wording checked; add no new terms.

### Where the work is

`src/sim/life` (types, `cards.ts` to `activities.ts`, `calendar.ts`, `bots.ts`, `events.ts`),
`src/sim/sessionLog.ts`, `src/sim/campaignBots.ts`, `src/app/life*.ts`, `lifeScreen.ts`,
`lifePanelModel.ts`, `lifePlan.ts`, `lifeOdds.ts`, `lifeStatus.ts`, `lifeWeek.ts`, `src/ui/cardStyle.ts`,
`lifePanel.ts`, `src/theme/palette.ts`, and their tests. `docs/backlog.md`: remove the "activity and
rest" item and the `card` pointer to #20. `docs/specs/week-activities-design.md` and other docs that
name the old identifiers get updated where they reference code names.

## Order of work (suggested, builder may change)

1. Rename pass, mechanical, tests green after each step: types and functions, then UI style and theme
   keys, then `hand` to `offered`. No behaviour change.
2. Rest as an activity: add the id and definition, change slot type, initialize with rest, delete
   `unplaceCard` and the sentinel, update events and the energy path, update the panel tile.
3. Docs: backlog, glossary check, any specs naming old identifiers.
4. `mise run check`; balance suites must produce unchanged results.

## Calls I made (check these)

- `hand` becomes `offered` / `offeredFor`. The glossary has no term for the dealt set; `hand` is a
  card-game word, so it goes with `card`.
- Dropping `Rested` and `CardRemoved` in favour of `ActivityPlaced`/`ActivityPlayed` with
  `activity: "rest"`. Alternative: keep `Rested` as a separate event for the log reader's benefit.
- The shared frozen `REST_PLACEMENT` constant for initialization.
- CSS variables and palette keys rename with the code (`--zw-card-rest` to `--zw-activity-rest`).

## Left to the builder

File layout inside `src/sim/life` (rename `cards.ts` to `activities.ts` unless it collides), exact
test updates, and how to stage the commits (conventional format, `Closes #20` in the last one, no
co-author trailer).

## Open

Does the end-of-week or battle code anywhere read "empty slot" as "player did nothing" (for example
to detect an untouched plan)? The builder must grep for `=== null` over plan slots and decide per
site; the answer should be "slot is rest".
