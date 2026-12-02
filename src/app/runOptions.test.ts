import { describe, expect, it } from "vitest";
import { PARAMS } from "../sim/params";
import { runOptionsFromQuery } from "./runOptions";

const read = (
  query: string,
  o: Partial<Parameters<typeof runOptionsFromQuery>[1]> = {},
) =>
  runOptionsFromQuery(new URLSearchParams(query), { standalone: false, ...o });

describe("runOptionsFromQuery", () => {
  it("defaults an empty query", () => {
    expect(read("")).toEqual({
      event: undefined,
      week: undefined,
      seed: PARAMS.defaultSeed,
      reservoirs: [],
      med: undefined,
      goalTarget: undefined,
      variant: "xl",
      arc: undefined,
      difficulty: undefined,
      standalone: false,
    });
  });

  it("reads each parameter", () => {
    const o = read(
      "event=none&week=3&seed=42&reservoirs=staph:3&med=0.5&goal=10&variant=ar&difficulty=harder",
    );
    expect(o.event).toBeNull();
    expect(o.week).toBe(3);
    expect(o.seed).toBe(42);
    expect(o.reservoirs).toEqual([{ kind: "staph", size: 3, hidden: true }]);
    expect(o.med).toBe(0.5);
    expect(o.goalTarget).toBe(10);
    expect(o.variant).toBe("ar");
    expect(o.difficulty).toBe("harder");
  });

  it("reads a named event", () => {
    expect(read("event=stomachBug").event).toBe("stomachBug");
    expect(read("event=nonsense").event).toBeUndefined();
  });

  it("treats any variant other than ar as xl", () => {
    expect(read("variant=xl").variant).toBe("xl");
    expect(read("variant=zz").variant).toBe("xl");
  });

  it("lets the overrides beat the query", () => {
    const o = read("seed=42&variant=ar&difficulty=harder", {
      seed: 7,
      variant: "xl",
      arc: "summer",
      difficulty: "standard" as never,
      standalone: true,
    });
    expect(o.seed).toBe(7);
    expect(o.variant).toBe("xl");
    expect(o.arc).toBe("summer");
    expect(o.difficulty).toBe("standard");
    expect(o.standalone).toBe(true);
  });

  it("keeps an override seed of 0", () => {
    expect(read("seed=42", { seed: 0 }).seed).toBe(0);
  });

  it("falls back from a non-numeric seed", () => {
    expect(read("seed=abc").seed).toBe(PARAMS.defaultSeed);
    expect(read("seed=Infinity").seed).toBe(PARAMS.defaultSeed);
    expect(read("seed=").seed).toBe(0);
  });

  it("clamps med to 0..1 and drops non-finite values", () => {
    expect(read("med=5").med).toBe(1);
    expect(read("med=-1").med).toBe(0);
    expect(read("med=0").med).toBe(0);
    expect(read("med=NaN").med).toBeUndefined();
    expect(read("med=abc").med).toBeUndefined();
    expect(read("").med).toBeUndefined();
  });

  it("accepts only integer weeks from 1", () => {
    expect(read("week=1").week).toBe(1);
    expect(read("week=0").week).toBeUndefined();
    expect(read("week=-2").week).toBeUndefined();
    expect(read("week=1.5").week).toBeUndefined();
    expect(read("week=abc").week).toBeUndefined();
  });

  it("reads the same query the same way for each call shape", () => {
    const query = "seed=5&week=2&med=0.3&goal=8&variant=ar&event=none";
    const campaign = read(query);
    const arcPlay = read(query, { seed: 5, variant: "ar", arc: "summer" });
    const standalone = read(`mode=life&${query}`, { standalone: true });
    expect(arcPlay).toEqual({ ...campaign, arc: "summer" });
    expect({ ...standalone, standalone: false }).toEqual(campaign);
    expect(standalone.standalone).toBe(true);
    expect(read("mode=life&seed=5", { standalone: true })).toEqual({
      ...read("seed=5"),
      standalone: true,
    });
  });
});
