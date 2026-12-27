import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { CONTINUE_LABEL } from "../src/app/arcModel";
import { BEGIN_LABEL } from "../src/app/arcs";
import { COACH_COPY } from "../src/app/coachModel";
import { MENU_LABEL } from "../src/app/gameMenuModel";
import { PLACE_LABEL } from "../src/app/placementModel";
import type { SavedRun } from "../src/app/savedRun";
import { SUMMER_KEY } from "../src/app/summerKey";
import { createCampaign, type Campaign } from "../src/sim/campaign";
import { CAMPAIGN_BOTS, playLifeWeek } from "../src/sim/campaignBots";
import { battleDue } from "../src/sim/life/loadout";
import { createSessionLog } from "../src/sim/sessionLog";
import { PLAY_TURN_LABEL } from "../src/ui/hud";
import { PARAMS } from "../src/sim/params";
import type { Coord } from "../src/sim/types";

/** The "pick a swarm" coach mark once the placement marks have said hello and explained a swarm. */
export const PICK_SWARM = COACH_COPY.pickSwarm("Click", {
  hello: false,
  explain: false,
});

/**
 * Collects every console error and uncaught exception on the page. Nothing is ignored on purpose:
 * a failed resource load (a missing asset or font) is a real failure of the shipped build too.
 * Returns a getter, so a test can read the list at the end.
 */
export function watchErrors(page: Page): () => string[] {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error")
      problems.push(`${m.text()} (${m.location().url})`);
  });
  page.on("pageerror", (e) => problems.push(e.message));
  return () => problems;
}

/** How many pixels differ between two same-size RGBA buffers by more than `tolerance` in any channel. */
export function changedPixels(
  a: Uint8Array,
  b: Uint8Array,
  tolerance = 8,
): number {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (
      Math.abs(a[i] - b[i]) > tolerance ||
      Math.abs(a[i + 1] - b[i + 1]) > tolerance ||
      Math.abs(a[i + 2] - b[i + 2]) > tolerance
    ) {
      n++;
    }
  }
  return n;
}

/** The fraction of pixels (0 to 1) with colour: channels differing by more than `tolerance`. */
export function colouredShare(rgba: Uint8Array, tolerance = 12): number {
  let n = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) > tolerance) n++;
  }
  return n / (rgba.length / 4);
}

/** What the screen behind its cards must show: measured 0.60 to 0.98 on every start URL. */
const MIN_BACKDROP_SHARE = 0.25;

/**
 * The screen is not monochrome (the UI rule). The cards are hidden first: their own buttons are
 * coloured, so a card over a black page would pass if they were counted. The title scene or the
 * board has to supply the colour.
 */
export async function expectColourfulBackdrop(page: Page): Promise<void> {
  const behind = await screenPixels(
    page,
    undefined,
    '[role="dialog"]{visibility:hidden}',
  );
  expect(
    colouredShare(behind),
    "the screen behind its cards is black, white and grey only",
  ).toBeGreaterThan(MIN_BACKDROP_SHARE);
}

/**
 * The page's (or one element's) pixels as RGBA, from a PNG screenshot. `style` is CSS applied for
 * the shot only, for example to hide the cards that sit over the board.
 */
export async function screenPixels(
  page: Page,
  locator?: Locator,
  style?: string,
): Promise<Uint8Array> {
  const png = await (locator ?? page).screenshot({ type: "png", style });
  return new Uint8Array(PNG.sync.read(png).data);
}

/**
 * How many pixels of the board the WebGL canvas paints: the board with the cards hidden, against
 * the same board with the canvas hidden too. A blank or missing canvas gives 0. (Counting colours
 * does not work: the page behind the canvas has gradients of its own.)
 */
export async function canvasPixels(page: Page): Promise<number> {
  const board = page.locator("#board");
  const hideCards = "#ui{visibility:hidden}";
  const withCanvas = await screenPixels(page, board, hideCards);
  const without = await screenPixels(
    page,
    board,
    `${hideCards} #scene{visibility:hidden}`,
  );
  return changedPixels(withCanvas, without);
}

/** The first button of the topmost visible dialog: a menu card's main choice, or a help card's Got it. */
export const mainButton = (page: Page): Locator =>
  page.locator('[role="dialog"]:visible').last().getByRole("button").first();

/**
 * Waits until the screen has stopped moving: its main control (the first button of the topmost
 * dialog) is visible and every finite CSS animation and transition has finished. Waiting on any
 * button could return before the card mounts and miss its entry animation. Sampling pixels before
 * this flakes.
 */
export async function expectSettled(page: Page): Promise<void> {
  // Two fights loading side by side with software WebGL can each pass the default 5 seconds.
  await expect(mainButton(page)).toBeVisible({ timeout: 20_000 });
  await page.evaluate(async () => {
    await Promise.all(
      document
        .getAnimations()
        // Skip loops, and scroll-driven animations (`zw-scroll-more`), which never finish.
        .filter(
          (a) =>
            a.timeline instanceof DocumentTimeline &&
            a.effect?.getTiming().iterations !== Infinity,
        )
        .map((a) => a.finished.catch(() => undefined)),
    );
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
}

/** A time slot on the week's calendar: day from 0, then 0 for daytime or 1 for evening. */
export const timeSlot = (page: Page, day: number, time: number): Locator =>
  page.locator(`[data-key="slot-${day}-${time}"]`);

/**
 * Arc 2 from its intro card: the first week's life screen, held for Continue and with the
 * game menu. The standalone `?mode=` screens have neither. The first-visit help card is open;
 * Escape closes it.
 */
export async function startSummer(page: Page): Promise<void> {
  await page.goto("./?arc=2");
  await expectSettled(page);
  await page.getByRole("button", { name: BEGIN_LABEL }).click();
  await expect(page.getByRole("button", { name: MENU_LABEL })).toBeVisible();
  await expectSettled(page);
}

/**
 * The title with `campaign` (one made with the xl variant) held as the browser's save, then
 * Continue. The caller waits for the screen it opens.
 */
export async function continueSummer(
  page: Page,
  campaign: Campaign,
): Promise<void> {
  const { seed, cycles } = campaign;
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as {
    version: string;
  };
  const save: SavedRun = {
    version,
    seed,
    arc: "summer",
    variant: "xl",
    difficulty: "standard",
    skirmishPick: "lung",
    weekView: null,
    elapsed: 0,
    campaign,
    log: createSessionLog(seed, cycles, 0, "standard"),
  };
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key!, text!),
    [SUMMER_KEY, JSON.stringify(save)],
  );
  await page.goto("./");
  await expectSettled(page);
  await page.getByRole("button", { name: CONTINUE_LABEL }).click();
}

/** A summer whose first week `bot` has just played, and which ends in `fight`. */
export function playedWeek({
  bot,
  fight,
}: {
  readonly bot: "home" | "risky";
  readonly fight: "skirmish" | "full";
}): Campaign {
  const start = createCampaign({
    seed: 1,
    residualKillChance: PARAMS.residualByVariant.xl,
  }).state;
  const played = playLifeWeek(
    start,
    CAMPAIGN_BOTS[bot]!(() => 0.5, start.life),
  );
  expect(battleDue(played.life).battleKind, "the week ends in").toBe(fight);
  return played;
}

/** Tabs to a button and presses Enter on it. */
export async function pressButton(page: Page, name: string) {
  const b = page.getByRole("button", { name });
  await expect(b).toBeVisible();
  for (let i = 0; i < 12; i++) {
    if (await b.evaluate((e) => e === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(b).toBeFocused();
  await page.keyboard.press("Enter");
}

/**
 * The button can be reached: it is inside the viewport, or its scrollable ancestor brings it in
 * and nothing covers it afterwards. A card whose button is off screen and cannot scroll fails.
 */
export async function expectPrimaryReachable(
  page: Page,
  button: Locator,
): Promise<void> {
  await expect(button).toBeVisible();
  const view = page.viewportSize();
  if (!view) throw new Error("expectPrimaryReachable needs a viewport");
  const inside = async () => {
    const box = await button.boundingBox();
    return (
      box !== null &&
      box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= view.width &&
      box.y + box.height <= view.height
    );
  };
  if (!(await inside())) {
    const scrolls = await button.evaluate((el) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const overflow = getComputedStyle(p).overflowY;
        if (
          (overflow === "auto" || overflow === "scroll") &&
          p.scrollHeight > p.clientHeight
        ) {
          return true;
        }
      }
      return false;
    });
    expect(scrolls, "the button is off screen and nothing scrolls").toBe(true);
    await button.scrollIntoViewIfNeeded();
    expect(
      await inside(),
      "the button is still off screen after scrolling",
    ).toBe(true);
  }
  const covered = await button.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(
      r.left + r.width / 2,
      r.top + r.height / 2,
    );
    return !(hit && (hit === el || el.contains(hit)));
  });
  expect(covered, "something covers the button").toBe(false);
}

/** One start URL for the tour. `board`: the screen draws the board, so check its canvas too. */
export interface StartUrl {
  readonly name: string;
  readonly url: string;
  readonly board: boolean;
}

export const START_URLS: readonly StartUrl[] = [
  { name: "title", url: "./", board: false },
  { name: "arc picker", url: "./?variant=xl", board: false },
  { name: "arc 1 intro", url: "./?arc=1", board: false },
  { name: "arc 2 intro", url: "./?arc=2", board: false },
  { name: "life screen", url: "./?mode=life", board: true },
  { name: "battle screen", url: "./?mode=battle", board: true },
  { name: "skin screen", url: "./?mode=skin", board: true },
];

/** Grid step, in CSS pixels, when sweeping the canvas for tiles. */
const STEP = 6;

/**
 * Where to tap for each tile the canvas shows. The page sweeps a pointer over the canvas and reads
 * the debug readout ("hover x,y"; the `?mode=battle` start is a debug start) after each move.
 * Points under another element are skipped, as a real tap there never reaches the canvas. Each
 * tile's point is the hit nearest the middle of its hits, so a tap lands well inside it.
 */
export async function tilePoints(page: Page): Promise<Map<string, Coord>> {
  const hits = await tileHits(page);
  const points = new Map<string, Coord>();
  for (const [tile, list] of Object.entries(hits)) {
    const mx = list.reduce((a, p) => a + p.x, 0) / list.length;
    const my = list.reduce((a, p) => a + p.y, 0) / list.length;
    const best = list.reduce((a, p) =>
      Math.hypot(p.x - mx, p.y - my) < Math.hypot(a.x - mx, a.y - my) ? p : a,
    );
    points.set(tile, best);
  }
  return points;
}

/** Puts the swarms on the first free vessels, then presses Place to start the fight. */
export async function placeSwarmsAndStart(page: Page): Promise<void> {
  const place = page.getByRole("button", { name: PLACE_LABEL });
  await expect(place).toBeVisible();
  // Until the board draws its first frame (seconds, with software WebGL) the sweep finds one tile
  // at most, in the wrong place.
  let points = new Map<string, Coord>();
  await expect(async () => {
    points = await tilePoints(page);
    expect(points.size, "the sweep finds the tiles").toBeGreaterThan(40);
  }).toPass();
  for (const v of PARAMS.battle.full.vessels ?? []) {
    if (await place.isEnabled()) break;
    const p = points.get(`${v.x},${v.y}`);
    if (p) await page.mouse.click(p.x, p.y);
  }
  await place.click();
}

/** No part of `a` lies over `b`; both are on screen. `what` names the pair in a failure. */
export async function expectApart(
  a: Locator,
  b: Locator,
  what: string,
): Promise<void> {
  const p = await a.boundingBox();
  const q = await b.boundingBox();
  if (!p || !q) throw new Error(`not on screen: ${what}`);
  const apart =
    p.x + p.width <= q.x ||
    q.x + q.width <= p.x ||
    p.y + p.height <= q.y ||
    q.y + q.height <= p.y;
  expect(apart, `${what}: they overlap`).toBe(true);
}

/**
 * Places the swarms, then plays every turn with no orders until the ending card opens. `eachTurn`
 * runs before each turn is played.
 */
export async function playOut(
  page: Page,
  eachTurn?: () => Promise<void>,
): Promise<void> {
  await placeSwarmsAndStart(page);
  const card = page.getByRole("dialog");
  const play = page.getByRole("button", { name: PLAY_TURN_LABEL });
  for (let i = 0; i < 20; i++) {
    await expect(card.or(play).first()).toBeVisible();
    if (await card.isVisible()) return;
    await eachTurn?.();
    await play.click();
  }
  await expect(card).toBeVisible();
}

/** Every sweep point that lands on a tile, by tile ("x,y"). See tilePoints. */
export async function tileHits(page: Page): Promise<Record<string, Coord[]>> {
  return page.evaluate((step) => {
    const canvas = document.querySelector<HTMLCanvasElement>("#scene");
    const readout = document.querySelector(".zw-hud-readout");
    if (!canvas || !readout) throw new Error("no canvas or readout");
    const r = canvas.getBoundingClientRect();
    const out: Record<string, { x: number; y: number }[]> = {};
    for (let y = r.top + step / 2; y < r.bottom; y += step) {
      for (let x = r.left + step / 2; x < r.right; x += step) {
        if (document.elementFromPoint(x, y) !== canvas) continue;
        canvas.dispatchEvent(
          new PointerEvent("pointermove", { clientX: x, clientY: y }),
        );
        const tile = /hover (\d+,\d+)/.exec(readout.textContent ?? "");
        if (tile) (out[tile[1]] ??= []).push({ x, y });
      }
    }
    return out;
  }, STEP);
}
