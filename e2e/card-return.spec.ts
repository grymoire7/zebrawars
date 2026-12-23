import { expect, test, type Locator, type Page } from "@playwright/test";
import { BEGIN_LABEL } from "../src/app/arcs";
import { MENU_LABEL } from "../src/app/gameMenuModel";
import { PLACE_LABEL } from "../src/app/placementModel";
import { STORY_SHOW } from "../src/app/tutorialModel";
import { PARAMS } from "../src/sim/params";
import type { Coord } from "../src/sim/types";
import { PLAY_TURN_LABEL } from "../src/ui/hud";
import { OUTCOME_BUTTONS } from "../src/ui/outcome";
import { tilePoints, watchErrors } from "./support";

// "Look at the board" hides a finished fight's card and leaves a button that brings it back (#114).

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

// Arc 1 has the Menu button; the seed makes it a debug start, whose readout tilePoints needs.
const FIGHTS = [
  { show: STORY_SHOW, url: "./?arc=1&seed=1", intro: true },
  {
    show: OUTCOME_BUTTONS.showResults,
    url: "./?arc=1&part=b&seed=1",
    intro: false,
  },
] as const;

/** Places the swarms, then plays every turn with no orders until the ending card opens. */
async function playOut(page: Page): Promise<void> {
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
  const card = page.getByRole("dialog");
  const play = page.getByRole("button", { name: PLAY_TURN_LABEL });
  for (let i = 0; i < 20; i++) {
    await expect(card.or(play).first()).toBeVisible();
    if (await card.isVisible()) return;
    await play.click();
  }
  await expect(card).toBeVisible();
}

/** No part of `a` lies over `b`. */
async function expectApart(a: Locator, b: Locator, what: string) {
  const p = (await a.boundingBox())!;
  const q = (await b.boundingBox())!;
  const apart =
    p.x + p.width <= q.x ||
    q.x + q.width <= p.x ||
    p.y + p.height <= q.y ||
    q.y + q.height <= p.y;
  expect(apart, `the button is clear of ${what}`).toBe(true);
}

test.use({ reducedMotion: "reduce" });

for (const vp of VIEWPORTS) {
  test.describe(vp.label, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const fight of FIGHTS) {
      test(`"${fight.show}" is clear of Menu and brings the card back at ${vp.label}`, async ({
        page,
      }) => {
        const problems = watchErrors(page);
        await page.goto(fight.url);
        if (fight.intro)
          await page.getByRole("button", { name: BEGIN_LABEL }).click();
        await playOut(page);

        const card = page.getByRole("dialog");
        await card.getByRole("button", { name: OUTCOME_BUTTONS.peek }).click();
        await expect(card).toBeHidden();
        const show = page.getByRole("button", { name: fight.show });
        await expect(show).toBeFocused();
        await expect(show).toBeInViewport({ ratio: 1 });

        await expectApart(
          show,
          page.getByRole("button", { name: MENU_LABEL }),
          "Menu",
        );
        await expectApart(show, page.locator("#zoreo-corner"), "Zoreo");
        await expectApart(show, page.locator("#dock"), "the battle bar");

        await show.click();
        await expect(card).toBeVisible();
        await expect(card).toBeFocused();
        await expect(show).toBeHidden();
        expect(problems()).toEqual([]);
      });
    }
  });
}
