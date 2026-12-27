import { describe, expect, it } from "vitest";
import {
  ENTERED_AT_VESSELS_KEY_TEXT,
  PLACE_LABEL,
  PLACEMENT_PROMPT,
  placementKeyText,
  VESSEL_KEY_TEXT,
} from "../app/placementModel";
import {
  BUSY_PROMPT,
  dockPrompt,
  endTurnLabel,
  offeredCharges,
  PLAY_TURN_LABEL,
  SWARM_KEY_TEXT,
  swarmKeyRows,
  WALLS_OFF_KEY_TEXT,
} from "./hud";

describe("the battle bar's prompt", () => {
  const model = {
    playback: { playing: false, speed: 1 as const, canReplay: false, turn: 1 },
    charges: [],
    noTargets: false,
    wall: null,
    over: false,
    orders: [],
  };

  it("gives the placement instruction while the swarms are placed", () => {
    expect(dockPrompt({ ...model, placing: true })).toBe(PLACEMENT_PROMPT);
  });

  it("says Choose, not Tap, when the last input was a key", () => {
    const swarm = { swarmId: "s1", label: "", ready: false, idle: false };
    const picked = { charge: "strong", label: "", count: 1, selected: true };
    const keys = { ...model, byKey: true };
    const prompts = [
      dockPrompt({ ...keys, placing: true }),
      dockPrompt({ ...keys, charges: [picked] }),
      dockPrompt(keys),
      dockPrompt({
        ...keys,
        orders: [{ ...swarm, busy: false, selected: true }],
      }),
    ];
    for (const p of prompts) {
      expect(p).toMatch(/\bchoose\b/i);
      expect(p).not.toMatch(/\b(tap|click)\b/i);
    }
  });

  it("asks for orders once the fight is on", () => {
    expect(dockPrompt({ ...model, placing: false })).not.toBe(PLACEMENT_PROMPT);
  });

  it("does not ask for an order from a busy swarm (#102)", () => {
    const swarm = { swarmId: "s1", label: "", ready: false, idle: false };
    const order = (busy: boolean) => ({ ...swarm, busy, selected: true });
    expect(
      dockPrompt({
        ...model,
        placing: false,
        orders: [order(true)],
      }),
    ).toBe(BUSY_PROMPT);
    expect(
      dockPrompt({
        ...model,
        placing: false,
        orders: [order(false)],
      }),
    ).not.toBe(BUSY_PROMPT);
  });
});

describe("the main button's label", () => {
  it("says Place while the swarms are placed", () => {
    expect(
      endTurnLabel({ placing: true, over: false, turn: 1, maxTurns: 6 }),
    ).toBe(PLACE_LABEL);
  });

  it("counts the turns on Play Turn, so the turns left show in the battle bar", () => {
    expect(
      endTurnLabel({ placing: false, over: false, turn: 2, maxTurns: 6 }),
    ).toBe(`${PLAY_TURN_LABEL} 2 of 6`);
  });

  it("drops the count once the fight is over, which names no turn to play", () => {
    // Over after 3 turns: the battle's turn is already 4.
    expect(
      endTurnLabel({ placing: false, over: true, turn: 4, maxTurns: 6 }),
    ).toBe(PLAY_TURN_LABEL);
  });
});

describe("the Key's swarm rows", () => {
  const swarm = { icon: "swarm", text: SWARM_KEY_TEXT };

  it("say what a swarm is, with its picture, even with placement off", () => {
    expect(swarmKeyRows({})).toEqual([swarm]);
    expect(swarmKeyRows({ placementMoveRange: null })).toEqual([swarm]);
  });

  it("show the vessel's picture and explain placement while the swarms are placed", () => {
    expect(swarmKeyRows({ vessels: true, placementMoveRange: 2 })).toEqual([
      swarm,
      { icon: "vessel", text: VESSEL_KEY_TEXT },
      { icon: null, text: placementKeyText(2) },
    ]);
  });

  it("say where the swarms came in once the fight is on, without the vessel's picture or the steps", () => {
    expect(swarmKeyRows({ vessels: false, placementMoveRange: 2 })).toEqual([
      swarm,
      { icon: null, text: ENTERED_AT_VESSELS_KEY_TEXT },
    ]);
  });

  it("name the battle's move range while the swarms are placed", () => {
    expect(placementKeyText(2)).toMatch(/\b2 tiles\b/);
    expect(placementKeyText(3)).toMatch(/\b3 tiles\b/);
  });
});

describe("the charges the bar keeps a place for", () => {
  const bact = { charge: "antibacterial", label: "Kill bacteria" };
  const mold = { charge: "antifungal", label: "Kill mold" };
  const keys = (m: ReadonlyMap<string, string>) => [...m.keys()];

  it("keeps a spent charge, so its button stays in place disabled", () => {
    const first = offeredCharges(new Map(), [bact, mold], 1);
    expect(keys(offeredCharges(first, [mold], 3))).toEqual([
      "antibacterial",
      "antifungal",
    ]);
  });

  it("forgets the spent ones when the fight starts over at turn 1", () => {
    const spent = offeredCharges(
      offeredCharges(new Map(), [bact, mold], 1),
      [],
      4,
    );
    // While the swarms are placed no charge is offered.
    expect(keys(offeredCharges(spent, [], 1))).toEqual([]);
    expect(keys(offeredCharges(spent, [mold], 1))).toEqual(["antifungal"]);
  });
});

describe("the Key's row for the body's wall-off (#112)", () => {
  it("explains the walls off tag while a swarm shows it", () => {
    const row = { icon: null, text: WALLS_OFF_KEY_TEXT };
    expect(
      swarmKeyRows({ placementMoveRange: 2, wallsOff: true }),
    ).toContainEqual(row);
    expect(
      swarmKeyRows({ placementMoveRange: null, wallsOff: true }),
    ).toContainEqual(row);
    expect(swarmKeyRows({ placementMoveRange: 2 })).not.toContainEqual(row);
  });
});
