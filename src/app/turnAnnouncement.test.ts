import { describe, expect, it } from "vitest";
import { duelBoard } from "../sim/battle/testSupport";
import { resolveTurn } from "../sim/battle/resolve";
import type { GermKindId } from "../sim/germs";
import type { BattleState, SimEvent } from "../sim/types";
import { playedOutLine } from "./info";
import {
  playedOutAnnouncement,
  revealAnnouncement,
  TURN_COPY,
  turnAnnouncement,
} from "./turnAnnouncement";

const at = { x: 3, y: 4 };
const to = { x: 4, y: 4 };
const duel = duelBoard(1);
const germ = (id: string, kind: GermKindId, size = 2) => ({
  id,
  kind,
  size,
  at,
  hidden: false,
});
/** p1 and p2 strep, p3 aspergillus; s1 carries a staph. */
const board: BattleState = {
  ...duel,
  turn: 3,
  germs: [germ("p1", "strep"), germ("p2", "strep"), germ("p3", "aspergillus")],
  swarms: duel.swarms.map((s) =>
    s.id === "s1" ? { ...s, load: [{ kind: "staph", size: 1 }] } : s,
  ),
};
const say = (...events: SimEvent[]) => turnAnnouncement(board, events);
const turn3 = (...sentences: string[]) =>
  [TURN_COPY.turn(3), ...sentences].join(" ");
const strep = (n: number) => `${n} Streptococcus`;
const mold = "1 Aspergillus";
const staph = "1 Staphylococcus";

const failed: SimEvent = {
  type: "ResidualKill",
  swarmId: "s2",
  chance: 0.1,
  success: false,
};
const engulfed = (
  germId: string,
  wall: "leaky" | "sealed",
  swarmId = "s2",
): SimEvent => ({ type: "Engulfed", swarmId, germId, wall });
const killed = (germId: string, cause: "engulf" | "charge"): SimEvent => ({
  type: "Killed",
  germId,
  at,
  cause,
});

type EventType = SimEvent["type"];
/** For every event type, turns it happens in and what is said; a new type does not compile without one. */
const CASES: Record<EventType, readonly [SimEvent[], string[]][]> = {
  SwarmMoved: [
    [
      [{ type: "SwarmMoved", swarmId: "s1", path: [at, to] }],
      [TURN_COPY.moved(1)],
    ],
  ],
  Engulfed: [
    [
      [
        engulfed("p3", "sealed"),
        failed,
        {
          type: "Loaded",
          swarmId: "s2",
          load: [{ kind: "aspergillus", size: 2 }],
        },
      ],
      [TURN_COPY.engulfed(mold), TURN_COPY.stillAlive(`${staph} and ${mold}`)],
    ],
  ],
  Bitten: [
    [
      [{ type: "Bitten", swarmId: "s1", germId: "p3", at, size: 2 }],
      [TURN_COPY.bitten(mold)],
    ],
  ],
  Paired: [
    [
      [{ type: "Paired", germId: "p3", at, swarmIds: ["s1", "s2"] }],
      [TURN_COPY.paired(mold)],
    ],
  ],
  Killed: [
    [
      [engulfed("p1", "leaky"), killed("p1", "engulf")],
      [TURN_COPY.engulfKilled(strep(1))],
    ],
  ],
  Loaded: [
    // A carried germ that dies leaves a shorter load.
    [
      [
        { ...failed, swarmId: "s1", success: true },
        { type: "Loaded", swarmId: "s1", load: [] },
      ],
      [TURN_COPY.diedInside(staph)],
    ],
  ],
  ResidualKill: [
    [[{ ...failed, swarmId: "s1" }], [TURN_COPY.stillAlive(staph)]],
  ],
  Grew: [
    [[{ type: "Grew", germId: "p1", size: 3 }], [TURN_COPY.grew(strep(1))]],
  ],
  Spread: [
    [
      [
        {
          type: "Spread",
          germId: "p1",
          newGermId: "p9",
          from: at,
          to,
          size: 1,
          parentSize: 1,
        },
      ],
      [TURN_COPY.spread(strep(1))],
    ],
  ],
  Spored: [
    [
      [
        {
          type: "Spored",
          germId: "p3",
          newGermId: "p9",
          from: at,
          to,
          size: 1,
          parentSize: 1,
        },
      ],
      [TURN_COPY.spored(mold)],
    ],
  ],
  Blocked: [
    [
      [
        {
          type: "Blocked",
          germId: "p1",
          intent: "spread",
          at,
          swarmId: "s1",
        },
      ],
      [TURN_COPY.blocked(strep(1))],
    ],
  ],
  Arrived: [
    [
      [
        {
          type: "Arrived",
          germId: "p9",
          kind: "staph",
          size: 2,
          bonus: 1,
          at,
        },
      ],
      [TURN_COPY.arrived(staph)],
    ],
  ],
  ArrivalBlocked: [
    [
      [
        {
          type: "ArrivalBlocked",
          kind: "strep",
          size: 1,
          at,
          swarmId: "s1",
          fate: "died",
        },
      ],
      [TURN_COPY.arrivalDied(strep(1))],
    ],
    [
      [
        {
          type: "ArrivalBlocked",
          kind: "staph",
          size: 1,
          at,
          swarmId: null,
          fate: "delayed",
        },
      ],
      [TURN_COPY.arrivalDelayed(staph)],
    ],
  ],
  Walled: [
    [
      [
        {
          type: "Walled",
          swarmId: "s1",
          granulomaId: "g1",
          at,
          byBody: true,
        },
      ],
      [TURN_COPY.bodyWalled(staph)],
    ],
    [
      [{ type: "Walled", swarmId: "s1", granulomaId: "g1", at }],
      [TURN_COPY.walled(staph)],
    ],
  ],
  BrokeOut: [
    [
      [
        {
          type: "BrokeOut",
          swarmId: "s1",
          germId: "p9",
          kind: "staph",
          size: 1,
          from: at,
          to,
        },
      ],
      [TURN_COPY.brokeOut(staph)],
    ],
  ],
  BreakoutBlocked: [
    [
      [{ type: "BreakoutBlocked", swarmId: "s1", at, blockedBy: "s2" }],
      [TURN_COPY.breakoutBlocked],
    ],
  ],
  // Heat is not read out, tile by tile or otherwise: its cost to the tissue is.
  InflammationChanged: [
    [[{ type: "InflammationChanged", at, inflammation: 2 }], [TURN_COPY.quiet]],
  ],
  TissueDamaged: [
    [
      [{ type: "TissueDamaged", amount: 2, tissueHealth: 15 }],
      [TURN_COPY.tissue(2, 15)],
    ],
  ],
  Revealed: [
    [
      [
        {
          type: "Revealed",
          germId: "p5",
          at,
          kind: "staph",
          size: 2,
          swarmId: "s1",
        },
      ],
      [TURN_COPY.found(staph)],
    ],
  ],
  ChargeUsed: [
    [
      [
        {
          type: "ChargeUsed",
          charge: "antibacterial",
          target: "germ",
          at,
          germId: "p1",
          swarmId: null,
        },
        killed("p1", "charge"),
      ],
      [TURN_COPY.chargeKilled(strep(1))],
    ],
    [
      [
        {
          type: "ChargeUsed",
          charge: "strong",
          target: "load",
          at,
          germId: null,
          swarmId: "s1",
        },
        { type: "Loaded", swarmId: "s1", load: [] },
      ],
      [TURN_COPY.chargeKilled(staph)],
    ],
  ],
};

/** An internal id (s1, p2, g3) or a tile's coordinates (3,4). */
const INTERNAL = /\b[spg]\d+\b|\d\s*,\s*\d/i;

describe("the turn announcement (#116)", () => {
  for (const [type, cases] of Object.entries(CASES)) {
    it(`says ${type} by germ name, with no ids or coordinates`, () => {
      for (const [events, said] of cases) {
        const text = say(...events);
        expect(text).toBe(turn3(...said));
        expect(text).not.toMatch(INTERNAL);
      }
    });
  }

  it("reads as plain sentences", () => {
    expect(
      say(
        engulfed("p1", "leaky"),
        killed("p1", "engulf"),
        { type: "Grew", germId: "p3", size: 3 },
        { type: "TissueDamaged", amount: 1, tissueHealth: 19 },
      ),
    ).toBe(
      "Turn 3: Engulfed and killed 1 Streptococcus. 1 Aspergillus grew. Lost 1 tissue health, 19 left.",
    );
  });

  it("combines repeated events, naming each germ once", () => {
    const grew = (germId: string): SimEvent => ({
      type: "Grew",
      germId,
      size: 3,
    });
    const move = (swarmId: string): SimEvent => ({
      type: "SwarmMoved",
      swarmId,
      path: [at, to],
    });
    expect(
      say(move("s1"), move("s2"), grew("p1"), grew("p2"), grew("p3")),
    ).toBe(
      turn3(TURN_COPY.moved(2), TURN_COPY.grew(`${strep(2)} and ${mold}`)),
    );
  });

  it("knows a germ that only came up during the turns", () => {
    expect(
      say(
        {
          type: "Arrived",
          germId: "p9",
          kind: "staph",
          size: 1,
          at,
        },
        { type: "Grew", germId: "p9", size: 2 },
      ),
    ).toBe(turn3(TURN_COPY.grew(staph), TURN_COPY.arrived(staph)));
  });

  it("speaks for real turns with no ids or coordinates", () => {
    let b = duelBoard(2);
    for (let i = 0; i < 4; i++) {
      const r = resolveTurn(b);
      const text = turnAnnouncement(b, r.events);
      expect(text.startsWith(TURN_COPY.turn(b.turn))).toBe(true);
      expect(text).not.toMatch(INTERNAL);
      if (r.status.over) break;
      b = r.state;
    }
  });

  it("names the span of skipped turns", () => {
    expect(turnAnnouncement(board, [], 5)).toBe(
      `${TURN_COPY.turns(3, 5)} ${TURN_COPY.quiet}`,
    );
  });

  it("opens a played-out wait with why, and combines its kill rolls", () => {
    const roll: SimEvent = { ...failed, swarmId: "s1" };
    expect(playedOutAnnouncement(board, [roll, roll, roll], 5)).toBe(
      `${playedOutLine(3, 5)} ${TURN_COPY.stillAlive(staph)}`,
    );
  });

  it("says what Place found, with no turn number", () => {
    expect(revealAnnouncement(board, CASES.Revealed[0]![0])).toBe(
      TURN_COPY.found(staph),
    );
  });
});
