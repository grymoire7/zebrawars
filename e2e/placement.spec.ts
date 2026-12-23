import { expect, test } from "@playwright/test";
import { COACH_COPY, COACH_CLOSE_LABEL } from "../src/app/coachModel";
import { PLACE_LABEL } from "../src/app/placementModel";
import { PLAY_TURN_LABEL } from "../src/ui/hud";
import { PARAMS } from "../src/sim/params";
import { HELP_CLOSE_LABEL } from "../src/ui/help";
import { plainText } from "../src/ui/italics";
import { PICK_SWARM, tilePoints, watchErrors } from "./support";

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

for (const vp of VIEWPORTS) {
  test.describe(vp.label, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`places the swarms on vessels, then plays turn 1 at ${vp.label}`, async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await page.goto("./?mode=battle");
      // The first-visit help card opens over the board.
      // Zoreo's bubble shows beside it, so look inside the card.
      await page
        .getByRole("dialog")
        .getByRole("button", { name: HELP_CLOSE_LABEL })
        .click();
      await expect(page.getByRole("dialog")).toHaveCount(0);

      const place = page.getByRole("button", { name: PLACE_LABEL });
      await expect(place).toBeVisible();
      await expect(place).toBeDisabled();
      // The coach opens on the vessels while the swarms are placed.
      const coach = page.locator("#coach");
      await expect(coach).toContainText(plainText(COACH_COPY.vessels("Click")));

      // first-board's germs leave these three vessels free.
      const vessels = PARAMS.battle.full.vessels;
      const wanted = [vessels[2], vessels[3], vessels[4]];
      const points = await tilePoints(page);
      for (const v of wanted) {
        const p = points.get(`${v.x},${v.y}`);
        expect(p, `vessel ${v.x},${v.y} is on screen`).toBeDefined();
        await page.mouse.click(p!.x, p!.y);
      }

      await expect(place).toBeEnabled();
      // Every swarm is placed: the coach points at Place.
      await expect(coach).toContainText(COACH_COPY.placeButton("Click"));
      await expect(place).toHaveClass(/zw-coach-pulse/);
      await place.click();
      await expect(
        page.getByRole("button", { name: PLAY_TURN_LABEL }),
      ).toBeVisible();
      // A first fight outside Arc 1 still gets the basics, and closing the mark puts it away.
      await expect(coach).toContainText(PICK_SWARM);
      await coach.getByRole("button", { name: COACH_CLOSE_LABEL }).click();
      await expect(coach).not.toContainText(PICK_SWARM);
      expect(problems()).toEqual([]);
    });
  });
}
