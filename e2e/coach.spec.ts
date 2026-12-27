import { expect, test, type Locator, type Page } from "@playwright/test";
import { BEGIN_LABEL } from "../src/app/arcs";
import {
  COACH_CLOSE_LABEL,
  COACH_COPY,
  COACH_REPEAT_LABEL,
} from "../src/app/coachModel";
import { MENU_LABEL, MENU_LABELS } from "../src/app/gameMenuModel";
import { PLACE_LABEL } from "../src/app/placementModel";
import { PARAMS } from "../src/sim/params";
import { HELP_CLOSE_LABEL } from "../src/ui/help";
import { PLAY_TURN_LABEL } from "../src/ui/hud";
import { plainText } from "../src/ui/italics";
import { PICK_SWARM, tileHits, tilePoints, watchErrors } from "./support";

// The coach bubble (#107): Zoreo's coach marks at the top of the board, clear of the tiles and the
// battle bar, without moving the board, read politely and never taking focus.

const VIEWPORTS = [
  { label: "1280x800", width: 1280, height: 800 },
  { label: "360x740", width: 360, height: 740 },
] as const;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

/**
 * `?mode=battle` (with a named scenario, or the default one), past the help card and the placement,
 * on turn 1 with the first mark showing. Each swarm goes on a vessel, given by its place in the list.
 */
async function toFirstMark(
  page: Page,
  scenario?: string,
  onVessels: readonly number[] = [2, 3, 4],
): Promise<Locator> {
  await page.goto(`./?mode=battle${scenario ? `&scenario=${scenario}` : ""}`);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: HELP_CLOSE_LABEL })
    .click();
  const points = await tilePoints(page);
  const vessels = PARAMS.battle.full.vessels;
  for (const v of onVessels.map((i) => vessels[i])) {
    const p = points.get(`${v.x},${v.y}`);
    expect(p, `vessel ${v.x},${v.y} is on screen`).toBeDefined();
    await page.mouse.click(p!.x, p!.y);
  }
  await page.getByRole("button", { name: PLACE_LABEL }).click();
  await expect(
    page.getByRole("button", { name: PLAY_TURN_LABEL }),
  ).toBeVisible();
  const bubble = page.locator("#coach .zw-coach-bubble");
  await expect(bubble).toBeVisible();
  // Its entrance pops it out of his mouth; measure it once it has landed.
  await bubble.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  return bubble;
}

/** Each tile's box (from the sweep's hits), with the bubble out of the way of the sweep. */
async function tileBoxes(page: Page): Promise<Map<string, Box>> {
  const hide = await page.addStyleTag({
    content: ".zw-coach-bubble{visibility:hidden}",
  });
  const hits = await tileHits(page);
  await hide.evaluate((el) => (el as HTMLElement).remove());
  const boxes = new Map<string, Box>();
  for (const [tile, list] of Object.entries(hits)) {
    const xs = list.map((p) => p.x);
    const ys = list.map((p) => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    boxes.set(tile, {
      x,
      y,
      width: Math.max(...xs) - x,
      height: Math.max(...ys) - y,
    });
  }
  return boxes;
}

/** The bubble's box covers no tile and no control in the battle bar. */
async function expectClearOf(page: Page, box: Box, tiles: Map<string, Box>) {
  for (const [tile, t] of tiles)
    expect(overlaps(box, t), `the bubble covers tile ${tile}`).toBe(false);
  for (const control of await page.locator("#dock button").all()) {
    const c = await control.boundingBox();
    if (c) expect(overlaps(box, c), "the bubble covers a control").toBe(false);
  }
}

for (const vp of VIEWPORTS) {
  test.describe(vp.label, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`the bubble stays clear of the tiles and the battle bar, and never moves the board, at ${vp.label}`, async ({
      page,
    }) => {
      const problems = watchErrors(page);
      const bubble = await toFirstMark(page);
      const box = (await bubble.boundingBox())!;

      const tiles = await tileBoxes(page);
      expect(tiles.size, "the sweep finds the tiles").toBeGreaterThan(40);
      await expectClearOf(page, box, tiles);

      // Zoreo looks at the board, which faces him toward the bubble on his left; the tail reaches
      // his mouth.
      const corner = page.locator("#zoreo-corner");
      await expect(corner).toHaveAttribute("data-gaze", "board");
      const head = (await corner.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(head.x);
      const tip = await page.evaluate(() => {
        const svg = document.querySelector(".zw-coach-tail")!;
        const pts = svg
          .querySelector("polygon")!
          .getAttribute("points")!
          .split(" ")
          .map((p) => p.split(",").map(Number));
        const r = svg.getBoundingClientRect();
        const smile = document
          .querySelector('#zoreo-corner [id$="-smile"]')!
          .getBoundingClientRect();
        return {
          x: r.left + pts[1][0],
          y: r.top + pts[1][1],
          mouthX: smile.left + smile.width / 2,
          mouthY: smile.top + smile.height / 2,
        };
      });
      expect(Math.abs(tip.x - tip.mouthX)).toBeLessThan(2);
      expect(Math.abs(tip.y - tip.mouthY)).toBeLessThan(2);

      // Put every mark away: the bubble goes, and the board stays where it was.
      const close = page.getByRole("button", { name: COACH_CLOSE_LABEL });
      for (let i = 0; i < 12 && (await close.isVisible()); i++)
        await close.click();
      await expect(bubble).toHaveCount(0);
      expect(await tileBoxes(page)).toEqual(tiles);
      expect(problems()).toEqual([]);
    });
  });
}

for (const vp of VIEWPORTS) {
  test.describe(`the placement marks at ${vp.label}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`explain a vessel, then a swarm, each with its picture, clear of the tiles and the battle bar, at ${vp.label}`, async ({
      page,
    }) => {
      const problems = watchErrors(page);
      await page.goto("./?mode=battle");
      await page
        .getByRole("dialog")
        .getByRole("button", { name: HELP_CLOSE_LABEL })
        .click();
      const bubble = page.locator("#coach .zw-coach-bubble");
      const text = bubble.locator(".zw-coach-text");
      const tiles = await tileBoxes(page);
      expect(tiles.size, "the sweep finds the tiles").toBeGreaterThan(40);

      const expectClear = async (line: string, picture: string) => {
        await expect(text).toHaveText(plainText(line));
        const icons = text.locator(".zw-icon");
        await expect(icons).toHaveCount(1);
        await expect(icons).toBeVisible();
        await expect(icons).toHaveAttribute("data-icon", picture);
        await expect(icons).toHaveAttribute("aria-hidden", "true");
        await bubble.evaluate((el) =>
          Promise.all(el.getAnimations().map((a) => a.finished)),
        );
        const box = (await bubble.boundingBox())!;
        // The bubble's height is capped, so a line that is too long would spill out of it.
        const words = (await text.boundingBox())!;
        expect(words.y, "the words start inside").toBeGreaterThanOrEqual(box.y);
        expect(words.y + words.height, "the words fit").toBeLessThanOrEqual(
          box.y + box.height,
        );
        await expectClearOf(page, box, tiles);
      };

      await expectClear(COACH_COPY.vessels("Click"), "vessel");
      const v = PARAMS.battle.full.vessels[2];
      const at = (await tilePoints(page)).get(`${v.x},${v.y}`)!;
      await page.mouse.click(at.x, at.y);
      await expectClear(COACH_COPY.placeSwarm, "swarm");
      // The swarm is a picture of the board's own cells, not the stand-in drawing: it has pale
      // pixels, and clear ones around them.
      const alphas = await text.locator("img.zw-icon").evaluate((el) => {
        const img = el as HTMLImageElement;
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext("2d")!;
        g.drawImage(img, 0, 0);
        const { data } = g.getImageData(0, 0, c.width, c.height);
        const all = Array.from({ length: data.length / 4 }, (_, i) =>
          data.slice(i * 4, i * 4 + 4),
        );
        return {
          pale: all.filter((p) => p[3] > 200 && p[2] > 150).length / all.length,
          clear: all.filter((p) => p[3] === 0).length / all.length,
        };
      });
      expect(alphas.pale).toBeGreaterThan(0.3);
      expect(alphas.clear).toBeGreaterThan(0.1);
      expect(problems()).toEqual([]);
    });
  });
}

// Also either side of the width where the bubble's text gets bigger (1180px, styles.css), and
// 1280x800 at 200% browser zoom (#127).
const GERM_MARK_VIEWPORTS = [
  ...VIEWPORTS,
  { label: "640x400", width: 640, height: 400 },
  { label: "900x600", width: 900, height: 600 },
  { label: "1180x820", width: 1180, height: 820 },
];

for (const vp of GERM_MARK_VIEWPORTS) {
  test.describe(`the germ mark at ${vp.label}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`says what the germ is, with the Key's picture of it, clear of the tiles and the battle bar, at ${vp.label}`, async ({
      page,
    }) => {
      const problems = watchErrors(page);
      // Swarm 1 starts beside a Burkholderia, the germ with the longest description.
      const bubble = await toFirstMark(page, "trip-week", [0, 1, 2]);
      const tiles = await tileBoxes(page);
      expect(tiles.size, "the sweep finds the tiles").toBeGreaterThan(40);
      await page.keyboard.press("1");
      const text = bubble.locator(".zw-coach-text");
      await expect(text).toHaveText(
        plainText(COACH_COPY.swallow("Choose", "burkholderia")),
      );
      await bubble.evaluate((el) =>
        Promise.all(el.getAnimations().map((a) => a.finished)),
      );
      const picture = text.locator("img.zw-icon");
      await expect(picture).toHaveAttribute("data-icon", "burkholderia");
      await expect(picture).toHaveAttribute("aria-hidden", "true");
      const inKey = page.locator('.zw-key-row > img[data-icon="burkholderia"]');
      expect(await picture.getAttribute("src")).toBe(
        await inKey.getAttribute("src"),
      );
      const box = (await bubble.boundingBox())!;
      const words = (await text.boundingBox())!;
      expect(words.y, "the words start inside").toBeGreaterThanOrEqual(box.y);
      expect(words.y + words.height, "the words fit").toBeLessThanOrEqual(
        box.y + box.height,
      );
      await expectClearOf(page, box, tiles);
      expect(problems()).toEqual([]);
    });
  });
}

test("the Key pictures each germ on the board with its own piece", async ({
  page,
}) => {
  await toFirstMark(page, "lake-week", [0, 1, 2]);
  const pictures = page.locator(".zw-key-row > img.zw-icon");
  const seen = await pictures.evaluateAll((els) =>
    els.map((el) => [
      (el as HTMLElement).dataset.icon,
      (el as HTMLImageElement).src,
    ]),
  );
  expect(seen.map(([name]) => name)).toEqual(
    expect.arrayContaining(["strep", "staph", "aspergillus", "swarm"]),
  );
  expect(new Set(seen.map(([, src]) => src)).size).toBe(seen.length);
});

for (const vp of GERM_MARK_VIEWPORTS) {
  test.describe(`repeating a mark at ${vp.label}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test(`tapping the bubble closes it, and tapping Zoreo brings it back, at ${vp.label}`, async ({
      page,
    }) => {
      const problems = watchErrors(page);
      const bubble = await toFirstMark(page);
      const zoreo = page.getByRole("button", { name: COACH_REPEAT_LABEL });
      const text = bubble.locator(".zw-coach-text");
      const stored = () =>
        page.evaluate(() => localStorage.getItem("zebrawars.coach"));
      await expect(zoreo, "a mark is already showing").toHaveCount(0);

      // Tap the words, not the cross, until nothing more is due.
      let last = "";
      for (let i = 0; i < 12 && (await bubble.isVisible()); i++) {
        last = await text.innerText();
        const at = (await text.boundingBox())!;
        await page.mouse.click(at.x + 12, at.y + at.height / 2);
      }
      await expect(bubble).toHaveCount(0);
      const before = await stored();

      // He covers no tile.
      await expect(zoreo).toBeVisible();
      const face = (await zoreo.boundingBox())!;
      const hide = await page.addStyleTag({
        content: ".zw-zoreo-repeat{visibility:hidden}",
      });
      const tiles = await tileBoxes(page);
      await hide.evaluate((el) => (el as HTMLElement).remove());
      expect(tiles.size, "the sweep finds the tiles").toBeGreaterThan(40);
      for (const [tile, t] of tiles)
        expect(overlaps(face, t), `Zoreo covers tile ${tile}`).toBe(false);

      await zoreo.click();
      await expect(text).toHaveText(last);
      await expect(zoreo).toHaveCount(0);
      await expect(page.locator(".zw-coach-pulse")).toHaveCount(0);
      await text.click({ force: true });
      await expect(bubble).toHaveCount(0);
      expect(await stored()).toBe(before);

      // By keyboard, focus goes to the tip he shows again, then to the board (#135).
      await zoreo.focus();
      await page.keyboard.press("Enter");
      await expect(text).toHaveText(last);
      await expect(
        bubble.getByRole("button", { name: COACH_CLOSE_LABEL }),
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(bubble).toHaveCount(0);
      await expect(page.locator("#scene")).toBeFocused();
      expect(problems()).toEqual([]);
    });
  });
}

test("the pointer over the bubble or Zoreo leaves them uncovered", async ({
  page,
}) => {
  const bubble = await toFirstMark(page);
  const background = (button: Locator) =>
    button.evaluate((el) => getComputedStyle(el).backgroundColor);
  const clear = "rgba(0, 0, 0, 0)";

  // Each button lies over what it closes or repeats, so a hover colour would hide it.
  const close = bubble.getByRole("button", { name: COACH_CLOSE_LABEL });
  await close.hover();
  expect(await background(close)).toBe(clear);

  for (let i = 0; i < 12 && (await close.isVisible()); i++) await close.click();
  const zoreo = page.getByRole("button", { name: COACH_REPEAT_LABEL });
  await zoreo.hover();
  expect(await background(zoreo)).toBe(clear);
});

test("the bubble is a polite live region that never takes focus; it closes from the keyboard", async ({
  page,
}) => {
  const bubble = await toFirstMark(page);
  const region = page.locator("#coach");
  await expect(region).toHaveAttribute("role", "status");
  await expect(region).toHaveAttribute("aria-live", "polite");
  await expect(page.locator("#zoreo-corner svg")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  expect(
    await page.evaluate(() => !!document.activeElement?.closest("#coachBand")),
  ).toBe(false);

  // Out of calm mode, a new mark pops in.
  expect(
    await bubble.evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("zw-coach-enter");

  const text = await bubble.locator(".zw-coach-text").innerText();
  const close = bubble.getByRole("button", { name: COACH_CLOSE_LABEL });
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    if (await close.evaluate((el) => el === document.activeElement)) break;
  }
  await expect(close).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(region).not.toContainText(text);
});

test("Tab leaves the swarms alone; a number key picks one", async ({
  page,
}) => {
  await toFirstMark(page);
  const region = page.locator("#coach");
  await expect(region).toContainText(PICK_SWARM);
  // Tab moves focus, so picking a swarm is still the job to do, in a keyboard player's words.
  const pickByKey = COACH_COPY.pickSwarm("Choose", {
    hello: false,
    explain: false,
  });
  await page.keyboard.press("Tab");
  await expect(region).toContainText(pickByKey);
  // Focus is on a button now; 2 still picks swarm s2, which finishes the "pick a swarm" mark.
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(
    "BUTTON",
  );
  await page.keyboard.press("2");
  await expect(region).not.toContainText(pickByKey);
});

test.describe("calm mode", () => {
  test.use({ reducedMotion: "reduce" });

  test("shows the bubble without its entrance animation", async ({ page }) => {
    const bubble = await toFirstMark(page);
    expect(
      await bubble.evaluate((el) => getComputedStyle(el).animationName),
    ).toBe("none");
  });
});

test.describe("the coach's switch in the menu", () => {
  /** Arc 1's first fight (it has the game menu; `?mode=battle` has none), placing its swarms. */
  async function startArc1(page: Page) {
    await page.goto("./?arc=1");
    await page.getByRole("button", { name: BEGIN_LABEL }).click();
    // Arc 1 opens with placement, as every fight does, and shows no help card.
    await expect(page.getByRole("button", { name: PLACE_LABEL })).toBeVisible();
  }

  test("turning the coach off hides the bubble, and stays off in a new page", async ({
    page,
    context,
  }) => {
    const problems = watchErrors(page);
    await startArc1(page);
    const bubble = page.locator("#coach .zw-coach-bubble");
    await expect(bubble).toBeVisible();

    await page.getByRole("button", { name: MENU_LABEL }).click();
    await page.getByRole("button", { name: MENU_LABELS.coachOff }).click();
    await expect(bubble).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: COACH_REPEAT_LABEL }),
      "Zoreo offers nothing with coaching off",
    ).toHaveCount(0);

    expect(problems()).toEqual([]);

    // A new page of the same browser reads the stored switch.
    await page.close();
    const again = await context.newPage();
    await startArc1(again);
    await expect(again.locator("#coach .zw-coach-bubble")).toHaveCount(0);

    // Turning it back on brings the mark back.
    await again.getByRole("button", { name: MENU_LABEL }).click();
    await again.getByRole("button", { name: MENU_LABELS.coachOn }).click();
    await expect(again.locator("#coach .zw-coach-bubble")).toBeVisible();
  });

  test("a mark put away stays away in a new page until the coach starts over", async ({
    page,
    context,
  }) => {
    await startArc1(page);
    const region = page.locator("#coach");
    const first = await region.locator(".zw-coach-text").innerText();
    await page.getByRole("button", { name: COACH_CLOSE_LABEL }).click();
    await expect(region).not.toContainText(first);

    await page.close();
    const again = await context.newPage();
    await startArc1(again);
    await expect(again.locator("#coach")).not.toContainText(first);

    await again.getByRole("button", { name: MENU_LABEL }).click();
    await again
      .getByRole("button", { name: MENU_LABELS.coachStartOver })
      .click();
    await expect(again.locator("#coach")).toContainText(first);
  });
});
