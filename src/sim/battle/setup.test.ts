import { describe, expect, it } from "vitest";
import { distance, isAdjacent, sameCoord } from "../board";
import type { Loadout } from "../life/loadout";
import { battleSettings, PARAMS } from "../params";
import {
  duelLoadout,
  firstBoardLoadout,
  loadScenario,
  SCENARIO_LOADOUTS,
  SCENARIO_NAMES,
} from "../scenarios";
import { battleWaves } from "../life/loadout";
import { validateBattle } from "../validate";
import { placeSwarms } from "./placement";
import { resolveTurn } from "./resolve";
import { battleFromLoadout, chargesFor, medStateFor } from "./setup";

const base = (over: Partial<Loadout> = {}): Loadout => ({
  schema: 1,
  scenario: "test",
  seed: 3,
  medLevel: 1,
  exposures: [],
  load: 0,
  reservoirs: [],
  doctorVisit: false,
  energy: 0,
  ...over,
});

describe("chargesFor", () => {
  it("follows the med tiers, with the doctor's strong charge on top", () => {
    const table = [1, 0.8, 0.79, 0.6, 0.4, 0.39, 0.3, 0].map((l) => [
      l,
      chargesFor(l),
    ]);
    expect(table).toEqual([
      [1, { antibacterial: 1, antifungal: 2, strong: 0 }],
      [0.8, { antibacterial: 1, antifungal: 2, strong: 0 }],
      [0.79, { antibacterial: 0, antifungal: 1, strong: 0 }],
      [0.6, { antibacterial: 0, antifungal: 1, strong: 0 }],
      [0.4, { antibacterial: 0, antifungal: 1, strong: 0 }],
      [0.39, { antibacterial: 0, antifungal: 0, strong: 0 }],
      [0.3, { antibacterial: 0, antifungal: 0, strong: 0 }],
      [0, { antibacterial: 0, antifungal: 0, strong: 0 }],
    ]);
    expect(chargesFor(0, true).strong).toBe(PARAMS.meds.doctorStrongCharges);
  });

  it("clamps the level into 0..1 for the glow", () => {
    expect(medStateFor(1.5).glow).toBe(1);
    expect(medStateFor(-1).glow).toBe(0);
    expect(medStateFor(0.6)).toMatchObject({ level: 0.6, glow: 0.6 });
  });
});

describe("battleFromLoadout", () => {
  it("builds every named scenario from its loadout", () => {
    for (const name of SCENARIO_NAMES) {
      expect(battleFromLoadout(SCENARIO_LOADOUTS[name](9))).toEqual(
        loadScenario(name, 9),
      );
    }
  });

  it("keeps first-board as playtested: four germs, full meds, ids p1..p4", () => {
    const b = battleFromLoadout(firstBoardLoadout(1));
    expect(b.germs.map((p) => [p.id, p.kind, p.size])).toEqual([
      ["p1", "strep", 2],
      ["p2", "aspergillus", 3],
      ["p3", "strep", 3],
      ["p4", "strep", 2],
    ]);
    expect(b.nextId).toBe(5);
    expect(b.meds).toEqual({
      level: 1,
      glow: 1,
      charges: { antibacterial: 1, antifungal: 2, strong: 0 },
    });
    expect(b.swarms.map((s) => s.at)).toEqual(PARAMS.setup.swarmStarts);
    expect(b.intents.length).toBeGreaterThan(0);
  });

  it("takes the enemy composition from the exposures, grown by the load", () => {
    const b = battleFromLoadout(
      base({
        exposures: [
          { kind: "aspergillus", size: 1 },
          { kind: "strep", size: 3 },
          { kind: "strep", size: 1 },
        ],
        load: 2,
      }),
    );
    expect(b.germs.map((p) => [p.kind, p.size, p.at, p.hidden])).toEqual([
      ["aspergillus", 3, PARAMS.setup.doors[0], false],
      ["strep", PARAMS.maxGermSize, PARAMS.setup.doors[1], false],
      ["strep", 3, PARAMS.setup.doors[2], false],
    ]);
  });

  describe("a skirmish's missed doses", () => {
    const strep = (x: number) => ({
      kind: "strep" as const,
      size: 1,
      at: { x, y: 0 },
    });
    const skirmish = (load: number) =>
      battleFromLoadout(
        base({
          kind: "skirmish",
          exposures: [strep(1), strep(5)],
          arrivals: [
            { turn: 3, kind: "strep", size: 1, door: { x: 3, y: 1 } },
            { turn: 3, kind: "strep", size: 1, door: { x: 0, y: 2 } },
          ],
          load,
        }),
      );
    const sizes = (b: ReturnType<typeof skirmish>) => ({
      starting: b.germs.map((g) => g.size),
      arriving: b.arrivals.map((a) => a.size),
    });

    it("grows one strep by 1 per missed dose, arrivals first", () => {
      expect(sizes(skirmish(0))).toEqual({
        starting: [1, 1],
        arriving: [1, 1],
      });
      expect(sizes(skirmish(1))).toEqual({
        starting: [1, 1],
        arriving: [2, 1],
      });
      expect(sizes(skirmish(2))).toEqual({
        starting: [1, 1],
        arriving: [2, 2],
      });
      expect(sizes(skirmish(3))).toEqual({
        starting: [2, 1],
        arriving: [2, 2],
      });
    });

    it("gives each arrival its own bonus", () => {
      expect(skirmish(1).arrivals.map((a) => a.bonus ?? 0)).toEqual([1, 0]);
    });
  });

  it("grows every full-battle arrival by the load, capped, and records it", () => {
    const b = battleFromLoadout(
      base({
        exposures: [{ kind: "strep", size: 1 }],
        arrivals: [
          { turn: 3, kind: "strep", size: 1, door: { x: 3, y: 1 } },
          { turn: 3, kind: "staph", size: 3, door: { x: 0, y: 2 } },
        ],
        load: 2,
      }),
    );
    expect(b.germs.map((g) => g.size)).toEqual([3]);
    expect(b.arrivals.map((a) => [a.size, a.bonus])).toEqual([
      [3, 2],
      [PARAMS.maxGermSize, 1],
    ]);
    expect(b.missedDoses).toBe(2);
  });

  it("skips taken tiles when placing exposures", () => {
    const b = battleFromLoadout(
      base({
        exposures: [
          { kind: "strep", size: 1, at: PARAMS.setup.doors[1] },
          { kind: "strep", size: 1 },
          { kind: "strep", size: 1 },
        ],
      }),
    );
    expect(b.germs.map((p) => p.at)).toEqual([
      PARAMS.setup.doors[1],
      PARAMS.setup.doors[0],
      PARAMS.setup.doors[2],
    ]);
  });

  it("starts carried reservoirs as hidden germs, capped, away from the swarms", () => {
    const b = battleFromLoadout(
      base({
        exposures: [{ kind: "strep", size: 2 }],
        reservoirs: [
          { kind: "aspergillus", size: 2, hidden: true },
          { kind: "aspergillus", size: 1, hidden: false },
          { kind: "aspergillus", size: 1, hidden: true },
        ],
      }),
    );
    const tokens = b.germs.slice(1);
    expect(tokens).toHaveLength(PARAMS.setup.maxReservoirs);
    expect(tokens.map((p) => [p.id, p.hidden, p.at])).toEqual([
      ["p2", true, PARAMS.setup.reservoirTiles[0]],
      ["p3", false, PARAMS.setup.reservoirTiles[1]],
    ]);
    for (const t of tokens)
      expect(b.swarms.some((s) => isAdjacent(s.at, t.at))).toBe(false);
    // Hidden tokens get no telegraph.
    expect(b.intents.map((i) => i.germId)).not.toContain("p2");
    expect(validateBattle(b)).toEqual([]);
  });

  it("starts a token placed next to a swarm visible", () => {
    const b = battleFromLoadout(
      base({
        exposures: [{ kind: "strep", size: 2 }],
        reservoirs: [
          { kind: "aspergillus", size: 1, hidden: true, at: { x: 1, y: 5 } },
        ],
      }),
    );
    expect(b.germs[1].hidden).toBe(false);
  });

  it("lets a doctor visit reveal every token and add a strong charge", () => {
    const loadout = base({
      exposures: [{ kind: "strep", size: 2 }],
      reservoirs: [{ kind: "aspergillus", size: 2, hidden: true }],
    });
    const without = battleFromLoadout(loadout);
    const withDoctor = battleFromLoadout({ ...loadout, doctorVisit: true });
    expect(without.germs[1].hidden).toBe(true);
    expect(withDoctor.germs[1].hidden).toBe(false);
    expect(withDoctor.meds.charges.strong).toBe(1);
    expect(without.meds.charges.strong).toBe(0);
    expect(withDoctor.intents.map((i) => i.germId)).toContain("p2");
  });

  it("sets the glow and charges from the med level", () => {
    const at = (medLevel: number) =>
      battleFromLoadout(firstBoardLoadout(1, medLevel)).meds;
    expect(at(0.3)).toEqual({
      level: 0.3,
      glow: 0.3,
      charges: { antibacterial: 0, antifungal: 0, strong: 0 },
    });
    expect(at(0.6).charges.antifungal).toBe(1);
  });

  it("uses the residual override and the seed", () => {
    const b = battleFromLoadout(base({ residualKillChance: 0.5 }));
    expect(b.residualKillChance).toBe(0.5);
    expect(battleFromLoadout(base()).residualKillChance).toBe(
      PARAMS.residualKillChance,
    );
    expect(battleFromLoadout(duelLoadout(4))).toEqual(
      battleFromLoadout(duelLoadout(4)),
    );
    expect(battleFromLoadout(duelLoadout(4)).rng).not.toEqual(
      battleFromLoadout(duelLoadout(5)).rng,
    );
  });

  it("throws on a loadout that cannot make a valid board", () => {
    expect(() =>
      battleFromLoadout(
        base({ exposures: [{ kind: "strep", size: 1, at: { x: 9, y: 0 } }] }),
      ),
    ).toThrow(/invalid loadout/);
    expect(() =>
      battleFromLoadout(
        base({
          exposures: [
            { kind: "strep", size: 1, at: PARAMS.setup.swarmStarts[0] },
          ],
        }),
      ),
    ).toThrow(/overlaps/);
  });

  it("round-trips a loadout and its battle through JSON", () => {
    const loadout = base({
      exposures: [{ kind: "aspergillus", size: 2 }],
      reservoirs: [{ kind: "aspergillus", size: 1, hidden: true }],
      residualKillChance: 0.2,
    });
    expect(JSON.parse(JSON.stringify(loadout))).toEqual(loadout);
    const battle = battleFromLoadout(loadout);
    const reloaded = JSON.parse(JSON.stringify(battle)) as typeof battle;
    expect(reloaded).toEqual(battle);
    expect(resolveTurn(reloaded)).toEqual(resolveTurn(battle));
  });
});

describe("a battle's settings", () => {
  const OFF = {
    vessels: null,
    germPlacement: { mode: "fixed" },
    moveRange: 3,
    bigGermSize: null,
    fightHeat: 0,
  };
  const NEW_RULES = {
    vessels: [
      { x: 1, y: 1 },
      { x: 5, y: 1 },
      { x: 3, y: 3 },
      { x: 1, y: 5 },
      { x: 5, y: 5 },
    ],
    germPlacement: { mode: "varied", minVesselDistance: 2 },
    moveRange: 2,
    bigGermSize: 3,
    fightHeat: 1,
  };

  it("carries its kind's settings, with #87's rules all off", () => {
    const full = battleFromLoadout(base());
    const skirmish = battleFromLoadout(base({ kind: "skirmish" }));
    expect(full.settings).toMatchObject({ ...OFF, digestTurns: 0 });
    expect(skirmish.settings).toMatchObject({ ...OFF, digestTurns: 1 });
    expect([full.maxTurns, skirmish.maxTurns]).toEqual([6, 4]);
  });

  it("carries #87's values with the new rules on, and a fifth turn in a skirmish", () => {
    const full = battleFromLoadout(base({ newRules: true }));
    const skirmish = battleFromLoadout(
      base({ kind: "skirmish", newRules: true }),
    );
    expect(full.settings).toMatchObject({ ...NEW_RULES, digestTurns: 0 });
    expect(skirmish.settings).toMatchObject({ ...NEW_RULES, digestTurns: 1 });
    expect([full.maxTurns, skirmish.maxTurns]).toEqual([6, 5]);
  });

  it("round-trips a new-rules battle through JSON", () => {
    const battle = battleFromLoadout(
      base({ exposures: [{ kind: "strep", size: 2 }], newRules: true }),
    );
    const reloaded = JSON.parse(JSON.stringify(battle)) as typeof battle;
    expect(reloaded).toEqual(battle);
    const vessels = [
      { x: 1, y: 5 },
      { x: 3, y: 3 },
      { x: 5, y: 5 },
    ];
    const placed = placeSwarms(reloaded, vessels).state;
    expect(placed).toEqual(placeSwarms(battle, vessels).state);
    expect(resolveTurn(placed)).toEqual(
      resolveTurn(placeSwarms(battle, vessels).state),
    );
  });
});

describe("doors", () => {
  // A swarm moves its moveRange steps and engulfs one tile further, so a germ at least that far
  // plus one from every swarm start cannot be touched on turn 1.
  const REACH = PARAMS.battle.full.moveRange + 1;
  const farFromSwarms = (c: { x: number; y: number }) =>
    PARAMS.setup.swarmStarts.every((s) => distance(s, c) > REACH);

  it("keeps every door out of turn-1 reach, so first contact is on turn 2", () => {
    expect(PARAMS.setup.doors.length).toBeGreaterThanOrEqual(6);
    for (const d of PARAMS.setup.doors) expect(farFromSwarms(d)).toBe(true);
    for (const t of PARAMS.battle.skirmish.threats.tiles)
      expect(PARAMS.setup.doors.some((d) => sameCoord(d, t))).toBe(true);
    for (const card of Object.values(PARAMS.life.activities))
      for (const at of card.at)
        expect(PARAMS.setup.doors.some((d) => sameCoord(d, at))).toBe(true);
  });

  it("puts doors on the far edge: the top two rows, or a side column", () => {
    for (const d of PARAMS.setup.doors)
      expect(d.y <= 1 || d.x === 0 || d.x === PARAMS.boardWidth - 1).toBe(true);
  });

  it("places default exposures on doors, none within reach on turn 1", () => {
    const b = battleFromLoadout(
      base({
        exposures: [
          { kind: "strep", size: 2 },
          { kind: "staph", size: 2 },
          { kind: "aspergillus", size: 2 },
        ],
      }),
    );
    for (const p of b.germs) expect(farFromSwarms(p.at)).toBe(true);
    const turn1 = resolveTurn(b, []).state;
    // Nothing was engulfed or killed on turn 1; the germs are still all there.
    expect(turn1.germs.length).toBeGreaterThanOrEqual(b.germs.length);
  });
});

describe("varied germ placement (#87)", () => {
  const VESSELS = [
    { x: 1, y: 1 },
    { x: 5, y: 1 },
    { x: 3, y: 3 },
    { x: 1, y: 5 },
    { x: 5, y: 5 },
  ];
  const farFromVessels = (c: { x: number; y: number }) =>
    VESSELS.every((v) => distance(v, c) >= 2);
  // Three exposures on the board, each sending a second group (a full battle's waves).
  const week = (seed: number): Loadout =>
    base({
      seed,
      newRules: true,
      ...battleWaves(
        [
          { kind: "strep", size: 2, at: PARAMS.setup.doors[0] },
          { kind: "staph", size: 2, at: PARAMS.setup.doors[1] },
          { kind: "aspergillus", size: 2, at: PARAMS.setup.doors[2] },
        ],
        PARAMS.battle.full.waves,
      ),
      reservoirs: [
        { kind: "aspergillus", size: 2, hidden: true },
        { kind: "staph", size: 1, hidden: false },
      ],
    });

  it("starts every exposure, reservoir and hidden germ 2+ steps from every vessel", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const b = battleFromLoadout(week(seed));
      expect(b.germs).toHaveLength(5);
      expect(b.germs.filter((p) => p.hidden)).toHaveLength(1);
      for (const p of b.germs) expect(farFromVessels(p.at)).toBe(true);
      expect(validateBattle(b)).toEqual([]);
    }
  });

  it("gives the same germ tiles and doors for the same seed, and varied ones across seeds", () => {
    const tiles = (seed: number) =>
      battleFromLoadout(week(seed)).germs.map((p) => `${p.at.x},${p.at.y}`);
    expect(tiles(7)).toEqual(tiles(7));
    const doors = (seed: number) =>
      battleFromLoadout(week(seed)).arrivals.map((a) => a.door);
    expect(doors(7)).toEqual(doors(7));
    expect(doors(7)).not.toEqual(doors(8));
    const openings = new Set(
      Array.from({ length: 20 }, (_, i) => tiles(i + 1).join(" ")),
    );
    expect(openings.size).toBeGreaterThan(15);
    const firstTiles = new Set(
      Array.from({ length: 20 }, (_, i) => tiles(i + 1)[0]),
    );
    expect(firstTiles.size).toBeGreaterThan(5);
  });

  const W = PARAMS.boardWidth - 1;
  const H = PARAMS.boardHeight - 1;
  const edgesOf = (c: { x: number; y: number }) =>
    [
      c.y === 0 && "top",
      c.x === W && "right",
      c.y === H && "bottom",
      c.x === 0 && "left",
    ].filter(Boolean);

  it("sends second groups to doors on every edge, never within 2 steps of a vessel", () => {
    const edges = new Set<string | false>();
    for (let seed = 1; seed <= 40; seed++) {
      const b = battleFromLoadout(week(seed));
      expect(b.arrivals).toHaveLength(3);
      for (const a of b.arrivals) {
        expect(edgesOf(a.door)).not.toEqual([]);
        expect(farFromVessels(a.door)).toBe(true);
        expect(b.germs.some((p) => sameCoord(p.at, a.door))).toBe(false);
        for (const e of edgesOf(a.door)) edges.add(e);
      }
      expect(validateBattle(b)).toEqual([]);
    }
    expect([...edges].sort()).toEqual(["bottom", "left", "right", "top"]);
  });

  it("keeps the loadout's doors with fixed germ placement", () => {
    const b = battleFromLoadout(week(3), {
      ...battleSettings("full"),
      germPlacement: { mode: "fixed" },
    });
    expect(b.arrivals.map((a) => a.door)).toEqual(
      week(3).arrivals?.map((a) => a.door),
    );
  });

  it("moves none of the battle's other rolls when it is turned on", () => {
    const fixed = battleSettings("full");
    const varied = {
      ...fixed,
      germPlacement: { mode: "varied", minVesselDistance: 2 },
    } as const;
    for (let seed = 1; seed <= 20; seed++) {
      const off = battleFromLoadout(week(seed), fixed);
      const on = battleFromLoadout(week(seed), varied);
      expect(on.germs.map((p) => p.at)).not.toEqual(off.germs.map((p) => p.at));
      // The same stall, act and grow rolls on the telegraph, and the same dice left for the turn.
      expect(on.intents.map((i) => [i.germId, i.type])).toEqual(
        off.intents.map((i) => [i.germId, i.type]),
      );
      expect(on.rng).toEqual(off.rng);
    }
  });

  it("keeps the tiles a hand-placed loadout sets, and draws only the rest", () => {
    // Next to the vessels at 1,1 and 5,5: varied placement would never pick these.
    const strepAt = { x: 1, y: 2 };
    const moldAt = { x: 5, y: 4 };
    const door = { x: 5, y: 0 };
    for (let seed = 1; seed <= 20; seed++) {
      const b = battleFromLoadout(
        base({
          seed,
          newRules: true,
          handPlaced: true,
          exposures: [
            { kind: "strep", size: 2, at: strepAt },
            { kind: "staph", size: 2 },
          ],
          reservoirs: [
            { kind: "aspergillus", size: 2, hidden: true, at: moldAt },
          ],
          arrivals: [
            { turn: 4, kind: "strep", size: 1, door },
            { turn: 4, kind: "staph", size: 1, door: { x: 3, y: 0 } },
          ],
        }),
      );
      const [strep, staph, mold] = b.germs;
      expect(strep.at).toEqual(strepAt);
      expect(mold.at).toEqual(moldAt);
      expect(farFromVessels(staph.at)).toBe(true);
      expect(b.arrivals.map((a) => a.door)).toEqual([door, { x: 3, y: 0 }]);
      expect(validateBattle(b)).toEqual([]);
    }
  });

  it("keeps the scenarios' hand-placed boards with the new rules on", () => {
    const b = battleFromLoadout({ ...duelLoadout(1), newRules: true });
    expect(b.germs.map((p) => p.at)).toEqual([
      { x: 1, y: 2 },
      { x: 5, y: 2 },
    ]);
  });
});
