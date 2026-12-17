import { describe, expect, it } from "vitest";
import {
  ENTERED_AT_VESSELS_KEY_TEXT,
  PLACEMENT_PROMPT,
  placementKeyText,
  VESSEL_KEY_TEXT,
} from "../app/placementModel";
import { dockPrompt, swarmKeyRows } from "./hud";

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

  it("asks for orders once the fight is on", () => {
    expect(dockPrompt({ ...model, placing: false })).not.toBe(PLACEMENT_PROMPT);
  });
});

describe("the Key's swarm rows", () => {
  it("are empty with placement off, so the Key is unchanged", () => {
    expect(swarmKeyRows({})).toEqual([]);
    expect(swarmKeyRows({ placementMoveRange: null })).toEqual([]);
  });

  it("show the vessel mark and explain placement while the swarms are placed", () => {
    expect(swarmKeyRows({ vessels: true, placementMoveRange: 2 })).toEqual([
      { vesselMark: true, text: VESSEL_KEY_TEXT },
      { vesselMark: false, text: placementKeyText(2) },
    ]);
  });

  it("say where the swarms came in once the fight is on, without the vessel mark or the steps", () => {
    expect(swarmKeyRows({ vessels: false, placementMoveRange: 2 })).toEqual([
      { vesselMark: false, text: ENTERED_AT_VESSELS_KEY_TEXT },
    ]);
  });

  it("name the battle's move range while the swarms are placed", () => {
    expect(placementKeyText(2)).toMatch(/\b2 tiles\b/);
    expect(placementKeyText(3)).toMatch(/\b3 tiles\b/);
  });
});
