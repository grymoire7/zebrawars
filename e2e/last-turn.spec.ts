import { expect, test } from "@playwright/test";
import { HELP_CLOSE_LABEL } from "../src/ui/help";
import { PLAY_TURN_LABEL, SHOW_LAST_TURN_LABEL } from "../src/ui/hud";
import { TURN_COPY } from "../src/app/turnAnnouncement";
import { placeSwarmsAndStart, watchErrors } from "./support";

// The battle bar's buttons fit once a turn has been played, "Show last turn" among them (#115).

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

test.use({ reducedMotion: "reduce" });

for (const vp of VIEWPORTS) {
  test.describe(vp.label, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`the battle bar fits with "${SHOW_LAST_TURN_LABEL}" at ${vp.label}`, async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await page.goto("./?mode=battle&seed=1");
      // The first-visit help card opens over the board.
      await page
        .getByRole("dialog")
        .getByRole("button", { name: HELP_CLOSE_LABEL })
        .click();
      await placeSwarmsAndStart(page);

      const show = page.getByRole("button", { name: SHOW_LAST_TURN_LABEL });
      await expect(show).toBeDisabled();
      await page.getByRole("button", { name: PLAY_TURN_LABEL }).click();
      await expect(show).toBeEnabled();
      const buttons = page.locator("#dock button:visible");
      for (const b of await buttons.all()) {
        await expect(b).toBeInViewport({ ratio: 1 });
        const over = await b.evaluate((e) => ({
          x: e.scrollWidth - e.clientWidth,
          y: e.scrollHeight - e.clientHeight,
        }));
        const name = await b.textContent();
        expect(over.x, `${name} fits its width`).toBeLessThanOrEqual(0);
        expect(over.y, `${name} fits its height`).toBeLessThanOrEqual(0);
      }
      expect(problems()).toEqual([]);
    });

    test(`a turn is announced to screen readers only, at ${vp.label} (#116)`, async ({
      page,
    }) => {
      await page.goto("./?mode=battle&seed=1");
      await page
        .getByRole("dialog")
        .getByRole("button", { name: HELP_CLOSE_LABEL })
        .click();
      await placeSwarmsAndStart(page);
      await page.getByRole("button", { name: PLAY_TURN_LABEL }).click();

      const region = page
        .getByRole("status")
        .filter({ hasText: TURN_COPY.turn(1) });
      await expect(region).toHaveCount(1);
      await expect(region).toHaveAttribute("aria-live", "polite");
      const box = await region.boundingBox();
      expect(box?.width).toBeLessThanOrEqual(1);
      expect(box?.height).toBeLessThanOrEqual(1);
      await expect(page.getByText("What happened")).toHaveCount(0);

      // With a swarm picked, the bar and the side panel call it "Swarm 1", never by its id.
      await page.keyboard.press("1");
      const text = await page.locator("body").innerText();
      const all = await page.locator("body").evaluate((e) => {
        const copy = e.cloneNode(true) as HTMLElement;
        for (const s of copy.querySelectorAll("script, style")) s.remove();
        return copy.textContent ?? "";
      });
      expect(all).toContain("Swarm 1");
      expect(`${text} ${all}`).not.toMatch(/(?<![a-z])[sp][1-9]\b/);
    });
  });
}
