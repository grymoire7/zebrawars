import { describe, expect, it } from "vitest";
import type { Loadout } from "../life/loadout";
import type { Coord } from "../types";
import { validateBattle } from "../validate";
import { PLACE_FIRST, resolveTurn, turnProblems } from "./resolve";
import { battleFromLoadout } from "./setup";
import { PLACEMENT_PROBLEM, placementProblems, placeSwarms } from "./placement";

// Rule (#89): with placement on (the battle's settings name vessels), a battle opens in a
// placement stage. The germs and the turn-1 telegraph are on the board, the swarms are not, and
// turn 1 waits until the player has put each swarm on a vessel.

const at = (x: number, y: number): Coord => ({ x, y });

function loadout(over: Partial<Loadout> = {}): Loadout {
  return {
    schema: 1,
    scenario: "placement",
    seed: 3,
    medLevel: 0,
    exposures: [
      { kind: "strep", size: 2, at: at(3, 0) },
      { kind: "staph", size: 2, at: at(6, 3) },
    ],
    load: 0,
    reservoirs: [],
    doctorVisit: false,
    energy: 0,
    residualKillChance: 0,
    handPlaced: true,
    ...over,
  };
}

describe("the placement stage", () => {
  it("opens with the germs and their telegraph on the board and no swarm", () => {
    const b = battleFromLoadout(loadout());
    expect(b.swarms).toEqual([]);
    expect(b.germs.map((p) => p.at)).toEqual([at(3, 0), at(6, 3)]);
    expect(b.intents.map((i) => i.germId)).toEqual(["p1", "p2"]);
    expect(b.turn).toBe(1);
    expect(validateBattle(b)).toEqual([]);
  });

  it("refuses turn 1 until the swarms are placed", () => {
    const b = battleFromLoadout(loadout());
    expect(turnProblems(b, [])).toEqual([PLACE_FIRST]);
    expect(() => resolveTurn(b, [])).toThrow(PLACE_FIRST);
  });

  it("has no problem with one swarm on each of three vessels", () => {
    const b = battleFromLoadout(loadout());
    expect(placementProblems(b, [at(1, 5), at(3, 3), at(5, 5)])).toEqual([]);
  });

  it("names a tile that is not a vessel", () => {
    const b = battleFromLoadout(loadout());
    expect(placementProblems(b, [at(1, 5), at(3, 3), at(4, 5)])).toEqual([
      PLACEMENT_PROBLEM.notVessel("s3", at(4, 5)),
    ]);
  });

  it("names two swarms on one vessel", () => {
    const b = battleFromLoadout(loadout());
    expect(placementProblems(b, [at(1, 5), at(1, 5), at(5, 5)])).toEqual([
      PLACEMENT_PROBLEM.shared("s2", at(1, 5)),
    ]);
  });

  it("names every swarm still missing", () => {
    const b = battleFromLoadout(loadout());
    expect(placementProblems(b, [null, at(3, 3)])).toEqual([
      PLACEMENT_PROBLEM.missing("s1"),
      PLACEMENT_PROBLEM.missing("s3"),
    ]);
  });

  it("names a vessel a germ already stands on", () => {
    const b = battleFromLoadout(
      loadout({ exposures: [{ kind: "strep", size: 1, at: at(5, 1) }] }),
    );
    expect(placementProblems(b, [at(5, 1), at(3, 3), at(5, 5)])).toEqual([
      PLACEMENT_PROBLEM.taken("s1", at(5, 1)),
    ]);
  });

  it("has nothing to place once the battle is past its placement stage", () => {
    const b = battleFromLoadout(loadout({ fixedStarts: true }));
    expect(placementProblems(b, [at(1, 5), at(3, 3), at(5, 5)])).toEqual([
      PLACEMENT_PROBLEM.notPlacing,
    ]);
  });

  it("puts each swarm on its vessel, unloaded and free, and turn 1 can start", () => {
    const b = battleFromLoadout(loadout());
    const { state, events } = placeSwarms(b, [at(5, 5), at(1, 1), at(3, 3)]);
    expect(state.swarms).toEqual([
      { id: "s1", at: at(5, 5), load: [], busyTurns: 0 },
      { id: "s2", at: at(1, 1), load: [], busyTurns: 0 },
      { id: "s3", at: at(3, 3), load: [], busyTurns: 0 },
    ]);
    expect(events).toEqual([]);
    expect(validateBattle(state)).toEqual([]);
    expect(turnProblems(state, [])).toEqual([]);
    expect(resolveTurn(state, []).state.turn).toBe(2);
  });

  it("refuses a placement with problems, listing them", () => {
    const b = battleFromLoadout(loadout());
    expect(() => placeSwarms(b, [at(1, 5), at(1, 5)])).toThrow(
      PLACEMENT_PROBLEM.missing("s3"),
    );
  });

  it("rolls nothing: every placement meets the same germs on the same dice", () => {
    // Neither placement stands in the germs' way, so only the dice could tell them apart.
    const b = battleFromLoadout(loadout());
    const one = placeSwarms(b, [at(1, 5), at(3, 3), at(5, 5)]).state;
    const two = placeSwarms(b, [at(1, 1), at(5, 1), at(5, 5)]).state;
    expect(one.intents).toEqual(b.intents);
    expect(two.intents).toEqual(b.intents);
    const next = (s: typeof b) => resolveTurn(s, []).state;
    expect(next(one).germs).toEqual(next(two).germs);
    expect(next(one).intents).toEqual(next(two).intents);
    expect(next(one).intents.length).toBeGreaterThan(0);
  });

  it("reveals a hidden germ next to a placed swarm, as a step beside it does", () => {
    // The hidden mold at 1,4 sits next to the vessel at 1,5 and three steps from 1,1 and 3,3.
    const b = battleFromLoadout(
      loadout({
        reservoirs: [
          { kind: "aspergillus", size: 2, hidden: true, at: at(1, 4) },
        ],
      }),
    );
    expect(b.germs[2]).toMatchObject({ id: "p3", hidden: true });

    const far = placeSwarms(b, [at(1, 1), at(5, 1), at(5, 5)]);
    expect(far.state.germs[2]?.hidden).toBe(true);
    expect(far.events).toEqual([]);

    const near = placeSwarms(b, [at(1, 1), at(3, 3), at(1, 5)]);
    expect(near.state.germs[2]).toMatchObject({ id: "p3", hidden: false });
    expect(near.events).toEqual([
      {
        type: "Revealed",
        germId: "p3",
        at: at(1, 4),
        kind: "aspergillus",
        size: 2,
        swarmId: "s3",
      },
    ]);
    // Found after the telegraph was rolled, it does nothing on turn 1, as after a step.
    expect(near.state.intents).toEqual(b.intents);
    expect(validateBattle(near.state)).toEqual([]);
  });

  it("starts the swarms on their fixed tiles with placement off", () => {
    const b = battleFromLoadout(loadout({ fixedStarts: true }));
    expect(turnProblems(b, [])).toEqual([]);
    expect(b.swarms.map((s) => s.at)).toEqual([at(1, 6), at(3, 6), at(5, 6)]);
  });
});
