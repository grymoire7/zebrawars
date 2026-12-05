import { expect, test, type Page } from "@playwright/test";
import { EVENT_IDS, eventDef } from "../src/sim/life/events";
import { watchErrors } from "./support";

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

/** The life screen with the given event (or none), past its help card. */
async function startLife(page: Page, event: string): Promise<void> {
  await page.goto(`./?mode=life&event=${event}`);
  await page.getByRole("button", { name: "Got it" }).click();
  await expect(page.locator('[data-key="slot-0-0"]')).toBeVisible();
}

const slot = (page: Page, day: number, slotIndex: number) =>
  page.locator(`[data-key="slot-${day}-${slotIndex}"]`);

for (const vp of VIEWPORTS) {
  test.describe(`life events at ${vp.label}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const id of EVENT_IDS) {
      const def = eventDef(id);

      test(`${id}: the banner shows its title and text`, async ({ page }) => {
        const problems = watchErrors(page);
        await startLife(page, id);
        // The title also fills the blocked calendar cell, so find the banner by its text.
        const banner = page.getByText(def.text, { exact: true }).locator("..");
        await expect(banner).toBeVisible();
        await expect(banner).toContainText(def.title);

        expect(problems()).toEqual([]);
      });
    }

    test("?event=none shows no banner", async ({ page }) => {
      const problems = watchErrors(page);
      await startLife(page, "none");
      for (const id of EVENT_IDS) {
        await expect(
          page.getByText(eventDef(id).title, { exact: true }),
        ).toBeHidden();
        await expect(
          page.getByText(eventDef(id).text, { exact: true }),
        ).toBeHidden();
      }
      expect(problems()).toEqual([]);
    });

    test("the calendar and the banner fit the screen's width", async ({
      page,
    }) => {
      // The longest banner text is the stomach bug's.
      await startLife(page, "stomachBug");
      const banner = page
        .getByText(eventDef("stomachBug").text, { exact: true })
        .locator("..");
      for (const box of [banner, page.locator("table").first()]) {
        const b = await box.boundingBox();
        expect(b, "element has a box").not.toBeNull();
        expect(b!.x).toBeGreaterThanOrEqual(0);
        expect(b!.x + b!.width).toBeLessThanOrEqual(vp.width);
      }
      // No cell spills out of the calendar, and the page does not scroll sideways.
      const table = await page.locator("table").first().boundingBox();
      for (const day of [0, 1, 2]) {
        for (const s of [0, 1]) {
          const c = await slot(page, day, s).boundingBox();
          expect(c!.x).toBeGreaterThanOrEqual(table!.x - 1);
          expect(c!.x + c!.width).toBeLessThanOrEqual(
            table!.x + table!.width + 1,
          );
        }
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });

    test("the family dinner cell reads 'taken by' and a click does nothing", async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await startLife(page, "familyDinner");
      const dinner = slot(page, 0, 1);
      await expect(dinner).toHaveAccessibleName(
        `Day 1 evening: taken by ${eventDef("familyDinner").title}`,
      );
      await expect(dinner).toBeDisabled();
      // An open cell for contrast: it is a button the player can use.
      await expect(slot(page, 0, 0)).toBeEnabled();

      // Pick an activity, then try the blocked cell. Nothing is placed.
      await page.locator('[data-key="activity-band"]').click();
      await dinner.click({ force: true });
      await expect(dinner).toHaveAccessibleName(
        /^Day 1 evening: taken by Family dinner/,
      );
      await expect(dinner).not.toContainText("Band practice");
      await expect(dinner).toBeDisabled();
      expect(problems()).toEqual([]);
    });

    test("the stomach bug's day 2 starts with less energy: the readout and the day line", async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await startLife(page, "stomachBug");
      const energy = page.getByText("Energy", { exact: true }).locator("..");
      await expect(energy).toContainText("5/6");
      await expect(page.getByText("starts with 1 less energy")).toHaveCount(0);

      await page.locator('[data-key="play-day"]').click();
      await expect(
        page.getByText("Stomach bug: day 2 starts with 1 less energy."),
      ).toBeVisible();
      // Day 1 rests give energy back, then the bug takes 1 off day 2's start.
      await expect(energy).toContainText("/6");
      expect(problems()).toEqual([]);
    });
  });
}
