import { expect, test, type Page } from "@playwright/test";
import { COACH_COPY, COACH_GOT_IT } from "../src/app/coachModel";
import { PLACE_LABEL } from "../src/app/placementModel";
import { PLAY_TURN_LABEL } from "../src/ui/hud";
import { PARAMS } from "../src/sim/params";
import type { Coord } from "../src/sim/types";
import { HELP_CLOSE_LABEL } from "../src/ui/help";
import { watchErrors } from "./support";

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

/** Grid step, in CSS pixels, when sweeping the canvas for tiles. */
const STEP = 6;

/**
 * Where to tap for each tile the canvas shows. The page sweeps a pointer over the canvas and reads
 * the debug readout ("hover x,y"; the `?mode=battle` start is a debug start) after each move.
 * Points under another element are skipped, as a real tap there never reaches the canvas. Each
 * tile's point is the hit nearest the middle of its hits, so a tap lands well inside it.
 */
async function tilePoints(page: Page): Promise<Map<string, Coord>> {
  const hits = await page.evaluate((step) => {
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

for (const vp of VIEWPORTS) {
  test.describe(vp.label, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`places the swarms on vessels, then plays turn 1 at ${vp.label}`, async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await page.goto("./?mode=battle");
      // The first-visit help card opens over the board.
      await page.getByRole("button", { name: HELP_CLOSE_LABEL }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);

      const place = page.getByRole("button", { name: PLACE_LABEL });
      await expect(place).toBeVisible();
      await expect(place).toBeDisabled();
      // The coach waits for turn 1: no coach mark while the swarms are placed.
      const coach = page.locator("#coach");
      await expect(coach).toBeEmpty();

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
      await place.click();
      await expect(
        page.getByRole("button", { name: PLAY_TURN_LABEL }),
      ).toBeVisible();
      // A first fight outside Arc 1 still gets the basics, and "Got it" puts the mark away.
      await expect(coach).toContainText(COACH_COPY.pickSwarm("Click"));
      await coach.getByRole("button", { name: COACH_GOT_IT }).click();
      await expect(coach).not.toContainText(COACH_COPY.pickSwarm("Click"));
      expect(problems()).toEqual([]);
    });
  });
}
