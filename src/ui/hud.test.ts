import { describe, expect, it } from "vitest";
import { PLACEMENT_PROMPT } from "../app/placementModel";
import { dockPrompt } from "./hud";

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
