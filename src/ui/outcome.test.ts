import { describe, expect, it } from "vitest";
import { skinSkirmish, skirmishFromBattle } from "../sim/skirmish";
import {
  BACKUP_REASON,
  ENDED,
  ENERGY_LEFT,
  GRADE,
  SKIRMISH_COPY,
  START_NEXT,
  TISSUE_UNHARMED,
  outcomeCardView,
  outcomeHeading,
  onEscape,
  skirmishCard,
  tissueLost,
} from "./outcome";
import type { ArcCard, OutcomeExtra } from "./outcome";
import type { BattleOutcome, BattleStatus } from "../sim/types";

describe("outcomeHeading", () => {
  it("says Backup arrived. kindly when the battle ended on the backup line", () => {
    const h = outcomeHeading("neededBackup", "backup");
    expect(h.title).toBe("Backup arrived.");
    expect(h.summary).toMatch(/care team stepped in/);
    expect(h.summary).not.toMatch(/fail|lost|your fault/i);
  });

  it("keeps the grade copy for other endings", () => {
    expect(outcomeHeading("cleared", "noFreeGerms").title).toBe("All clear");
    expect(outcomeHeading("neededBackup", "maxTurns").title).toBe(
      "Backup arrived",
    );
  });
});

const extra: OutcomeExtra = {
  nextLabel: "Start week 3",
  kept: 0,
  dropped: 0,
  energyNext: 8,
  lastWeek: false,
};

const lungBattle = (grade: BattleOutcome["grade"]): BattleOutcome => ({
  grade,
  backupReasons: [],
  freeGerms: 0,
  reservoirs: [],
  tissue: { health: 90, max: 100, lost: 10 },
  energy: 6,
  turnsPlayed: 7,
});

describe("skirmishCard", () => {
  it("uses the skirmish copy for each grade", () => {
    const lung = skirmishFromBattle(lungBattle("cleared"));
    expect(skirmishCard(lung, extra)).toMatchObject(SKIRMISH_COPY.cleared);
    expect(skirmishCard(skinSkirmish("notCleared", 5), extra)).toMatchObject(
      SKIRMISH_COPY.notCleared,
    );
  });

  it("shows Replay only when the skirmish can be replayed", () => {
    expect(
      skirmishCard(skirmishFromBattle(lungBattle("contained")), extra).replay,
    ).toBe(true);
    expect(skirmishCard(skinSkirmish("cleared", 5), extra).replay).toBe(false);
  });

  it("takes the Next label from the extra", () => {
    expect(skirmishCard(skinSkirmish("cleared", 5), extra).next).toBe(
      "Start week 3",
    );
    expect(skirmishCard(skinSkirmish("cleared", 5)).next).toBeUndefined();
  });

  it("reports energy only: no tissue, turns or free germs", () => {
    const stats = skirmishCard(skinSkirmish("notCleared", 5), extra).stats;
    expect(stats).toBe(START_NEXT(8).trim());
    expect(stats).not.toMatch(/tissue|turns|germ|germ/i);
    const last = skirmishCard(skinSkirmish("notCleared", 5), {
      ...extra,
      lastWeek: true,
    }).stats;
    expect(last).not.toContain(START_NEXT(extra.energyNext).trim());
    expect(last).toBe(ENERGY_LEFT(1));
  });
});

const status = (reason: BattleStatus["reason"]): BattleStatus =>
  ({ reason }) as BattleStatus;

const arcCard: ArcCard = { summary: "Part B words", rows: [], note: "n" };

describe("outcomeCardView", () => {
  it("standalone: again and fresh show, Next is hidden, replay always shows", () => {
    const v = outcomeCardView(lungBattle("cleared"), status(null), {
      kind: "standalone",
    });
    expect(v.next).toBeUndefined();
    expect(v.again).toBe(true);
    expect(v.fresh).toBe(true);
    expect(v.replay).toBe(true);
    expect(v.showCarryRows).toBe(true);
    expect(v.showCompare).toBe(false);
    expect(v.showMeaning).toBe(false);
    expect(v.stats.visible).toBe(true);
    expect(v.stats.text).not.toContain(START_NEXT(extra.energyNext));
  });

  it("uses the grade heading and the backup heading", () => {
    const o = lungBattle("contained");
    const plain = outcomeCardView(o, status("maxTurns"), {
      kind: "standalone",
    });
    expect(plain.title).toBe(GRADE.contained.title);
    expect(plain.summary).toBe(GRADE.contained.summary);
    const backup = outcomeCardView(o, status("backup"), { kind: "standalone" });
    const h = outcomeHeading(o.grade, "backup");
    expect(backup.title).toBe(h.title);
    expect(backup.summary).toBe(h.summary);
    expect(backup.title).not.toBe(plain.title);
  });

  it("week: Next carries the extra's label, again and fresh hide, stats say the next energy", () => {
    const v = outcomeCardView(lungBattle("cleared"), status(null), {
      kind: "week",
      extra,
    });
    expect(v.next).toBe(extra.nextLabel);
    expect(v.again).toBe(false);
    expect(v.fresh).toBe(false);
    expect(v.replay).toBe(true);
    expect(v.showCarryRows).toBe(true);
    expect(v.showMeaning).toBe(true);
    expect(v.stats.visible).toBe(true);
    expect(v.stats.text).toContain(START_NEXT(extra.energyNext));
  });

  it("last week: no next-energy sentence", () => {
    const v = outcomeCardView(lungBattle("cleared"), status(null), {
      kind: "week",
      extra: { ...extra, lastWeek: true },
    });
    expect(v.next).toBe(extra.nextLabel);
    expect(v.stats.text).not.toContain(START_NEXT(extra.energyNext));
  });

  it("arc without a card: Next carries the arc label, rows and stats still show", () => {
    const v = outcomeCardView(lungBattle("cleared"), status(null), {
      kind: "arc",
      label: "Finish line",
    });
    expect(v.next).toBe("Finish line");
    expect(v.again).toBe(false);
    expect(v.fresh).toBe(false);
    expect(v.showCompare).toBe(false);
    expect(v.showCarryRows).toBe(true);
    expect(v.showMeaning).toBe(false);
    expect(v.stats.visible).toBe(true);
    expect(v.summary).toBe(GRADE.cleared.summary);
  });

  it("arc with a card: its summary wins, the table shows, no carry rows or stats", () => {
    const v = outcomeCardView(lungBattle("cleared"), status(null), {
      kind: "arc",
      label: "Finish line",
      card: arcCard,
    });
    expect(v.summary).toBe(arcCard.summary);
    expect(v.title).toBe(GRADE.cleared.title);
    expect(v.showCompare).toBe(true);
    expect(v.showCarryRows).toBe(false);
    expect(v.stats.visible).toBe(false);
    expect(v.next).toBe("Finish line");
  });

  it("arc card with no summary falls back to the grade summary", () => {
    const v = outcomeCardView(lungBattle("cleared"), status(null), {
      kind: "arc",
      label: "x",
      card: { rows: [] },
    });
    expect(v.summary).toBe(GRADE.cleared.summary);
  });

  it("reason lines: the ending, then each backup reason; none for backup or absent", () => {
    const o = {
      ...lungBattle("neededBackup"),
      backupReasons: ["tissue", "freeGerms"] as BattleOutcome["backupReasons"],
    };
    const card = { kind: "standalone" } as const;
    expect(outcomeCardView(o, status("maxTurns"), card).reasons).toEqual([
      ENDED.maxTurns,
      BACKUP_REASON.tissue,
      BACKUP_REASON.freeGerms,
    ]);
    expect(outcomeCardView(o, status("noFreeGerms"), card).reasons[0]).toBe(
      ENDED.noFreeGerms,
    );
    expect(outcomeCardView(o, status("backup"), card).reasons).toEqual([
      BACKUP_REASON.tissue,
      BACKUP_REASON.freeGerms,
    ]);
    expect(
      outcomeCardView(lungBattle("cleared"), status(null), card).reasons,
    ).toEqual([]);
  });

  it("stats: unharmed or N lost, then energy and turns", () => {
    const card = { kind: "standalone" } as const;
    const hurt = outcomeCardView(lungBattle("cleared"), status(null), card);
    expect(hurt.stats.text).toContain(tissueLost(10));
    expect(hurt.stats.text).not.toContain(TISSUE_UNHARMED);
    expect(hurt.stats.text).toContain("90 of 100");
    const whole = outcomeCardView(
      { ...lungBattle("cleared"), tissue: { health: 100, max: 100, lost: 0 } },
      status(null),
      card,
    );
    expect(whole.stats.text).toContain(TISSUE_UNHARMED);
    expect(whole.stats.text).not.toContain(tissueLost(0));
  });
});

describe("onEscape", () => {
  const key = (k: string) =>
    Object.assign(new Event("keydown", { cancelable: true }), { key: k });

  it("calls back on Escape only", () => {
    const target = new EventTarget();
    let n = 0;
    onEscape(target, () => n++);
    target.dispatchEvent(key("a"));
    target.dispatchEvent(key("Escape"));
    expect(n).toBe(1);
  });

  it("ignores an Escape another layer already handled", () => {
    const target = new EventTarget();
    let n = 0;
    onEscape(target, () => n++);
    const e = key("Escape");
    e.preventDefault();
    target.dispatchEvent(e);
    expect(n).toBe(0);
  });

  it("stops listening once the signal aborts", () => {
    const target = new EventTarget();
    const ac = new AbortController();
    let n = 0;
    onEscape(target, () => n++, ac.signal);
    ac.abort();
    target.dispatchEvent(key("Escape"));
    expect(n).toBe(0);
  });
});
