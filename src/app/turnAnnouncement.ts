import { germCountList } from "../sim/germNames";
import type { GermKindId } from "../sim/germs";
import type { BattleState, Contained, SimEvent, SwarmId } from "../sim/types";
import { playedOutLine } from "./info";

/**
 * What a turn did, for screen readers (#116): the board shows it to everyone else. Short enough to
 * listen to, so repeated events are combined and germs go by name; no ids, no coordinates.
 */
export const TURN_COPY = {
  turn: (n: number) => `Turn ${n}:`,
  turns: (from: number, to: number) => `Turns ${from} to ${to}:`,
  /** Nothing else to say. (Not "all quiet": that is a skirmish's grade.) */
  quiet: "Nothing to report.",
  moved: (n: number) => `${n} ${n === 1 ? "swarm" : "swarms"} moved.`,
  found: (germs: string) => `Found ${germs} in hiding.`,
  chargeKilled: (germs: string) => `Your charge killed ${germs}.`,
  bitten: (germs: string) => `Bit ${germs} down a size.`,
  paired: (germs: string) => `Fought ${germs} as a pair.`,
  engulfKilled: (germs: string) => `Engulfed and killed ${germs}.`,
  engulfed: (germs: string) => `Engulfed ${germs}.`,
  diedInside: (germs: string) => `${germs} died inside your swarms.`,
  walled: (germs: string) => `Walled off ${germs} in a granuloma.`,
  bodyWalled: (germs: string) =>
    `Your body walled off ${germs} in a granuloma.`,
  stillAlive: (germs: string) => `Still alive inside your swarms: ${germs}.`,
  brokeOut: (germs: string) => `${germs} broke out of your swarms.`,
  breakoutBlocked: "Your swarms stopped a breakout.",
  grew: (germs: string) => `${germs} grew.`,
  spread: (germs: string) => `${germs} spread.`,
  spored: (germs: string) => `${germs} released spores.`,
  blocked: (germs: string) => `Your swarms blocked ${germs}.`,
  arrived: (germs: string) => `${germs} arrived.`,
  arrivalDied: (germs: string) => `${germs} died on arrival at your swarms.`,
  arrivalDelayed: (germs: string) => `${germs} could not get in yet.`,
  tissue: (lost: number, left: number) =>
    `Lost ${lost} tissue health, ${left} left.`,
} as const;

/** The announcement for the turn played from `before`, or for the turns up to `to` (Skip ahead). */
export function turnAnnouncement(
  before: BattleState,
  events: readonly SimEvent[],
  to = before.turn,
): string {
  const from = before.turn;
  return [
    from === to ? TURN_COPY.turn(from) : TURN_COPY.turns(from, to),
    ...orQuiet(sentences(before, events)),
  ].join(" ");
}

/** The announcement for a swallowed-germ wait played out without asking, up to turn `to` (#103). */
export const playedOutAnnouncement = (
  before: BattleState,
  events: readonly SimEvent[],
  to: number,
): string =>
  [playedOutLine(before.turn, to), ...sentences(before, events)].join(" ");

/** The announcement for what Place revealed beside the vessels. */
export const revealAnnouncement = (
  before: BattleState,
  events: readonly SimEvent[],
): string => sentences(before, events).join(" ");

const orQuiet = (said: string[]) =>
  said.length > 0 ? said : [TURN_COPY.quiet];

type Tally = Map<GermKindId, number>;

/** The sentences that count germs (TURN_COPY keys), in the order they are said. */
const COUNTED = [
  "found",
  "chargeKilled",
  "bitten",
  "paired",
  "engulfKilled",
  "engulfed",
  "diedInside",
  "walled",
  "bodyWalled",
  "stillAlive",
  "brokeOut",
  "grew",
  "spread",
  "spored",
  "blocked",
  "arrived",
  "arrivalDied",
  "arrivalDelayed",
] as const;

const add = (tally: Tally, kind: GermKindId, n = 1) =>
  void tally.set(kind, (tally.get(kind) ?? 0) + n);

/** The kinds in `load` that are no longer in `after`. */
function missing(
  load: readonly Contained[],
  after: readonly Contained[],
): GermKindId[] {
  const left = after.map((g) => g.kind);
  return load.flatMap(({ kind }) => {
    const i = left.indexOf(kind);
    if (i < 0) return [kind];
    left.splice(i, 1);
    return [];
  });
}

/** One sentence per kind of thing that happened, roughly in the order a turn plays. */
function sentences(before: BattleState, events: readonly SimEvent[]): string[] {
  // Most events carry only a germ's id or a swarm's: follow what each id is and carries.
  const kinds = new Map(before.germs.map((g) => [g.id, g.kind]));
  const loads = new Map<SwarmId, readonly Contained[]>(
    before.swarms.map((s) => [s.id, s.load]),
  );
  const loadOf = (id: SwarmId) => loads.get(id) ?? [];
  const tallies = Object.fromEntries(
    COUNTED.map((name) => [name, new Map()]),
  ) as Record<(typeof COUNTED)[number], Tally>;
  const count = (tally: Tally, germId: string) => {
    const kind = kinds.get(germId);
    if (kind) add(tally, kind);
  };
  const moved = new Set<SwarmId>();
  /** Germs engulfed and not killed so far. */
  const swallowed = new Set<string>();
  let chargedLoad = false;
  let survived = false;
  let breakoutBlocked = false;
  let tissueLost = 0;
  let tissueLeft = before.tissueHealth;

  for (const e of events) {
    switch (e.type) {
      case "SwarmMoved":
        moved.add(e.swarmId);
        break;
      case "Revealed":
        kinds.set(e.germId, e.kind);
        add(tallies.found, e.kind);
        break;
      case "ChargeUsed":
        // A germ target is said by its Killed, a load by the Loaded that follows.
        chargedLoad = e.target === "load";
        break;
      case "Bitten":
        count(tallies.bitten, e.germId);
        break;
      case "Paired":
        count(tallies.paired, e.germId);
        break;
      case "Engulfed":
        swallowed.add(e.germId);
        break;
      case "Killed":
        swallowed.delete(e.germId);
        count(
          e.cause === "charge" ? tallies.chargeKilled : tallies.engulfKilled,
          e.germId,
        );
        break;
      case "ResidualKill":
        // A success is said by the Killed or Loaded that follows.
        if (!e.success) survived = true;
        break;
      case "Loaded":
        for (const kind of missing(loadOf(e.swarmId), e.load))
          add(chargedLoad ? tallies.chargeKilled : tallies.diedInside, kind);
        chargedLoad = false;
        loads.set(e.swarmId, e.load);
        break;
      case "Walled":
        for (const { kind } of loadOf(e.swarmId))
          add(e.byBody ? tallies.bodyWalled : tallies.walled, kind);
        loads.set(e.swarmId, []);
        break;
      case "BrokeOut": {
        kinds.set(e.germId, e.kind);
        add(tallies.brokeOut, e.kind);
        const load = [...loadOf(e.swarmId)];
        const i = load.findIndex((g) => g.kind === e.kind);
        if (i >= 0) load.splice(i, 1);
        loads.set(e.swarmId, load);
        break;
      }
      case "BreakoutBlocked":
        breakoutBlocked = true;
        break;
      case "Grew":
        count(tallies.grew, e.germId);
        break;
      case "Spread":
      case "Spored": {
        const kind = kinds.get(e.germId);
        if (kind) kinds.set(e.newGermId, kind);
        count(e.type === "Spread" ? tallies.spread : tallies.spored, e.germId);
        break;
      }
      case "Blocked":
        count(tallies.blocked, e.germId);
        break;
      case "Arrived":
        kinds.set(e.germId, e.kind);
        add(tallies.arrived, e.kind);
        break;
      case "ArrivalBlocked":
        add(
          e.fate === "died" ? tallies.arrivalDied : tallies.arrivalDelayed,
          e.kind,
        );
        break;
      case "TissueDamaged":
        tissueLost += e.amount;
        tissueLeft = e.tissueHealth;
        break;
      case "InflammationChanged":
        // Too many tiles to read out; what heat costs is the tissue lost.
        break;
    }
  }

  for (const id of swallowed) count(tallies.engulfed, id);
  if (survived)
    for (const load of loads.values())
      for (const { kind } of load) add(tallies.stillAlive, kind);

  return [
    ...(moved.size > 0 ? [TURN_COPY.moved(moved.size)] : []),
    ...COUNTED.flatMap((name) =>
      tallies[name].size > 0
        ? [TURN_COPY[name](germCountList(tallies[name]))]
        : [],
    ),
    ...(breakoutBlocked ? [TURN_COPY.breakoutBlocked] : []),
    ...(tissueLost > 0 ? [TURN_COPY.tissue(tissueLost, tissueLeft)] : []),
  ];
}
