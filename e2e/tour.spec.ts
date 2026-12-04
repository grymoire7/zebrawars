import { expect, test } from "@playwright/test";
import { NO_WEBGL } from "../src/app/webglModel";
import {
  START_URLS,
  expectPrimaryReachable,
  expectSettled,
  isMonochrome,
  canvasPixels,
  mainButton,
  screenPixels,
  watchErrors,
} from "./support";

/** The canvas paints the board's scene: 38,000 to 340,000 pixels measured; a blank one paints none. */
const MIN_CANVAS_PIXELS = 5_000;

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

for (const vp of VIEWPORTS) {
  test.describe(vp.label, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const entry of START_URLS) {
      test(`${entry.name} at ${vp.label}`, async ({ page }) => {
        const problems = watchErrors(page);
        await page.goto(entry.url);
        await expectSettled(page);

        await expect(page.getByText(NO_WEBGL.title)).toHaveCount(0);
        expect(isMonochrome(await screenPixels(page))).toBe(false);
        if (entry.board) {
          expect(await canvasPixels(page)).toBeGreaterThan(MIN_CANVAS_PIXELS);
        }
        await expectPrimaryReachable(page, mainButton(page));
        expect(problems()).toEqual([]);
      });
    }
  });
}
