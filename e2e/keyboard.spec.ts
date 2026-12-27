import { expect, test, type Page } from "@playwright/test";
import { createBattleStages, type BattleStages } from "../src/app/battleStages";
import { firstInReadingOrder } from "../src/app/boardCursor";
import { BEGIN_LABEL, VARIANTS } from "../src/app/arcs";
import { COACH_CLOSE_LABEL, COACH_COPY } from "../src/app/coachModel";
import { STATUS_LABEL, UNPLACED_LABEL } from "../src/app/info";
import { DEFAULT_OPTIONS, loadoutFor } from "../src/app/loadoutOptions";
import { PLACE_LABEL, PLACEMENT_PROMPT_KEYS } from "../src/app/placementModel";
import { ARC_END_LABEL, STORY_BUTTON } from "../src/app/tutorialModel";
import { battleFromLoadout } from "../src/sim/battle/setup";
import { sameCoord } from "../src/sim/board";
import { swarmName } from "../src/sim/names";
import { PARAMS } from "../src/sim/params";
import { defaultSeedFor, type ScenarioName } from "../src/sim/scenarios";
import type { Coord } from "../src/sim/types";
import { BOARD_LABEL } from "../src/ui/boardStop";
import { HELP_CLOSE_LABEL } from "../src/ui/help";
import { PLAY_TURN_LABEL, SKIP_AHEAD_LABEL } from "../src/ui/hud";
import { plainText } from "../src/ui/italics";
import { tilePoints, watchErrors } from "./support";

// A whole battle with no pointer (#135): the board cursor, Enter, P, and where focus goes.

const board = (page: Page) => page.locator("#scene");
const focusIsNotLost = (page: Page) =>
  expect
    .poll(() => page.evaluate(() => document.activeElement?.tagName))
    .not.toBe("BODY");

/**
 * The same fight as the page's, played beside it with the game's own controllers, so that a test
 * knows what is on each tile. Every act goes to both; the page only ever gets keys.
 */
class KeyboardFight {
  readonly mirror: BattleStages;
  engulfs = 0;
  charges = 0;

  constructor(
    readonly page: Page,
    scenario: ScenarioName,
    residual: number,
    readonly seed = defaultSeedFor(scenario),
  ) {
    const start = battleFromLoadout(
      loadoutFor(scenario, seed, { ...DEFAULT_OPTIONS, residual }),
    );
    this.mirror = createBattleStages(
      () => start,
      () => {},
      { reducedMotion: true },
    );
  }

  /** Moves the cursor to a tile by way of the top left corner, then presses Enter. */
  async act(at: Coord) {
    const { width, height } = this.mirror.active().state().board;
    await expect(board(this.page)).toBeFocused();
    const press = async (key: string, times: number) => {
      for (let i = 0; i < times; i++) await this.page.keyboard.press(key);
    };
    await press("ArrowUp", height);
    await press("ArrowLeft", width);
    await press("ArrowDown", at.y);
    await press("ArrowRight", at.x);
    await this.page.keyboard.press("Enter");
    this.mirror.active().tap(at);
    await focusIsNotLost(this.page);
  }

  async place(vessels: readonly number[]) {
    for (const i of vessels) await this.act(PARAMS.battle.full.vessels[i]!);
    await this.page.keyboard.press("p");
    expect(this.mirror.place()).toBe(true);
    await expect(board(this.page)).toBeFocused();
  }

  /** Tabs from the board to the first charge button and presses Enter, twice. */
  async charge() {
    const b = this.mirror.battle()!;
    const kind = b.charges()[0]?.charge;
    if (!kind) return;
    b.pickCharge(kind);
    const target = firstInReadingOrder(b.dose().targets);
    if (!target) return b.pickCharge(null);
    const button = this.page.locator(`[data-key="charge-${kind}"]`);
    for (let i = 0; i < 40; i++) {
      await this.page.keyboard.press("Tab");
      if (await button.evaluate((e) => e === document.activeElement)) break;
    }
    await expect(button).toBeFocused();
    await this.page.keyboard.press("Enter");
    await expect(board(this.page)).toBeFocused();
    // The cursor is on the target already: a second Enter sets the charge, and plays no turn.
    await this.page.keyboard.press("Enter");
    b.tap(target);
    expect(b.chargeOrder()).not.toBeNull();
    await expect(this.page.locator('[data-key="dose-clear"]')).toBeVisible();
    this.charges++;
  }

  /** One turn's orders: engulf what is in reach, else move closer. After the first engulf, a charge too. */
  async order() {
    const b = this.mirror.battle()!;
    if (this.engulfs > 0) await this.charge();
    for (const { id } of b.state().swarms) {
      await this.page.keyboard.press(id.slice(1));
      b.pickNumber(Number(id.slice(1)));
      await expect(board(this.page)).toBeFocused();
      // A germ the charge kills cannot be engulfed as well.
      const charged = b.dose().queued;
      const germs = b
        .state()
        .germs.filter(
          (g) => !g.hidden && !(charged && sameCoord(g.at, charged)),
        );
      const hit = germs.find((g) => b.targets().some((t) => t.germId === g.id));
      const far = (c: Coord) =>
        Math.min(
          ...germs.map((g) => Math.abs(g.at.x - c.x) + Math.abs(g.at.y - c.y)),
        );
      const to = hit?.at ?? [...b.options()].sort((p, q) => far(p) - far(q))[0];
      if (!to) continue;
      await this.act(to);
      if (hit) this.engulfs++;
    }
  }

  async playTurn() {
    const b = this.mirror.battle()!;
    const { turn, maxTurns } = b.state();
    await expect(
      this.page.getByRole("button", {
        name: `${PLAY_TURN_LABEL} ${turn} of ${maxTurns}`,
      }),
    ).toBeVisible();
    await this.page.keyboard.press("p");
    b.endTurn();
    while (b.canPlayOut()) b.playOut();
    await focusIsNotLost(this.page);
  }

  async toTheEnd() {
    while (!this.mirror.battle()!.over()) {
      await this.order();
      await this.playTurn();
    }
  }
}

/** The standalone battle, with its first-visit How to play card closed by Enter. */
async function openByKeyboard(
  page: Page,
  scenario: ScenarioName = "first-board",
) {
  await page.goto(`./?mode=battle&seed=1&scenario=${scenario}`);
  await expect(
    page.getByRole("button", { name: HELP_CLOSE_LABEL }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
}

const card = (page: Page) => page.getByRole("dialog");
/** Tabs to a button and presses Enter on it. */
async function pressButton(page: Page, name: string) {
  const b = page.getByRole("button", { name });
  await expect(b).toBeVisible();
  for (let i = 0; i < 12; i++) {
    if (await b.evaluate((e) => e === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(b).toBeFocused();
  await page.keyboard.press("Enter");
}

test.describe("without playback", () => {
  test.use({ reducedMotion: "reduce" });

  test("Arc 1's fights can be played with no pointer, from Begin to the last card", async ({
    page,
  }) => {
    test.slow(); // two whole fights
    const problems = watchErrors(page);
    const residual = PARAMS.residualByVariant[VARIANTS[0]!.id];
    await page.goto("./?arc=1");
    await expect(card(page)).toBeVisible();
    await pressButton(page, BEGIN_LABEL);

    const a = new KeyboardFight(page, "tutorial-a", residual);
    await expect(page.locator("#coach")).toContainText(
      plainText(COACH_COPY.vessels("Choose")),
    );
    await a.place([0, 2, 4]);
    await a.toTheEnd();
    await expect(card(page)).toBeVisible();
    await pressButton(page, STORY_BUTTON);

    const b = new KeyboardFight(page, "tutorial-b", residual);
    await b.place([0, 2, 4]);
    await b.toTheEnd();
    await expect(card(page)).toBeFocused();
    expect(b.engulfs).toBeGreaterThan(0);
    expect(b.charges).toBeGreaterThan(0);
    await pressButton(page, ARC_END_LABEL);
    await expect(page.getByText(PLAY_TURN_LABEL)).toBeHidden();
    expect(problems()).toEqual([]);
  });

  test("S skips ahead, but Ctrl+S and Cmd+S do not; W does nothing", async ({
    page,
  }) => {
    test.slow();
    await openByKeyboard(page, "skirmish");
    const f = new KeyboardFight(page, "skirmish", PARAMS.residualKillChance, 1);
    await f.place([0, 2, 4]);
    while (!f.mirror.battle()!.canSkipAhead()) {
      expect(f.mirror.battle()!.over(), "no turn to skip").toBe(false);
      await f.order();
      await f.playTurn();
    }
    const skip = page.getByRole("button", { name: SKIP_AHEAD_LABEL });
    await expect(skip).toBeVisible();
    const main = page.locator(".zw-endturn-label");
    const turn = (await main.textContent())!;
    for (const key of ["Control+s", "Meta+s", "Alt+s", "w"]) {
      await page.keyboard.press(key);
      await expect(main).toHaveText(turn);
    }
    await page.keyboard.press("s");
    await expect(main).not.toHaveText(turn);
    await focusIsNotLost(page);
  });

  test("the opening card hands focus to the board, and Enter there never plays", async ({
    page,
  }) => {
    await openByKeyboard(page);
    await expect(board(page)).toBeFocused();
    await expect(board(page)).toHaveAccessibleName(BOARD_LABEL);
    expect(
      await board(page).evaluate((e) => getComputedStyle(e).outlineStyle),
    ).toBe("solid");

    // Closing a tip goes to the board as well.
    const close = page.getByRole("button", { name: COACH_CLOSE_LABEL });
    await close.focus();
    await page.keyboard.press("Enter");
    await expect(board(page)).toBeFocused();

    // The cursor starts on the first vessel, so Enter picks a swarm up and puts it down there.
    const placed = page.locator(".zw-hud-pick", { hasText: "Swarm 1" });
    await page.keyboard.press("Enter");
    await expect(placed).not.toContainText(UNPLACED_LABEL);
    await page.keyboard.press("Enter");
    await expect(placed).toContainText(UNPLACED_LABEL);
    await expect(page.locator("#dock")).toContainText(PLACEMENT_PROMPT_KEYS);

    // Tab is never captured.
    await page.keyboard.press("Tab");
    await expect(board(page)).not.toBeFocused();
  });

  test("T goes to the next useful tile, and 1, T, Enter orders an engulf (#136)", async ({
    page,
  }) => {
    await openByKeyboard(page);
    // The cursor starts on the first vessel; a taken vessel is off T's list, so T finds a free one.
    await page.keyboard.press("Enter");
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press("t");
      await page.keyboard.press("Enter");
    }
    const row = (n: number) =>
      page.locator(".zw-hud-pick", { hasText: swarmName(`s${n}`) });
    for (const n of [1, 2, 3])
      await expect(row(n)).not.toContainText(UNPLACED_LABEL);
    await page.keyboard.press("p");
    const playTurn = page.getByRole("button", { name: PLAY_TURN_LABEL });
    await expect(playTurn).toBeVisible();

    // Swarm 1 came in beside a germ.
    await page.keyboard.press("1");
    await page.keyboard.press("t");
    await page.keyboard.press("Enter");
    await expect(row(1)).toContainText(STATUS_LABEL.engulf);

    // Ctrl, Cmd and Alt with T are the browser's; T alone brings focus back to the board.
    await playTurn.focus();
    await page.evaluate(() => {
      window.addEventListener("keydown", (e) => {
        if (e.defaultPrevented) document.body.dataset.kept = e.key;
      });
    });
    for (const key of ["Control+t", "Meta+t", "Alt+t"]) {
      await page.keyboard.press(key);
      await expect(playTurn).toBeFocused();
    }
    expect(await page.evaluate(() => document.body.dataset.kept)).toBe(
      undefined,
    );
    await page.keyboard.press("Shift+T");
    await expect(board(page)).toBeFocused();
  });

  test("a mouse player sees no ring, and Enter after a press on the board plays the turn", async ({
    page,
  }) => {
    await page.goto("./?mode=battle&seed=1");
    await page.getByRole("button", { name: HELP_CLOSE_LABEL }).click();
    const points = await tilePoints(page);
    for (const v of [2, 3, 4].map((i) => PARAMS.battle.full.vessels[i]!)) {
      const p = points.get(`${v.x},${v.y}`)!;
      await page.mouse.click(p.x, p.y);
      await expect(board(page)).not.toBeFocused();
    }
    await page.getByRole("button", { name: PLACE_LABEL }).click();
    await expect(board(page)).not.toBeFocused();
    const main = page.locator(".zw-endturn-label");
    for (const turn of [1, 2]) {
      await expect(main).toContainText(`${PLAY_TURN_LABEL} ${turn} of`);
      // The first Enter leaves focus on the board; a press takes it off again.
      const p = points.get("0,3")!;
      await page.mouse.click(p.x, p.y);
      await expect(board(page)).not.toBeFocused();
      await page.keyboard.press("Enter");
    }
    await expect(main).toContainText(`${PLAY_TURN_LABEL} 3 of`);
  });
});

test("while a turn plays the arrows and T do nothing, and focus is on the board after it", async ({
  page,
}) => {
  await openByKeyboard(page);
  const f = new KeyboardFight(
    page,
    "first-board",
    PARAMS.residualKillChance,
    1,
  );
  await f.place([2, 3, 4]);
  const s1 = f.mirror
    .battle()!
    .state()
    .swarms.find((s) => s.id === "s1")!;
  expect(sameCoord(s1.at, PARAMS.battle.full.vessels[2]!)).toBe(true);

  const skip = page.getByRole("button", { name: "Skip", exact: true });
  await page.keyboard.press("p");
  await expect(skip).toBeVisible();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("t");
  await page.keyboard.press("Enter");
  await expect(skip).toBeHidden();
  await expect(board(page)).toBeFocused();
  // The cursor has not left Swarm 1's tile: Enter there picks the swarm.
  await page.keyboard.press("Enter");
  await expect(
    page.locator(".zw-hud-pick", { hasText: "Swarm 1" }),
  ).toHaveAttribute("aria-pressed", "true");
});
