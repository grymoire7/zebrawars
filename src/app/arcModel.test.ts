import { afterEach, describe, expect, it, vi } from "vitest";
import { PARAMS } from "../sim/params";
import { ARCS, VARIANTS, arcById, variantById } from "./arcs";
import { CHOICES_SCORE_LABEL, OUTCOME_SCORE_LABEL } from "./scoreLabels";
import {
  ARC_PICKER_COPY,
  arcChoices,
  bestsText,
  CONTINUE_LABEL,
  HELD_COPY,
  COMPLETE_LABELS,
  completeButtons,
  continueChoice,
  heldLine,
  needsReplaceConfirm,
  resumeTarget,
  screenAfterWeek,
  isDebugStart,
  parseStart,
  pickerChoices,
  diseaseChoices,
  NEXT_GAME,
  variantChoices,
  VARIANT_ACK,
  parseEvent,
  parseDifficulty,
  HARDER_LINE,
  runBestId,
  restartRequest,
  replaceConfirmCard,
  REPLACE_CONFIRM,
} from "./arcModel";
import { EXPORT_FIRST } from "./facilitatorModel";
import {
  bestId,
  recordRun,
  type BestEntry,
  type BestKey,
  type BestStorage,
} from "./bestScores";
import { createRun, type Run } from "./run";
import type { CycleResult } from "../sim/campaign";
import { skinSkirmish, skirmishFromBattle } from "../sim/skirmish";

const entry = (total: number): BestEntry => ({
  total,
  choices: total - 10,
  outcomeScore: 10,
  runs: 1,
  at: "2026-11-06T00:00:00.000Z",
});
const q = (s: string) => new URLSearchParams(s);

describe("arcs data", () => {
  it("are numbered in order and unique", () => {
    expect(ARCS.map((a) => a.number)).toEqual([1, 2]);
    expect(new Set(ARCS.map((a) => a.id)).size).toBe(ARCS.length);
  });
  it("arc 1 is the two-part tutorial and arc 2 is the campaign", () => {
    expect(ARCS[0]!.play.kind).toBe("tutorial");
    expect(ARCS[1]!.play.kind).toBe("campaign");
  });
});

describe("variants", () => {
  it("offers both CGD variants, each leading to the arc picker", () => {
    expect(variantChoices().map((c) => c.label)).toEqual([
      "CGD, X-linked",
      "CGD, autosomal recessive",
    ]);
    expect(variantChoices()[1]!.to).toEqual({ mode: "arcs", variant: "ar" });
    expect(VARIANTS).toHaveLength(2);
  });
  it("ends the disease picker with a greyed SCID entry that cannot be picked", () => {
    const all = diseaseChoices();
    expect(all.slice(0, -1)).toEqual(variantChoices());
    expect(all.at(-1)).toBe(NEXT_GAME);
    expect(NEXT_GAME.to).toBeUndefined();
  });
  it("acknowledges the tailoring with one line, the same for every variant", () => {
    expect(VARIANT_ACK).toBe(
      "Game settings have been adjusted for this variant.",
    );
    for (const v of VARIANTS) {
      expect(VARIANT_ACK).not.toContain(v.label);
    }
    expect(VARIANT_ACK).not.toMatch(
      /character|harder|easier|milder|worse|more|less/i,
    );
  });
  it("sets the run's residual kill chance, XL being the default", () => {
    expect(PARAMS.residualByVariant.xl).toBe(PARAMS.residualKillChance);
    const xl = createRun({ seed: 1 });
    const ar = createRun({ seed: 1, variant: "ar" });
    expect(xl.campaign().residualKillChance).toBe(PARAMS.residualKillChance);
    expect(ar.campaign().residualKillChance).toBe(PARAMS.residualByVariant.ar);
    expect(ar.campaign().residualKillChance).toBeGreaterThan(
      xl.campaign().residualKillChance,
    );
    expect(ar.variant).toBe("ar");
    expect(xl.arc).toBe("summer");
  });
});

describe("arcChoices", () => {
  it("lists both arcs, with bests only on the campaign", () => {
    const list = [
      { id: "1|summer|xl|7", entry: entry(60) },
      { id: "1|summer|xl|1", entry: entry(80) },
    ];
    const c = arcChoices("xl", list);
    expect(c[0]!.to).toEqual({
      mode: "arcPlay",
      arc: "tutorial",
      variant: "xl",
    });
    expect(c[0]!.lines).toEqual([]);
    expect(c[1]!.lines[0]).toBe(ARC_PICKER_COPY.bestsHead);
    expect(c[1]!.lines[1]).toBe(ARC_PICKER_COPY.best(60, 50, 10));
  });
  it("never lists a harder best under the standard item", () => {
    const list = [
      { id: "5|summer|xl|7|harder", entry: entry(900) },
      { id: "5|summer|xl|1", entry: entry(80) },
    ];
    expect(arcChoices("xl", list)[1]!.lines).toHaveLength(2);
    expect(arcChoices("xl", list)[1]!.lines[1]).toBe(
      ARC_PICKER_COPY.best(80, 70, 10),
    );
    expect(arcChoices("xl", list)[2]!.lines[1]).toBe(
      ARC_PICKER_COPY.best(900, 890, 10),
    );
    expect(arcChoices("xl", list)[2]!.lines).toHaveLength(2);
    expect(pickerChoices("xl", null, list)[1]!.lines).toHaveLength(2);
  });
  it("offers a harder summer right after the standard one, and not for the tutorial", () => {
    const c = arcChoices("xl", []);
    expect(c).toHaveLength(3);
    expect(c[1]!.to).toStrictEqual({
      mode: "arcPlay",
      arc: "summer",
      variant: "xl",
    });
    // `harder!` fails the test, rather than matching undefined, if the summer loses its harder variant.
    const harder = arcById("summer").harder!;
    expect(c[2]!.label).toBe(ARC_PICKER_COPY.harderArc(2, harder.title));
    expect(c[2]!.label).not.toBe(c[1]!.label);
    expect(c[1]!.label).toBe(ARC_PICKER_COPY.arc(2, arcById("summer").title));
    expect(c[2]!.sub).toBe(harder.blurb);
    expect(c[2]!.sub).not.toMatch(/character|expert|easier|other players/i);
    expect(c[2]!.to).toStrictEqual({
      mode: "arcPlay",
      arc: "summer",
      variant: "xl",
      difficulty: "harder",
    });
    expect(c[2]!.lines).toHaveLength(1);
    expect(c[0]!.label).not.toMatch(/harder/);
  });
  it("gives no two entries the same arc label before the title", () => {
    const prefixes = arcChoices("xl", []).map((c) => c.label.split(":")[0]);
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });
  it("shows only harder bests under the harder item", () => {
    const list = [{ id: "5|summer|xl|1", entry: entry(80) }];
    expect(arcChoices("xl", list)[2]!.lines).toEqual([ARC_PICKER_COPY.noBests]);
  });
  it("asks before the harder summer replaces a held summer", () => {
    const to = arcChoices("xl", [])[2]!.to;
    expect(needsReplaceConfirm(to, true)).toBe(true);
    expect(needsReplaceConfirm(to, false)).toBe(false);
  });
  it("says so when there is no score yet", () => {
    expect(arcChoices("ar", [])[1]!.lines).toHaveLength(1);
  });
  it("keeps the standard summer item byte-identical when harder bests are saved too", () => {
    const list = [
      { id: "5|summer|xl|9|harder", entry: entry(990) },
      { id: "5|summer|xl|4", entry: entry(400) },
      { id: "5|summer|xl|8|harder", entry: entry(880) },
      { id: "5|summer|xl|3", entry: entry(300) },
      { id: "5|tutorial|xl|1", entry: entry(700) },
      { id: "5|summer|xl|2", entry: entry(200) },
      { id: "5|summer|xl|1", entry: entry(100) },
    ];
    const summer = arcById("summer");
    // Key order matters to byte identity: label, sub, to, lines.
    const expected = {
      label: ARC_PICKER_COPY.arc(2, summer.title),
      sub: summer.blurb,
      to: { mode: "arcPlay", arc: "summer", variant: "xl" },
      lines: [
        ARC_PICKER_COPY.bestsHead,
        ARC_PICKER_COPY.best(400, 390, 10),
        ARC_PICKER_COPY.best(300, 290, 10),
        ARC_PICKER_COPY.best(200, 190, 10),
      ],
    };
    expect(JSON.stringify(arcChoices("xl", list)[1])).toBe(
      JSON.stringify(expected),
    );
    expect(JSON.stringify(pickerChoices("xl", null, list)[1])).toBe(
      JSON.stringify(expected),
    );
  });
});

describe("bestsText", () => {
  it("keeps this arc only and caps the list", () => {
    const list = [
      { id: "1|tutorial|xl|1", entry: entry(99) },
      ...[1, 2, 3, 4].map((n) => ({ id: `1|summer|xl|${n}`, entry: entry(n) })),
    ];
    const t = bestsText("summer", "xl", list);
    expect(t).toHaveLength(3);
    expect(t[0]).toBe(
      `1 score (${CHOICES_SCORE_LABEL} -9, ${OUTCOME_SCORE_LABEL} 10)`,
    );
  });

  describe("with no entries given, reads the browser's saved bests", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    /** A window whose localStorage holds these runs, recorded through the real module. */
    function stubSaved(runs: readonly [BestKey, number][]): void {
      const data = new Map<string, string>();
      const localStorage: BestStorage = {
        getItem: (k) => data.get(k) ?? null,
        setItem: (k, v) => void data.set(k, v),
      };
      for (const [key, total] of runs)
        recordRun(
          bestId(key),
          {
            total,
            choices: total - 10,
            outcomeScore: 10,
          },
          localStorage,
        );
      vi.stubGlobal("window", { localStorage });
    }

    const key = (seed: number, over: Partial<BestKey> = {}): BestKey => ({
      scoreVersion: 5,
      arc: "summer",
      variant: "xl",
      seed,
      ...over,
    });

    it("lists this variant and difficulty, best first", () => {
      stubSaved([
        [key(1), 100],
        [key(2), 300],
        [key(3), 200],
        [key(4, { difficulty: "harder" }), 900],
        [key(5, { variant: "ar" }), 800],
        [key(6, { arc: "tutorial" }), 700],
      ]);
      expect(bestsText("summer", "xl")).toEqual([
        ARC_PICKER_COPY.best(300, 290, 10),
        ARC_PICKER_COPY.best(200, 190, 10),
        ARC_PICKER_COPY.best(100, 90, 10),
      ]);
      expect(bestsText("summer", "xl", undefined, 3, "harder")).toEqual([
        ARC_PICKER_COPY.best(900, 890, 10),
      ]);
      expect(bestsText("summer", "ar")).toEqual([
        ARC_PICKER_COPY.best(800, 790, 10),
      ]);
    });

    it("is empty when nothing is saved", () => {
      stubSaved([]);
      expect(bestsText("summer", "xl")).toEqual([]);
    });

    it("is empty, without throwing, when reading storage throws", () => {
      vi.stubGlobal("window", {
        get localStorage(): never {
          throw new Error("blocked");
        },
      });
      expect(bestsText("summer", "xl")).toEqual([]);
    });
  });
});

describe("completeButtons", () => {
  it("replays a summer with its seed and offers a new game", () => {
    const b = completeButtons("summer", "xl", 7, () => 42);
    expect(b.map((x) => x.label)).toEqual([
      COMPLETE_LABELS.replay,
      COMPLETE_LABELS.newGame,
      COMPLETE_LABELS.chooseArc,
      COMPLETE_LABELS.changeDisease,
    ]);
    expect(b[0]!.to).toEqual({
      mode: "arcPlay",
      arc: "summer",
      variant: "xl",
      seed: 7,
    });
    expect(b[1]!.to).toEqual({
      mode: "arcPlay",
      arc: "summer",
      variant: "xl",
      seed: 42,
    });
  });
  it("replays, goes back to the arcs or to the title", () => {
    const b = completeButtons("tutorial", "ar").slice(1);
    expect(b.map((x) => x.label)).toEqual([
      COMPLETE_LABELS.replay,
      COMPLETE_LABELS.chooseArc,
      COMPLETE_LABELS.changeDisease,
    ]);
    expect(b[0]!.to).toEqual({
      mode: "arcPlay",
      arc: "tutorial",
      variant: "ar",
    });
    expect(b[1]!.to).toEqual({ mode: "arcs", variant: "ar" });
    expect(b[2]!.to).toEqual({ mode: "title" });
  });
  it("Arc 1 leads on to Arc 2 as its primary button; Arc 2 has no such button", () => {
    const [first, replay] = completeButtons("tutorial", "xl");
    expect(first).toEqual({
      label: COMPLETE_LABELS.goOn(2),
      primary: true,
      to: { mode: "arcPlay", arc: "summer", variant: "xl" },
    });
    expect(replay!.primary).toBeFalsy();
    expect(
      completeButtons("summer", "xl").some((b) =>
        ARCS.some((a) => b.label === COMPLETE_LABELS.goOn(a.number)),
      ),
    ).toBe(false);
  });
  it("going on to Arc 2 asks before replacing a held summer", () => {
    expect(
      needsReplaceConfirm(completeButtons("tutorial", "xl")[0]!.to, true),
    ).toBe(true);
  });
});

describe("parseStart", () => {
  it("starts Arc 1 at part B with ?part=b, and only Arc 1", () => {
    expect(parseStart(q("arc=1&part=b"))).toEqual({
      kind: "arc",
      arc: "tutorial",
      variant: "xl",
      part: "b",
    });
    expect(parseStart(q("arc=1"))).toEqual({
      kind: "arc",
      arc: "tutorial",
      variant: "xl",
    });
    expect(parseStart(q("arc=2&part=b"))).not.toHaveProperty("part");
  });
  it("boots to the title with no relevant parameters", () => {
    expect(parseStart(q(""))).toEqual({ kind: "title" });
    expect(parseStart(q("foo=1"))).toEqual({ kind: "title" });
  });
  it("keeps every debug entry out of the title", () => {
    for (const s of [
      "mode=life",
      "mode=battle",
      "seed=5",
      "reservoirs=staph:2",
      "med=0.5",
      "goal=10",
      "scenario=first-board",
    ])
      expect(parseStart(q(s))).toEqual({ kind: "debug" });
  });
  it("starts an arc or opens the picker from ?arc and ?variant", () => {
    expect(parseStart(q("arc=1"))).toEqual({
      kind: "arc",
      arc: "tutorial",
      variant: "xl",
    });
    expect(parseStart(q("arc=2&variant=ar"))).toEqual({
      kind: "arc",
      arc: "summer",
      variant: "ar",
    });
    expect(parseStart(q("variant=ar"))).toEqual({
      kind: "arcs",
      variant: "ar",
    });
    expect(parseStart(q("variant=ar&seed=3"))).toEqual({ kind: "debug" });
  });
});

describe("held summer", () => {
  const camp = () => createRun({ seed: 3, now: () => 0 }).campaign();
  const week1 = HELD_COPY.week(1, 2);
  const xl = variantById("xl").label;

  it("says the week and day in plain words", () => {
    const c = camp();
    expect(heldLine(c, "xl")).toBe(`${HELD_COPY.day(week1, 1)} · ${xl}`);
    const later = { ...c, life: { ...c.life, day: 2 } };
    expect(heldLine(later, "ar")).toBe(
      `${HELD_COPY.day(week1, 3)} · ${variantById("ar").label}`,
    );
  });
  it("says the end of the week once every day is played", () => {
    const c = camp();
    const over = { ...c, life: { ...c.life, day: PARAMS.life.days } };
    expect(heldLine(over, "xl")).toBe(`${HELD_COPY.endOfWeek(week1)} · ${xl}`);
  });
  it("names a waiting fight and a finished one", () => {
    const c = camp();
    expect(heldLine({ ...c, mode: "battle" }, "xl")).toBe(
      `${HELD_COPY.fight(week1)} · ${xl}`,
    );
    expect(heldLine({ ...c, mode: "outcome" }, "xl")).toBe(
      `${HELD_COPY.afterFight(week1)} · ${xl}`,
    );
  });
  it("names a waiting skirmish and resumes it on the skin game", () => {
    const c = camp();
    const skin = { ...c, mode: "skin" as const };
    expect(heldLine(skin, "xl")).toBe(`${HELD_COPY.skirmish(week1)} · ${xl}`);
    expect(resumeTarget(skin)).toBe("skin");
  });
  it("offers Continue only with a held run", () => {
    expect(continueChoice(null)).toBeNull();
    const item = continueChoice({ campaign: camp(), variant: "xl" });
    expect(item?.label).toBe(CONTINUE_LABEL);
    expect(item?.to).toEqual({ mode: "continue" });
    expect(item?.sub?.startsWith(week1)).toBe(true);
  });
  it("puts Continue first in the arc picker only with a held run", () => {
    const plain = pickerChoices("xl", null, []);
    expect(plain.map((c) => c.label)).toEqual(
      arcChoices("xl", []).map((c) => c.label),
    );
    const held = pickerChoices("xl", { campaign: camp(), variant: "ar" }, []);
    expect(held).toHaveLength(plain.length + 1);
    expect(held[0]).toEqual(
      continueChoice({ campaign: camp(), variant: "ar" }),
    );
    expect(held[0]?.to).toEqual({ mode: "continue" });
    expect(needsReplaceConfirm(held[0]?.to, true)).toBe(false);
    expect(needsReplaceConfirm(held[2]?.to, true)).toBe(true);
  });
  it("resumes on the screen the campaign mode names", () => {
    const c = camp();
    expect(resumeTarget(c)).toBe("life");
    expect(resumeTarget({ ...c, mode: "battle" })).toBe("battle");
    expect(resumeTarget({ ...c, mode: "outcome", result: null })).toBe(
      "battle",
    );
    expect(resumeTarget({ ...c, mode: "done" })).toBe("summary");
  });
  it("resumes a finished skin skirmish by moving on, not by mounting a battle", () => {
    const c = camp();
    const skin = {
      kind: "skirmish",
      game: "skin",
      reasons: [],
      outcome: skinSkirmish("cleared", 6),
    } as CycleResult;
    expect(
      resumeTarget({ ...c, mode: "outcome", result: skin, battle: null }),
    ).toBe("nextWeek");
  });
  it("resumes a finished lung skirmish or a full battle on the battle", () => {
    const c = camp();
    const lung = {
      kind: "skirmish",
      game: "lung",
      reasons: [],
      outcome: skirmishFromBattle({
        grade: "cleared",
        backupReasons: [],
        freeGerms: 0,
        reservoirs: [],
        tissue: { health: 20, max: 20, lost: 0 },
        energy: 2,
        turnsPlayed: 6,
      }),
    } as CycleResult;
    expect(resumeTarget({ ...c, mode: "outcome", result: lung })).toBe(
      "battle",
    );
  });
  it("follows a finished week with the next life, or the summary after the last", () => {
    const run = createRun({ seed: 3, now: () => 0 });
    expect(screenAfterWeek(run)).toEqual({ mode: "life", run });
    const last = {
      campaign: () => ({ ...run.campaign(), mode: "done" }),
    } as unknown as Run;
    expect(screenAfterWeek(last)).toEqual({ mode: "summary", run: last });
  });
  it("asks before replacing a summer, only for a summer", () => {
    const summer = { mode: "arcPlay", arc: "summer", variant: "xl" } as const;
    const fight = { mode: "arcPlay", arc: "tutorial", variant: "xl" } as const;
    expect(needsReplaceConfirm(summer, true)).toBe(true);
    expect(needsReplaceConfirm(summer, false)).toBe(false);
    expect(needsReplaceConfirm(fight, true)).toBe(false);
    expect(needsReplaceConfirm({ mode: "title" }, true)).toBe(false);
    expect(needsReplaceConfirm(undefined, true)).toBe(false);
  });
});

describe("isDebugStart", () => {
  it("is true for the developer levers, even beside an arc", () => {
    for (const s of [
      "mode=life",
      "seed=3",
      "arc=2&seed=3",
      "med=0.5",
      "goal=4",
    ])
      expect(isDebugStart(q(s))).toBe(true);
  });
  it("is false for a patient's start, with or without the facilitator flag", () => {
    for (const s of [
      "",
      "arc=2",
      "variant=ar",
      "facilitator=1",
      "facilitator=1&arc=2",
    ])
      expect(isDebugStart(q(s))).toBe(false);
  });
});

describe("parseEvent", () => {
  it("reads a known event id, none as no event, and leaves anything else to the draw", () => {
    expect(parseEvent("stomachBug")).toBe("stomachBug");
    expect(parseEvent("none")).toBeNull();
    expect(parseEvent("nope")).toBeUndefined();
    expect(parseEvent("")).toBeUndefined();
    expect(parseEvent(null)).toBeUndefined();
  });
});

describe("parseDifficulty", () => {
  it("reads harder only", () => {
    expect(parseDifficulty("harder")).toBe("harder");
    for (const raw of ["standard", "Harder", "", "nope", null])
      expect(parseDifficulty(raw)).toBeUndefined();
  });
  it("is a debug lever that leaves the start alone", () => {
    expect(isDebugStart(q("difficulty=harder"))).toBe(true);
    expect(parseStart(q("difficulty=harder"))).toEqual({ kind: "debug" });
  });
  it("rides an arc start as a choice, since the arc's intro drops it from the address", () => {
    expect(parseStart(q("difficulty=harder&arc=2&variant=ar"))).toEqual({
      kind: "arc",
      arc: "summer",
      variant: "ar",
      difficulty: "harder",
    });
    expect(parseStart(q("difficulty=harder&arc=1"))).toEqual({
      kind: "arc",
      arc: "tutorial",
      variant: "xl",
    });
  });
});

describe("the difficulty through the screens", () => {
  it("carries it into Replay, New game and nothing else", () => {
    const b = completeButtons("summer", "xl", 7, () => 99, "harder");
    expect(b.find((x) => x.label === COMPLETE_LABELS.replay)?.to).toEqual({
      mode: "arcPlay",
      arc: "summer",
      variant: "xl",
      seed: 7,
      difficulty: "harder",
    });
    expect(b.find((x) => x.label === COMPLETE_LABELS.newGame)?.to).toEqual({
      mode: "arcPlay",
      arc: "summer",
      variant: "xl",
      seed: 99,
      difficulty: "harder",
    });
    expect(b.find((x) => x.label === COMPLETE_LABELS.chooseArc)?.to).toEqual({
      mode: "arcs",
      variant: "xl",
    });
  });
  it("carries none without one", () => {
    for (const x of completeButtons("summer", "xl", 7, () => 99))
      expect(x.to).not.toHaveProperty("difficulty");
  });
  it("never gives the tutorial arc a difficulty", () => {
    for (const x of completeButtons(
      "tutorial",
      "xl",
      undefined,
      () => 1,
      "harder",
    ))
      expect(x.to).not.toHaveProperty("difficulty");
  });
  it("names a harder summer in the held line, and only then", () => {
    const std = createRun({ seed: 3, now: () => 0 }).campaign();
    const hard = createRun({
      seed: 3,
      difficulty: "harder",
      now: () => 0,
    }).campaign();
    const day1 = `${HELD_COPY.day(HELD_COPY.week(1, 2), 1)} · ${variantById("xl").label}`;
    expect(heldLine(std, "xl")).toBe(day1);
    expect(heldLine(hard, "xl")).toBe(`${day1} · ${HARDER_LINE}`);
  });
  it("records a harder run under the harder id and a standard one unchanged", () => {
    const std = { arc: "summer", variant: "xl", seed: 4 } as const;
    expect(runBestId(std, 5)).toBe("5|summer|xl|4");
    expect(runBestId({ ...std, difficulty: "harder" }, 5)).toBe(
      "5|summer|xl|4|harder",
    );
  });
});

describe("restartRequest", () => {
  const base = { arc: "summer", variant: "xl", seed: 4 } as const;
  it("is today's request for a standard summer, with no difficulty key", () => {
    expect(restartRequest({ ...base, difficulty: "standard" })).toEqual({
      mode: "arcPlay",
      arc: "summer",
      variant: "xl",
      seed: 4,
      introSeen: true,
    });
    expect(
      restartRequest({ ...base, difficulty: "standard" }),
    ).not.toHaveProperty("difficulty");
  });
  it("keeps a harder summer harder", () => {
    expect(restartRequest({ ...base, difficulty: "harder" })).toMatchObject({
      difficulty: "harder",
      seed: 4,
    });
  });
  it("never gives the tutorial arc a difficulty", () => {
    expect(
      restartRequest({ ...base, arc: "tutorial", difficulty: "harder" }),
    ).not.toHaveProperty("difficulty");
  });
});

describe("replaceConfirmCard", () => {
  const noop = () => {};
  const labels = (save?: () => string) =>
    (replaceConfirmCard({ keep: noop, replace: noop, save }).buttons ?? []).map(
      (b) => b.label,
    );

  it("is a question card whose first (focused) button keeps the summer", () => {
    const card = replaceConfirmCard({ keep: noop, replace: noop });
    expect(card.focusFirstButton).toBe(true);
    expect(card.buttons?.[0]).toMatchObject({
      label: REPLACE_CONFIRM.keep,
      primary: true,
    });
    expect(labels()).toEqual([REPLACE_CONFIRM.keep, REPLACE_CONFIRM.replace]);
  });

  it("offers to save the log first, between keep and replace, when it can", () => {
    const card = replaceConfirmCard({
      keep: noop,
      replace: noop,
      save: () => "",
    });
    expect(card.paragraphs).toEqual([REPLACE_CONFIRM.text, EXPORT_FIRST.line]);
    expect(labels(() => "")).toEqual([
      REPLACE_CONFIRM.keep,
      EXPORT_FIRST.button,
      REPLACE_CONFIRM.replace,
    ]);
  });
});
