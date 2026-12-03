import { describe, expect, it } from "vitest";
import { createCampaign } from "./campaign";
import {
  createSessionLog,
  entriesFor,
  exportSessionLog,
  parseSessionLog,
  skirmishGameOf,
} from "./sessionLog";

describe("the session log and the week's life event", () => {
  it("logs the week's event when the week starts", () => {
    const step = createCampaign({ seed: 1, event: "stomachBug" });
    const entries = entriesFor(step, 5);
    expect(entries).toContainEqual({
      t: 5,
      cycle: 1,
      type: "event",
      event: "stomachBug",
    });
  });

  it("logs no event entry for a week with none", () => {
    const step = createCampaign({ seed: 1, event: null });
    expect(entriesFor(step, 5).some((e) => e.type === "event")).toBe(false);
  });

  it("logs why a dose slipped", () => {
    const base = createCampaign({ seed: 1, event: null });
    const skipped = (because?: "lateNight" | "event") => ({
      state: base.state,
      events: [
        {
          type: "Life" as const,
          event: {
            type: "MedsSkipped" as const,
            day: 1,
            cause: "slipped" as const,
            ...(because ? { because } : {}),
          },
        },
      ],
    });
    const meds = (because?: "lateNight" | "event") =>
      entriesFor(skipped(because), 1).find((e) => e.type === "meds");
    expect(meds("event")).toMatchObject({ cause: "slipped", because: "event" });
    expect(meds("lateNight")).toMatchObject({ because: "lateNight" });
    expect(meds()).not.toHaveProperty("because");
  });

  it("loads a log that carries the new entry and field", () => {
    const text = exportSessionLog({
      ...createSessionLog(3, 2),
      entries: [
        { t: 0, type: "session", seed: 3, cycles: 2 },
        { t: 1, cycle: 1, type: "event", event: "busyNight" },
        {
          t: 2,
          cycle: 1,
          type: "meds",
          day: 1,
          taken: false,
          cause: "slipped",
          because: "event",
        },
      ],
    });
    expect(parseSessionLog(text).entries.map((e) => e.type)).toEqual([
      "session",
      "event",
      "meds",
    ]);
  });
  it("still loads a log written before these fields existed", () => {
    const old = exportSessionLog({
      ...createSessionLog(3, 2),
      entries: [
        { t: 0, type: "session", seed: 3, cycles: 2 },
        { t: 1, cycle: 1, type: "weekStarted", energy: 5 },
        {
          t: 2,
          cycle: 1,
          type: "meds",
          day: 0,
          taken: false,
          cause: "slipped",
        },
      ],
    });
    const log = parseSessionLog(old);
    expect(log.entries).toHaveLength(3);
    expect(exportSessionLog(log)).toBe(old);
  });
});

describe("an old log's exposure entry", () => {
  it("reads the pre-rename landed flag as exposed", () => {
    const old = JSON.stringify({
      schema: 1,
      entries: [
        {
          t: 1,
          cycle: 1,
          type: "exposure",
          day: 0,
          card: "yard",
          chance: 0.3,
          landed: true,
          kinds: [],
        },
      ],
    });
    const [e] = parseSessionLog(old).entries;
    expect(e).toMatchObject({ type: "exposure", exposed: true });
    expect(e).not.toHaveProperty("landed");
  });
});

describe("an old log's turn entry", () => {
  const turn = (extra: object) =>
    JSON.stringify({
      schema: 1,
      entries: [
        {
          t: 1,
          cycle: 1,
          type: "turn",
          turn: 1,
          orders: [],
          planningMs: 0,
          playbackMs: 0,
          skipped: false,
          replays: 0,
          speed: 1,
          ...extra,
        },
      ],
    });

  it("reads the pre-rename support order as a charge order", () => {
    const old = turn({
      support: {
        type: "support",
        charge: "antifungal",
        target: "pathogen",
        pathogenId: "p1",
      },
    });
    const [e] = parseSessionLog(old).entries;
    expect(e).toMatchObject({
      type: "turn",
      chargeOrder: { type: "charge", charge: "antifungal", pathogenId: "p1" },
    });
    expect(e).not.toHaveProperty("support");
  });

  it("reads a null support as no charge order", () => {
    const [e] = parseSessionLog(turn({ support: null })).entries;
    expect(e).toMatchObject({ type: "turn", chargeOrder: null });
    expect(e).not.toHaveProperty("support");
  });
});

describe("the session entry's difficulty", () => {
  it("is omitted for standard and kept for harder", () => {
    expect(createSessionLog(3, 2).entries[0]).toEqual({
      t: 0,
      type: "session",
      seed: 3,
      cycles: 2,
    });
    expect(createSessionLog(3, 2, 0, "standard").entries[0]).not.toHaveProperty(
      "difficulty",
    );
    expect(createSessionLog(3, 2, 0, "harder").entries[0]).toEqual({
      t: 0,
      type: "session",
      seed: 3,
      cycles: 2,
      difficulty: "harder",
    });
  });
  it("still loads a log written before it existed, and one with it", () => {
    const old =
      '{"schema":1,"entries":[{"t":0,"type":"session","seed":3,"cycles":2}]}';
    expect(parseSessionLog(old).entries).toHaveLength(1);
    const log = createSessionLog(3, 2, 0, "harder");
    expect(parseSessionLog(exportSessionLog(log))).toEqual(log);
  });

  it("reads a skirmish entry with no game as the lung", () => {
    expect(skirmishGameOf({})).toBe("lung");
    expect(skirmishGameOf({ game: "lung" })).toBe("lung");
    expect(skirmishGameOf({ game: "skin" })).toBe("skin");
  });
});
