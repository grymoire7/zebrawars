import { describe, expect, it } from "vitest";
import { wallOf } from "../sim/germs";
import {
  BOTS,
  CHARGE_BOTS,
  nearestPlacement,
  planFromBots,
  type TurnPlanner,
} from "../sim/battle/bots";
import { availableCharges } from "../sim/battle/chargeOrder";
import { RULES_112_OFF } from "../sim/battle/testSupport";
import { engulfsByGerm, isBigGerm, wallOffPreview } from "../sim/battle/orders";
import { battleStatus } from "../sim/battle/outcome";
import { bodyWallsOffNow } from "../sim/battle/carried";
import { placeSwarms } from "../sim/battle/placement";
import { resolveTurn } from "../sim/battle/resolve";
import { PARAMS } from "../sim/params";
import { rngFromSeed } from "../sim/rng";
import { battleFromLoadout } from "../sim/battle/setup";
import {
  defaultSeedFor,
  firstBoardLoadout,
  loadScenario,
  SCENARIO_NAMES,
  type ScenarioName,
} from "../sim/scenarios";
import type { BattleState, Intent, SimEvent } from "../sim/types";
import { incomingKey } from "./arrivalModel";
import {
  COACH_CATALOGUE,
  coachMark,
  START_COACH,
  type CoachInput,
  type CoachMarkId,
  type CoachMode,
  type CoachState,
  visibleFlame,
} from "./coachModel";
import type { OrderUi } from "./controller";

// The coach's guard against drift (#110). It plays the named scenarios and a spread of bot battles,
// collects every mechanic the player meets, and checks that each one has a catalogue mark that
// would show for it. A mechanic is named by the id of the mark that teaches it. Mechanics with no
// mark yet go in KNOWN_GAPS, which #111 emptied: a new mechanic lands there only with an issue for
// its mark.

/** Mechanics the game has and the coach does not teach yet. A mark with one of these ids fails the test until it is taken off this list. */
const KNOWN_GAPS = [] as const satisfies readonly string[];

type KnownGap = (typeof KNOWN_GAPS)[number];

/** A mechanic the player can meet in a fight: a mark's id, or a known gap. */
type Mechanic = CoachMarkId | KnownGap;

/**
 * What each event shows the player. Keyed by every event type, so a new kind of event does not
 * compile until it is sorted here: into a mechanic, or into none when it is the visible result of
 * a mechanic taught elsewhere.
 */
const EVENT_MECHANICS: {
  readonly [T in SimEvent["type"]]: (
    e: Extract<SimEvent, { type: T }>,
    i: CoachInput,
  ) => readonly Mechanic[];
} = {
  // A move the player ordered (giveOrder).
  SwarmMoved: () => [],
  Engulfed: (e, i) =>
    e.wall === "sealed"
      ? i.battle.meds.glow > 0
        ? ["shell", "shellMedicine"]
        : ["shell"]
      : [],
  Bitten: () => ["bite"],
  // The pair mark says what its fight heat does.
  Paired: () => ["pair"],
  // The end of a swallow or a charge.
  Killed: () => [],
  // What a swallow or a charge left in a swarm.
  Loaded: () => [],
  // A carried, shelled germ rolled to be finished.
  ResidualKill: () => ["shell"],
  Grew: () => ["grow"],
  Spread: () => ["spread"],
  Spored: () => ["spore"],
  // A swarm stood where a spread or spore would land.
  Blocked: (e) => [e.intent],
  Arrived: () => ["incoming"],
  ArrivalBlocked: () => ["incoming"],
  // An order the player gave, or the body's own (#112), which the mark the turn before teaches.
  Walled: (e) => (e.byBody ? ["wallsOffSoon"] : ["wallOff"]),
  // Breakouts are off in every kind (#112), so no player meets them; turning them on needs a mark.
  BrokeOut: () => [],
  BreakoutBlocked: () => [],
  InflammationChanged: () => ["heat"],
  TissueDamaged: () => ["heat"],
  Revealed: () => ["hiddenGerm"],
  // A charge the player ordered (charge, placeCharge).
  ChargeUsed: () => [],
};

/** What each telegraphed intent shows on the board. Keyed by every intent type, like EVENT_MECHANICS. */
const INTENT_MECHANICS: {
  readonly [T in Intent["type"]]: readonly Mechanic[];
} = {
  grow: ["telegraph"],
  spread: ["telegraph"],
  spore: ["telegraph"],
  stall: ["stall"],
};

const visibleGerms = (b: BattleState) => b.germs.filter((p) => !p.hidden);

/** The pending orders' valid engulfs, by germ: one swarm on a big germ bites it, two or more pair. */
const engulfs = (i: CoachInput) => engulfsByGerm(i.battle, i.ui.orders);

/** What the board, the order UI and the stage show the player, beyond events and intents. */
const STATE_MECHANICS: readonly (readonly [
  (i: CoachInput) => boolean,
  readonly Mechanic[],
])[] = [
  [(i) => i.mode === "placing", ["vessels"]],
  [
    (i) =>
      i.mode === "placing" && i.unplaced > 0 && i.unplaced < PARAMS.swarmCount,
    ["placeSwarm", "pickUp"],
  ],
  [(i) => i.mode === "placing" && i.unplaced === 0, ["placeButton"]],
  [
    (i) => i.mode === "planning" && i.battle.swarms.some((s) => !s.busyTurns),
    ["pickSwarm"],
  ],
  [
    (i) =>
      i.ui.selected !== null &&
      !i.ui.orders.some((o) => o.swarmId === i.ui.selected),
    ["giveOrder"],
  ],
  [(i) => i.ui.orders.length > 0 || i.ui.chargeOrder !== null, ["playTurn"]],
  [
    (i) => visibleGerms(i.battle).some((p) => wallOf(p) === "sealed"),
    ["tryShell"],
  ],
  [(i) => i.battle.meds.glow > 0, ["medication"]],
  [(i) => availableCharges(i.battle).length > 0, ["charge"]],
  [(i) => i.ui.charge !== null, ["placeCharge"]],
  [(i) => incomingKey(i.battle).incoming, ["incoming"]],
  [
    (i) => visibleGerms(i.battle).some((p) => isBigGerm(i.battle, p)),
    ["bigGerm"],
  ],
  [
    (i) =>
      engulfs(i).some(
        (g) => g.swarmIds.length === 1 && isBigGerm(i.battle, g.germ),
      ),
    ["bite"],
  ],
  [(i) => engulfs(i).some((g) => g.swarmIds.length > 1), ["pair"]],
  [(i) => i.battle.swarms.some((s) => s.busyTurns > 0), ["busySwarm"]],
  [(i) => i.ui.orders.some((o) => o.type === "wallOff"), ["wallOff"]],
  // A granuloma on the board: one the player walled off, or (#112) one the body did.
  [
    (i) => i.battle.granulomas.length > 0 && i.battle.settings.wallOffOrder,
    ["wallOff"],
  ],
  [
    (i) => i.battle.granulomas.length > 0 && !i.battle.settings.wallOffOrder,
    ["wallsOffSoon"],
  ],
  // A load label says "walls off" (#112).
  [
    (i) => i.battle.swarms.some((w) => bodyWallsOffNow(i.battle, w)),
    ["wallsOffSoon"],
  ],
  // A picked loaded swarm with no order yet: the battle bar offers Wall off.
  [
    (i) =>
      i.wallOffOffered &&
      i.ui.selected !== null &&
      !i.ui.orders.some((o) => o.swarmId === i.ui.selected) &&
      wallOffPreview(i.battle, i.ui.selected)?.reason === null,
    ["wallOff"],
  ],
  [(i) => i.battle.board.tiles.some((t) => t.inflammation > 0), ["heat"]],
  // A corner flame, as the forecast paints it once an order is pending.
  [(i) => i.mode === "planning" && visibleFlame(i), ["heatForecast"]],
];

/** Every mechanic this input shows the player. */
function mechanicsIn(i: CoachInput): Set<Mechanic> {
  const found = new Set<Mechanic>();
  const add = (ms: readonly Mechanic[]) => ms.forEach((m) => found.add(m));
  for (const e of i.events) {
    const mechanicsOf = EVENT_MECHANICS[e.type] as (
      e: SimEvent,
      i: CoachInput,
    ) => readonly Mechanic[];
    add(mechanicsOf(e, i));
  }
  if (i.mode !== "placing")
    for (const intent of i.battle.intents) add(INTENT_MECHANICS[intent.type]);
  for (const [shows, ms] of STATE_MECHANICS) if (shows(i)) add(ms);
  return found;
}

const NO_UI: OrderUi = {
  orders: [],
  selected: null,
  charge: null,
  chargeOrder: null,
};

const snapshot = (
  battle: BattleState,
  mode: CoachMode,
  events: readonly SimEvent[],
  ui: Partial<OrderUi> = {},
  unplaced = 0,
): CoachInput => ({
  battle,
  ui: { ...NO_UI, ...ui },
  mode,
  events,
  pointer: "tap",
  wallOffOffered: true,
  unplaced,
});

/**
 * One fight played by `planner`, as the coach would see it: the placement stage as each swarm goes
 * on a vessel and one is picked back up; then on each planning turn the board with nothing picked,
 * each free swarm picked, each charge picked, and the turn's orders queued; and the board when the
 * fight is over. Events are the last turn's (or what
 * Place revealed), as the controller offers them.
 */
function playedFight(
  start: BattleState,
  planner: TurnPlanner,
  seed: number,
): CoachInput[] {
  const seen: CoachInput[] = [];
  let battle = start;
  let events: readonly SimEvent[] = [];
  if (battle.placing) {
    // One swarm on a vessel at a time, then one picked back up.
    for (let left = PARAMS.swarmCount; left >= 0; left--)
      seen.push(snapshot(battle, "placing", events, {}, left));
    seen.push(snapshot(battle, "placing", events, { selected: "s1" }, 1));
    ({ state: battle, events } = placeSwarms(battle, nearestPlacement(battle)));
  }
  // The players' own random stream, seeded as playBattle seeds it.
  const rng = { state: rngFromSeed(seed * 7919 + 1) };
  while (!battleStatus(battle).over) {
    const plan = planner.planTurn(battle, rng);
    seen.push(snapshot(battle, "planning", events));
    for (const s of battle.swarms)
      if (!s.busyTurns)
        seen.push(snapshot(battle, "planning", events, { selected: s.id }));
    for (const charge of availableCharges(battle))
      seen.push(snapshot(battle, "planning", events, { charge }));
    seen.push(
      snapshot(battle, "planning", events, {
        orders: plan.orders,
        chargeOrder: plan.charge,
      }),
    );
    ({ state: battle, events } = resolveTurn(battle, plan.orders, plan.charge));
  }
  seen.push(snapshot(battle, "over", events));
  return seen;
}

/** The players: the per-swarm bots that play placement, pairs, bites and walling off, with and without charges. */
const PLANNERS: readonly TurnPlanner[] = [
  planFromBots(BOTS.engulfAll!),
  planFromBots(BOTS.leakyOnly!),
  planFromBots(BOTS.wallIdle!),
  planFromBots(BOTS.careful!),
  planFromBots(BOTS.careful!, CHARGE_BOTS.eager),
  planFromBots(BOTS.saveForCharge!, CHARGE_BOTS.eager),
  planFromBots(BOTS.random!, CHARGE_BOTS.eager),
];

const SEEDS = [1, 2];

/**
 * The fights: every named scenario at its own seed and two more, the first board with a hidden
 * mold reservoir (no named scenario has one), and the first board with the wall-off order on.
 */
const FIGHTS: readonly { start: BattleState; seed: number }[] = [
  ...SCENARIO_NAMES.flatMap((name: ScenarioName) =>
    [defaultSeedFor(name), ...SEEDS].map((seed) => ({
      start: loadScenario(name, seed)!,
      seed,
    })),
  ),
  ...SEEDS.map((seed) => ({
    start: battleFromLoadout({
      ...firstBoardLoadout(seed),
      reservoirs: [{ kind: "aspergillus", size: 2, hidden: true }],
    }),
    seed,
  })),
  // The wall-off order, off in every kind since #112 but still a setting.
  ...SEEDS.map((seed) => {
    const b = battleFromLoadout(firstBoardLoadout(seed));
    return {
      start: { ...b, settings: { ...b.settings, ...RULES_112_OFF } },
      seed,
    };
  }),
];

/** Every input the coach would see across the fights and the bots, with what each shows. */
const SWEEP: readonly { input: CoachInput; mechanics: Set<Mechanic> }[] =
  FIGHTS.flatMap(({ start, seed }) =>
    PLANNERS.flatMap((planner) => playedFight(start, planner, seed)),
  ).map((input) => ({ input, mechanics: mechanicsIn(input) }));

const MET = new Set(SWEEP.flatMap(({ mechanics }) => [...mechanics]));

const markIds = (): readonly CoachMarkId[] => COACH_CATALOGUE.map((m) => m.id);

const isMarkId = (m: string): m is CoachMarkId =>
  (markIds() as readonly string[]).includes(m);

/** Marks that stand down once another mark has taught their mechanic: a bite or a pair says what a big germ takes. */
const ALSO_TAUGHT_BY: Partial<Record<CoachMarkId, readonly CoachMarkId[]>> = {
  bigGerm: ["bite", "pair"],
};

/** A coach that has seen every mark but this one (and the marks that also teach it), so priority cannot hide it. */
const onlyUnseen = (id: CoachMarkId): CoachState => {
  const unseen = [id, ...(ALSO_TAUGHT_BY[id] ?? [])];
  return {
    ...START_COACH,
    seen: markIds().filter((m) => !unseen.includes(m)),
  };
};

const isGap = (m: Mechanic): m is KnownGap =>
  (KNOWN_GAPS as readonly string[]).includes(m);

describe("every mechanic the player meets has a coach mark", () => {
  it.each([...MET].filter((m) => !isGap(m)))(
    "%s has a mark that shows where the player meets it",
    (m) => {
      if (!isMarkId(m)) expect.fail(`${m} has no mark in the catalogue`);
      const shows = SWEEP.some(
        ({ input, mechanics }) =>
          mechanics.has(m) && coachMark(onlyUnseen(m), input)?.id === m,
      );
      expect(shows, `no fight showed the ${m} mark`).toBe(true);
    },
  );

  it("meets every mark's mechanic somewhere in the sweep", () => {
    expect(markIds().filter((id) => !MET.has(id))).toEqual([]);
  });
});

describe("the known gaps", () => {
  it.each(KNOWN_GAPS)(
    "%s still has no mark (take it off the list once it does)",
    (gap) => {
      expect(isMarkId(gap)).toBe(false);
    },
  );

  it("are all met in the sweep, so the list holds only real gaps", () => {
    expect(KNOWN_GAPS.filter((g) => !MET.has(g))).toEqual([]);
  });
});
