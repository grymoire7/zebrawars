// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { germName, germSub } from "../sim/germNames";
import { skinSkirmish, skirmishFromBattle } from "../sim/skirmish";
import type { BattleOutcome, BattleStatus, Reservoir } from "../sim/types";
import {
  BACKUP_REASON,
  CARRY,
  COMPARE_HEAD,
  ENDED,
  ENERGY_LEFT,
  GRADE,
  MEANING,
  OUTCOME_BUTTONS,
  SKIRMISH_COPY,
  START_NEXT,
  TISSUE_LEFT,
  TURNS_PLAYED,
  WEEK_HEAD,
  tissueLost,
  createOutcomeOverlay,
  type ArcCard,
  type OutcomeExtra,
  type OutcomeOverlay,
} from "./outcome";

// The overlay paints outcomeCardView (unit-tested in outcome.test.ts); these tests check what the
// painted card shows for each kind: standalone, campaign week, arc Part B and skirmish.

const battle = (over: Partial<BattleOutcome> = {}): BattleOutcome => ({
  grade: "contained",
  backupReasons: [],
  freeGerms: 0,
  reservoirs: [],
  tissue: { health: 90, max: 100, lost: 10 },
  energy: 6,
  turnsPlayed: 7,
  ...over,
});

const status = (reason: BattleStatus["reason"]): BattleStatus => ({
  over: true,
  reason,
  turnsLeft: 0,
});

const reservoir = (
  kind: Reservoir["kind"],
  size: number,
  source: Reservoir["source"],
): Reservoir => ({ kind, size, source, sourceId: `${source}-1` });

const extra: OutcomeExtra = {
  nextLabel: "Start week 3",
  kept: 0,
  dropped: 0,
  energyNext: 8,
  lastWeek: false,
};

let root: HTMLElement;
let overlay: OutcomeOverlay;
let ac: AbortController;

beforeEach(() => {
  root = document.createElement("div");
  document.body.append(root);
  ac = new AbortController();
  const noop = () => {};
  overlay = createOutcomeOverlay(
    root,
    { onPlayAgain: noop, onNewSeed: noop, onReplay: noop, onNext: noop },
    ac.signal,
  );
});

afterEach(() => {
  ac.abort();
  document.body.replaceChildren();
});

const card = () => root.querySelector<HTMLElement>('[role="dialog"]')!;

/** Shown: neither it nor any ancestor up to the root is display:none. */
const shown = (el: Element | null): boolean => {
  for (let e = el as HTMLElement | null; e && e !== root; e = e.parentElement)
    if (e.style.display === "none") return false;
  return !!el;
};

const texts = (selector: string) =>
  [...card().querySelectorAll(selector)]
    .filter(shown)
    .map((e) => e.textContent ?? "");

/** The labels of the card's visible buttons, in order. */
const buttons = () => texts("button");

/** Whether any visible element's own text is exactly `text`. */
const hasText = (text: string) =>
  [...card().querySelectorAll("*")].some(
    (e) =>
      shown(e) &&
      [...e.childNodes].some(
        (n) => n.nodeType === Node.TEXT_NODE && n.textContent === text,
      ),
  );

const bodyText = () =>
  [...card().querySelectorAll("*")]
    .filter(shown)
    .flatMap((e) =>
      [...e.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent),
    )
    .join(" ");

/** Visible elements with nothing in them (an empty box still draws its padding and background); the table's blank corner cell is meant. */
const emptyShown = () =>
  [...card().querySelectorAll("*")].filter(
    (e) => shown(e) && e.childNodes.length === 0 && e.tagName !== "TH",
  );

/** The visible carry rows' main lines (a carry row has a germ sub line; a reason does not). */
const carryRows = () =>
  [...card().querySelectorAll("ul li")]
    .filter((li) => shown(li) && li.querySelector("div"))
    .map((li) =>
      [...li.childNodes]
        .filter((n) => n.nodeName !== "DIV")
        .map((n) => n.textContent)
        .join(""),
    );

/** Every meaning-box line these fixtures can produce (they keep and drop at most 3). */
const MEANING_LINES = new Set<string>([
  MEANING.clearNext,
  MEANING.clearLast,
  MEANING.symptoms,
  ...[1, 2, 3].flatMap((n) => [
    MEANING.rideAlong(n, false),
    MEANING.rideAlong(n, true),
    MEANING.settle(n),
  ]),
]);

/** The visible meaning-box lines, in order. */
const meaningShown = () =>
  [...card().querySelectorAll("div")]
    .filter(
      (d) =>
        shown(d) &&
        d.childElementCount === 0 &&
        MEANING_LINES.has(d.textContent ?? ""),
    )
    .map((d) => d.textContent);

describe("outcome overlay: standalone battle", () => {
  it("shows the heading, the reasons, the stats and the standalone buttons", () => {
    overlay.show(
      battle({ grade: "neededBackup", backupReasons: ["tissue"] }),
      status("maxTurns"),
      { kind: "standalone" },
    );
    expect(texts("h2")).toEqual([GRADE.neededBackup.title]);
    expect(hasText(GRADE.neededBackup.summary)).toBe(true);
    expect(texts("li")).toEqual([ENDED.maxTurns, BACKUP_REASON.tissue]);
    expect(bodyText()).toContain(
      TISSUE_LEFT(90, 100) + tissueLost(10) + TURNS_PLAYED(7),
    );
    expect(buttons()).toEqual([
      OUTCOME_BUTTONS.again,
      OUTCOME_BUTTONS.fresh,
      OUTCOME_BUTTONS.replay,
      OUTCOME_BUTTONS.peek,
    ]);
  });

  it("leaves no empty box showing when a card has no luck line, reasons or This week block", () => {
    overlay.show(battle(), status(null), { kind: "standalone" });
    expect(emptyShown()).toEqual([]);
    overlay.showSkirmish(skinSkirmish("cleared", 5), extra);
    expect(emptyShown()).toEqual([]);
  });

  it("says nothing carries forward when no germs are left, with no meaning box or table", () => {
    overlay.show(battle(), status("noFreeGerms"), { kind: "standalone" });
    expect(hasText(CARRY.none)).toBe(true);
    expect(card().querySelector("table")).toBeNull();
    expect(meaningShown()).toEqual([]);
    expect(hasText(WEEK_HEAD)).toBe(false);
  });

  it("lists one carry row per reservoir, naming the germ, its size and where it is held", () => {
    overlay.show(
      battle({
        reservoirs: [
          reservoir("strep", 3, "swarm"),
          reservoir("staph", 1, "granuloma"),
        ],
      }),
      status("maxTurns"),
      { kind: "standalone" },
    );
    expect(hasText(CARRY.head)).toBe(true);
    expect(carryRows()).toEqual([
      `${germName("strep")}, size 3: ${CARRY.where.swarm}`,
      `${germName("staph")}, size 1: ${CARRY.where.granuloma}`,
    ]);
    expect(
      [...card().querySelectorAll("ul li div")].map((d) => d.textContent),
    ).toEqual([germSub("strep"), germSub("staph")]);
  });
});

describe("outcome overlay: campaign week", () => {
  it("goes Next under the week's label, without play again or a new seed", () => {
    overlay.show(battle(), status("noFreeGerms"), { kind: "week", extra });
    expect(buttons()).toEqual([
      "Start week 3",
      OUTCOME_BUTTONS.replay,
      OUTCOME_BUTTONS.peek,
    ]);
    expect(bodyText()).toContain(START_NEXT(8).trim());
  });

  it("says next week starts clear when nothing is kept, or nothing carries on the last week", () => {
    overlay.show(battle(), status("noFreeGerms"), { kind: "week", extra });
    expect(hasText(MEANING.clearNext)).toBe(true);
    overlay.show(battle(), status("noFreeGerms"), {
      kind: "week",
      extra: { ...extra, lastWeek: true },
    });
    expect(hasText(MEANING.clearLast)).toBe(true);
    expect(hasText(MEANING.clearNext)).toBe(false);
  });

  it("explains what the kept germs may mean, and how many settle on their own", () => {
    overlay.show(
      battle({ reservoirs: [reservoir("strep", 2, "hidden")] }),
      status("maxTurns"),
      { kind: "week", extra: { ...extra, kept: 2, dropped: 1 } },
    );
    expect(hasText(CARRY.head)).toBe(true);
    expect(carryRows()).toEqual([
      `${germName("strep")}, size 2: ${CARRY.where.hidden}`,
    ]);
    expect(hasText(MEANING.rideAlong(2, false))).toBe(true);
    expect(hasText(MEANING.symptoms)).toBe(true);
    expect(hasText(MEANING.settle(1))).toBe(true);
  });

  it("leaves out the settle line when none are dropped, and says the days after on the last week", () => {
    overlay.show(battle(), status("maxTurns"), {
      kind: "week",
      extra: { ...extra, kept: 1, lastWeek: true },
    });
    expect(hasText(MEANING.rideAlong(1, true))).toBe(true);
    expect(bodyText()).not.toContain(MEANING.settle(0));
    expect(meaningShown()).toEqual([
      MEANING.rideAlong(1, true),
      MEANING.symptoms,
    ]);
  });

  it("shows the luck line and the This week block", () => {
    overlay.show(battle(), status("noFreeGerms"), {
      kind: "week",
      extra: {
        ...extra,
        luck: "The odds were 1 in 3.",
        stillHard: "Your plan was strong.",
        week: [
          { label: "Lived", text: "Careful" },
          { label: "Score", text: "12" },
        ],
      },
    });
    expect(hasText("The odds were 1 in 3. Your plan was strong.")).toBe(true);
    expect(hasText(WEEK_HEAD)).toBe(true);
    expect(texts("span")).toEqual(["Lived", "Careful", "Score", "12"]);
  });
});

describe("outcome overlay: arc", () => {
  const partB: ArcCard = {
    summary: "Part B words",
    rows: [
      { label: "Tissue", before: "80", now: "95" },
      { label: "Turns", before: "9", now: "6" },
    ],
  };

  it("Part B shows the before and now table in place of carry rows and stats", () => {
    overlay.show(
      battle({ reservoirs: [reservoir("strep", 2, "swarm")] }),
      status("noFreeGerms"),
      { kind: "arc", label: "Finish Part B", card: partB },
    );
    expect(hasText("Part B words")).toBe(true);
    const rows = [...card().querySelectorAll("table tr")].map((tr) =>
      [...tr.children].map((c) => c.textContent),
    );
    expect(rows).toEqual([
      ["", COMPARE_HEAD.before, COMPARE_HEAD.now],
      ["Tissue", "80", "95"],
      ["Turns", "9", "6"],
    ]);
    expect(hasText(CARRY.head)).toBe(false);
    expect(bodyText()).not.toContain(TURNS_PLAYED(7));
    expect(buttons()).toEqual([
      "Finish Part B",
      OUTCOME_BUTTONS.replay,
      OUTCOME_BUTTONS.peek,
    ]);
  });

  it("shows the note instead of a table when Part A was skipped", () => {
    overlay.show(battle(), status("noFreeGerms"), {
      kind: "arc",
      label: "Finish",
      card: { rows: [], note: "You skipped Part A." },
    });
    expect(card().querySelector("table")).toBeNull();
    expect(hasText("You skipped Part A.")).toBe(true);
  });

  it("an arc battle without a card keeps the carry rows and stats", () => {
    overlay.show(battle(), status("noFreeGerms"), {
      kind: "arc",
      label: "Finish",
    });
    expect(card().querySelector("table")).toBeNull();
    expect(hasText(CARRY.none)).toBe(true);
    expect(bodyText()).toContain(TURNS_PLAYED(7));
  });
});

describe("outcome overlay: skirmish", () => {
  it("shows the gentle copy and the energy line, never reasons, carry rows or a table", () => {
    overlay.showSkirmish(skinSkirmish("notCleared", 5), extra);
    expect(texts("h2")).toEqual([SKIRMISH_COPY.notCleared.title]);
    expect(hasText(SKIRMISH_COPY.notCleared.summary)).toBe(true);
    expect(hasText(START_NEXT(8).trim())).toBe(true);
    expect(texts("li")).toEqual([]);
    expect(card().querySelector("table")).toBeNull();
    expect(hasText(CARRY.none)).toBe(false);
    expect(meaningShown()).toEqual([]);
    expect(bodyText()).not.toContain(TISSUE_LEFT(90, 100));
  });

  it("a campaign skirmish goes Next; the skin game has no replay", () => {
    overlay.showSkirmish(skinSkirmish("cleared", 5), extra);
    expect(buttons()).toEqual(["Start week 3", OUTCOME_BUTTONS.peek]);
  });

  it("a lone lung skirmish offers play again, a new seed and replay", () => {
    overlay.showSkirmish(skirmishFromBattle(battle({ grade: "cleared" })));
    expect(buttons()).toEqual([
      OUTCOME_BUTTONS.again,
      OUTCOME_BUTTONS.fresh,
      OUTCOME_BUTTONS.replay,
      OUTCOME_BUTTONS.peek,
    ]);
    expect(hasText(ENERGY_LEFT(6))).toBe(true);
  });
});

describe("outcome overlay: reuse", () => {
  const busyWeek = () =>
    overlay.show(
      battle({ reservoirs: [reservoir("strep", 2, "swarm")] }),
      status("maxTurns"),
      {
        kind: "week",
        extra: {
          ...extra,
          kept: 2,
          luck: "Lucky.",
          week: [{ label: "Lived", text: "Careful" }],
        },
      },
    );

  const nothingLeftOver = () => {
    expect(meaningShown()).toEqual([]);
    expect(carryRows()).toEqual([]);
    expect(hasText(CARRY.head)).toBe(false);
    expect(bodyText()).not.toContain("Lucky.");
    expect(hasText(WEEK_HEAD)).toBe(false);
  };

  it("an arc Part B card clears a week's carry rows, meaning box, luck line and This week block", () => {
    busyWeek();
    overlay.show(battle(), status("noFreeGerms"), {
      kind: "arc",
      label: "Finish",
      card: { rows: [{ label: "Tissue", before: "1", now: "2" }] },
    });
    nothingLeftOver();
  });

  it("a skirmish card clears a week's carry rows and an arc's table", () => {
    busyWeek();
    overlay.showSkirmish(skinSkirmish("cleared", 5), extra);
    nothingLeftOver();
    overlay.show(battle(), status("noFreeGerms"), {
      kind: "arc",
      label: "Finish",
      card: { rows: [{ label: "Tissue", before: "1", now: "2" }] },
    });
    overlay.showSkirmish(skinSkirmish("cleared", 5), extra);
    expect(card().querySelector("table")).toBeNull();
  });
});
