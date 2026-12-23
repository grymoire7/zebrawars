import { expect, test, type Page } from "@playwright/test";
import { ARC_1_INTRO, arcById, BEGIN_LABEL } from "../src/app/arcs";
import { MENU_LABEL } from "../src/app/gameMenuModel";
import { PLACE_LABEL } from "../src/app/placementModel";
import {
  FIGHT_LABEL,
  STORY_BUTTON,
  type TutorialPart,
} from "../src/app/tutorialModel";
import { PLAY_TURN_LABEL } from "../src/ui/hud";
import {
  expectApart,
  expectSettled,
  playOut,
  tileHits,
  watchErrors,
} from "./support";

// Arc 1's fights say which side of the diagnosis they are on (#117), over the board, from the
// placement to the ending card.

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

const labelOf = (page: Page) => page.locator("#fightLabel");

const bubbleOf = (page: Page) => page.locator("#coach .zw-coach-bubble");

/** The label says its part, in view, and is clear of Zoreo's bubble when he has something to say. */
async function expectLabel(page: Page, part: TutorialPart) {
  const label = labelOf(page);
  await expect(label).toHaveText(FIGHT_LABEL[part]);
  await expect(label).toBeInViewport({ ratio: 1 });
  if (await bubbleOf(page).isVisible())
    await expectApart(label, bubbleOf(page), "the label and Zoreo's bubble");
}

/** During placement: the label also lies over no tile, nor Menu, nor Zoreo. */
async function expectLabelClear(page: Page, part: TutorialPart) {
  const label = labelOf(page);
  await expectLabel(page, part);
  await expectApart(
    label,
    page.getByRole("button", { name: MENU_LABEL }),
    "the label and Menu",
  );
  await expectApart(
    label,
    page.locator("#zoreo-corner"),
    "the label and Zoreo",
  );

  // The label lets the pointer through, so the sweep also finds any tile under it.
  let hits: Awaited<ReturnType<typeof tileHits>> = {};
  await expect(async () => {
    hits = await tileHits(page);
    expect(Object.keys(hits).length).toBeGreaterThan(40);
  }).toPass();
  const box = (await label.boundingBox())!;
  for (const [tile, points] of Object.entries(hits))
    for (const p of points)
      expect(
        p.x >= box.x &&
          p.x <= box.x + box.width &&
          p.y >= box.y &&
          p.y <= box.y + box.height,
        `the label covers tile ${tile}`,
      ).toBe(false);
}

test.use({ reducedMotion: "reduce" });

for (const vp of VIEWPORTS) {
  test.describe(vp.label, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`the intro says what Arc 1 is, with its buttons in view, at ${vp.label}`, async ({
      page,
    }) => {
      await page.goto("./?arc=1");
      await expectSettled(page);
      const card = page.getByRole("dialog");
      await expect(card).toContainText(ARC_1_INTRO.shape);
      const buttons = await card.getByRole("button").all();
      expect(buttons.length).toBeGreaterThanOrEqual(2);
      for (const b of buttons) await expect(b).toBeInViewport({ ratio: 1 });
    });

    test(`both fights keep their label from placement to the end at ${vp.label}`, async ({
      page,
    }) => {
      // Two whole fights.
      test.slow();
      const problems = watchErrors(page);
      // The seed makes it a debug start, whose readout the tile sweep needs.
      await page.goto("./?arc=1&seed=1");
      await page.getByRole("button", { name: BEGIN_LABEL }).click();

      for (const part of ["a", "b"] as const) {
        await expect(
          page.getByRole("button", { name: PLACE_LABEL }),
        ).toBeVisible();
        if (part === "a") await expect(bubbleOf(page)).toBeVisible();
        await expectLabelClear(page, part);
        await playOut(page, async () => {
          await expect(
            page.getByRole("button", { name: PLAY_TURN_LABEL }),
          ).toBeVisible();
          await expectLabel(page, part);
        });
        // The ending card is open over the board.
        await expectLabel(page, part);
        if (part === "a")
          await page.getByRole("button", { name: STORY_BUTTON }).click();
      }
      expect(problems()).toEqual([]);
    });
  });
}

test("skipping the first fight opens the second with its label, clear of his first tip", async ({
  page,
}) => {
  await page.goto("./?arc=1&seed=1");
  const { play } = arcById("tutorial");
  if (play.kind !== "tutorial") throw new Error("arc 1 is a tutorial");
  await page.getByRole("button", { name: play.skip }).click();
  await expect(bubbleOf(page)).toBeVisible();
  await expectLabelClear(page, "b");
});

for (const mode of ["battle", "skin"])
  test(`a ${mode} outside Arc 1 has no label`, async ({ page }) => {
    await page.goto(`./?mode=${mode}`);
    await expectSettled(page);
    await expect(labelOf(page)).toBeHidden();
    await expect(labelOf(page)).toHaveText("");
  });
