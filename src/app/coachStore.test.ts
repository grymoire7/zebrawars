import { describe, expect, it } from "vitest";
import {
  dismissCoach,
  restartCoach,
  setCoachOn,
  START_COACH,
} from "./coachModel";
import {
  COACH_KEY,
  createCoachSession,
  loadCoach,
  saveCoach,
  type CoachStorage,
} from "./coachStore";

function fake(initial?: string): CoachStorage & {
  data: Map<string, string>;
  writes: number;
} {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set(COACH_KEY, initial);
  const s = {
    data,
    writes: 0,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      s.writes++;
      data.set(k, v);
    },
  };
  return s;
}

const throwing: CoachStorage = {
  getItem() {
    throw new Error("blocked");
  },
  setItem() {
    throw new Error("blocked");
  },
};

const FRESH = { seen: [], on: true };

describe("loadCoach and saveCoach", () => {
  it("starts with nothing seen and the coach on", () => {
    expect(loadCoach(fake())).toEqual(FRESH);
  });

  it("round-trips the seen marks and the switch", () => {
    const s = fake();
    expect(saveCoach({ seen: ["pickSwarm", "charge"], on: false }, s)).toBe(
      true,
    );
    expect(loadCoach(s)).toEqual({ seen: ["pickSwarm", "charge"], on: false });
  });

  it("starts fresh from a corrupt or old-format value", () => {
    for (const bad of [
      "{nope",
      "null",
      '"x"',
      "[]",
      '{"v":0,"seen":["pickSwarm"],"on":false}',
      '{"v":2,"seen":["pickSwarm"],"on":false}',
      '{"v":1,"seen":"pickSwarm","on":false}',
      '{"v":1,"seen":["pickSwarm"],"on":"no"}',
    ]) {
      expect(loadCoach(fake(bad)), bad).toEqual(FRESH);
    }
  });

  it("drops seen ids it does not know, and keeps the rest", () => {
    const s = fake(
      JSON.stringify({ v: 1, seen: ["pickSwarm", "gone", 3], on: true }),
    );
    expect(loadCoach(s).seen).toEqual(["pickSwarm"]);
  });

  it("acts as nothing seen, coach on, when storage throws or is missing", () => {
    expect(loadCoach(throwing)).toEqual(FRESH);
    expect(saveCoach({ seen: ["pickSwarm"], on: false }, throwing)).toBe(false);
    expect(loadCoach(null)).toEqual(FRESH);
    expect(saveCoach({ seen: [], on: true }, null)).toBe(false);
  });
});

describe("createCoachSession", () => {
  it("starts from what was stored", () => {
    const s = fake(JSON.stringify({ v: 1, seen: ["charge"], on: false }));
    const session = createCoachSession(s);
    expect(session.get()).toEqual({
      ...START_COACH,
      seen: ["charge"],
      on: false,
    });
  });

  it("keeps a seen mark for the next session", () => {
    const s = fake();
    const one = createCoachSession(s);
    one.set(dismissCoach(one.get(), "pickSwarm"));
    expect(createCoachSession(s).get().seen).toEqual(["pickSwarm"]);
  });

  it("keeps the switch for the next session", () => {
    const s = fake();
    const one = createCoachSession(s);
    one.set(setCoachOn(one.get(), false));
    expect(createCoachSession(s).get().on).toBe(false);
    const two = createCoachSession(s);
    two.set(setCoachOn(two.get(), true));
    expect(createCoachSession(s).get().on).toBe(true);
  });

  it("forgets the seen marks when the coach starts over", () => {
    const s = fake();
    const one = createCoachSession(s);
    one.set(dismissCoach(one.get(), "pickSwarm"));
    one.set(restartCoach());
    expect(createCoachSession(s).get().seen).toEqual([]);
  });

  it("writes only when the seen marks or the switch change", () => {
    const s = fake();
    const session = createCoachSession(s);
    session.set({ ...session.get(), shownOn: { pickSwarm: 1 } });
    session.set({ ...session.get(), swallowed: true });
    expect(s.writes).toBe(0);
    session.set(dismissCoach(session.get(), "pickSwarm"));
    expect(s.writes).toBe(1);
  });

  it("keeps the session's seen marks in memory when storage throws", () => {
    const session = createCoachSession(throwing);
    expect(session.get()).toEqual(START_COACH);
    session.set(dismissCoach(session.get(), "pickSwarm"));
    session.set(setCoachOn(session.get(), false));
    expect(session.get().seen).toEqual(["pickSwarm"]);
    expect(session.get().on).toBe(false);
  });
});
