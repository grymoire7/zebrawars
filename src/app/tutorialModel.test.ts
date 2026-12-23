import { describe, expect, it } from "vitest";
import { BOTS, playBattle } from "../sim/battle/bots";
import { germList, germName } from "../sim/germNames";
import { loadScenario, TUTORIAL_SEED } from "../sim/scenarios";
import type { BattleState } from "../sim/types";
import { ARC_1_INTRO, ARCS, BEGIN_LABEL } from "./arcs";
import {
  afterPart,
  FIGHT_LABEL,
  introCardFor,
  PART_LABEL,
  parseTutorialPart,
  partAResult,
  partAStoryCard,
  partAfterIntro,
  STORY_BUTTON,
  STORY_COPY,
  STORY_TITLE,
} from "./tutorialModel";

const A = () => loadScenario("tutorial-a", TUTORIAL_SEED) as BattleState;
const text = (c: { paragraphs: readonly string[] }) => c.paragraphs.join(" ");

describe("the intro card", () => {
  it("shows the arc intro, then the story setup, with Begin and a skip", () => {
    const arc = ARCS[0]!;
    const card = introCardFor(arc);
    expect(card.title).toBe("Before you knew it");
    expect(card.paragraphs[0]).toBe(arc.intro);
    expect(card.paragraphs.length).toBeGreaterThan(1);
    expect(card.begin).toBe(BEGIN_LABEL);
    expect(card.skip).toBe("Skip to after the diagnosis");
  });
  it("is generic: an arc with no skip gets Begin only", () => {
    const card = introCardFor({
      ...ARCS[1]!,
      play: { kind: "battle", scenario: "tutorial-a" },
    });
    expect(card).toEqual({
      title: ARCS[1]!.title,
      paragraphs: [ARCS[1]!.intro],
      begin: BEGIN_LABEL,
    });
  });
  it("Arc 2 opens with its own card: four short paragraphs, Begin, no skip", () => {
    const arc = ARCS[1]!;
    const card = introCardFor(arc);
    expect(card.title).toBe("A first summer");
    expect(card.paragraphs[0]).toBe(arc.intro);
    expect(card.paragraphs.length).toBeGreaterThanOrEqual(4);
    expect(card.paragraphs.length).toBeLessThanOrEqual(6);
    for (const p of card.paragraphs) expect(p.length).toBeLessThan(200);
    expect(card.begin).toBe(BEGIN_LABEL);
    expect(card.skip).toBeUndefined();
    const all = text(card);
    expect(all).not.toMatch(/lost|fail|defeat|your fault|\bwin\b|\blose\b/i);
  });
  it("the harder summer's card has its own title and opening, then the standard paragraphs", () => {
    const arc = ARCS[1]!;
    const standard = introCardFor(arc);
    const harder = introCardFor(arc, "harder");
    expect(harder.title).toBe(arc.harder!.title);
    expect(harder.paragraphs[0]).toBe(arc.harder!.intro);
    expect(harder.title).not.toBe(standard.title);
    expect(harder.paragraphs.slice(1)).toEqual(standard.paragraphs.slice(1));
    expect(harder.begin).toBe(standard.begin);
    expect(introCardFor(arc, "standard")).toEqual(standard);
  });
  it("Arc 1's card says what the arc is, then tells the story", () => {
    const card = introCardFor(ARCS[0]!);
    expect(card.paragraphs).toEqual([
      ARC_1_INTRO.shape,
      ARC_1_INTRO.before,
      ARC_1_INTRO.infection,
    ]);
    expect(ARC_1_INTRO.shape).toMatch(/one story/i);
    expect(ARC_1_INTRO.shape).toMatch(/two short fights/i);
    expect(ARC_1_INTRO.shape).toMatch(/before and after a diagnosis/i);
    expect(ARC_1_INTRO.shape).toMatch(/your own weeks.*Arc 2/i);
  });
});

describe("what follows what", () => {
  it("Begin plays part A, Skip goes straight to B, and B ends the arc", () => {
    expect(partAfterIntro("begin")).toBe("a");
    expect(partAfterIntro("skip")).toBe("b");
    expect(afterPart("a")).toBe("b");
    expect(afterPart("b")).toBe("complete");
  });
  it("reads ?part=b only", () => {
    expect(parseTutorialPart(new URLSearchParams("part=b"))).toBe("b");
    expect(parseTutorialPart(new URLSearchParams("part=a"))).toBeUndefined();
    expect(parseTutorialPart(new URLSearchParams(""))).toBeUndefined();
  });
});

describe("the label on each fight", () => {
  it("says which side of the diagnosis the fight is on, in the menu's words", () => {
    for (const part of ["a", "b"] as const)
      expect(FIGHT_LABEL[part].toLowerCase()).toBe(PART_LABEL[part]);
  });
});

describe("part A's story card", () => {
  it("puts the unfinished infection down to the missing tool, not the player", () => {
    const line = STORY_COPY.keptComing(germName("aspergillus"));
    expect(line).toMatch(/missing one tool/i);
    expect(line).toMatch(/no one could have/i);
    expect(line).not.toMatch(/you (should|could|failed|lost)|your fault/i);
  });
  it("names the finished strep and the unfinished mold for a player who acts", () => {
    const initial = A();
    const final = playBattle(BOTS.engulfAll!, A(), 1);
    const r = partAResult(initial, final.final);
    const card = partAStoryCard(r);
    expect(r.left).toEqual(["aspergillus"]);
    expect(card.title).toBe(STORY_TITLE);
    expect(card.button).toBe(STORY_BUTTON);
    expect(text(card)).toContain(germName("aspergillus"));
    expect(text(card)).toContain(
      STORY_COPY.keptComing(germName("aspergillus")),
    );
    expect(card.paragraphs.at(-1)).toBe(STORY_COPY.diagnosis);
  });
  it("says what is left even when the player did nothing", () => {
    const initial = A();
    const r = partAResult(initial, playBattle(BOTS.hold!, A(), 1).final);
    expect(r.finished).toEqual([]);
    expect(r.left).toContain("aspergillus");
    // Nothing finished, so no finished-off line: the opening, what kept coming back, the diagnosis.
    expect(partAStoryCard(r).paragraphs).toEqual([
      STORY_COPY.opening,
      STORY_COPY.keptComing(germList(r.left)),
      STORY_COPY.diagnosis,
    ]);
  });
  it("falls back to the plain line when nothing shelled is left", () => {
    const card = partAStoryCard({ finished: ["strep"], left: [] });
    expect(card.paragraphs).toEqual([
      STORY_COPY.opening,
      STORY_COPY.finished(germName("strep")),
      STORY_COPY.tookEverything,
      STORY_COPY.diagnosis,
    ]);
  });
  it("slots a clear outcome and a score line in without moving anything else", () => {
    const base = partAStoryCard({ finished: [], left: ["aspergillus"] });
    const slotted = partAStoryCard(
      { finished: [], left: ["aspergillus"] },
      { outcome: "OUTCOME", score: "SCORE" },
    );
    expect(
      slotted.paragraphs.filter((p) => !["OUTCOME", "SCORE"].includes(p)),
    ).toEqual(base.paragraphs);
    const i = slotted.paragraphs.indexOf("OUTCOME");
    expect(slotted.paragraphs[i + 1]).toBe("SCORE");
    expect(slotted.paragraphs[i - 1]).toBe(
      STORY_COPY.keptComing(germName("aspergillus")),
    );
  });
});
