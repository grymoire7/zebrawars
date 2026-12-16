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
  const vessels = [{ at: { x: 1, y: 1 }, by: null, label: "Vessel 1,1: free" }];

  it("gives the placement instruction while the swarms are placed", () => {
    expect(dockPrompt({ ...model, placement: { vessels } })).toBe(
      PLACEMENT_PROMPT,
    );
  });

  it("asks for orders once the fight is on", () => {
    expect(dockPrompt({ ...model, placement: null })).not.toBe(
      PLACEMENT_PROMPT,
    );
  });
});
