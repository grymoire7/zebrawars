import { expect, test, type Page } from "@playwright/test";
import { COACH_COPY } from "../src/app/coachModel";
import { LIFE_PANEL_COPY } from "../src/app/lifePanelModel";
import { SUMMARY_COPY, SUMMARY_TITLE } from "../src/app/summaryModel";
import { CAMPAIGN_BOTS, playCampaign } from "../src/sim/campaignBots";
import { PARAMS } from "../src/sim/params";
import { plainText } from "../src/ui/italics";
import {
  continueSummer,
  expectApart,
  expectPrimaryReachable,
  expectSettled,
  mainButton,
  placeSwarmsAndStart,
  playedWeek,
  playOut,
  tilePoints,
  timeSlot,
  watchErrors,
} from "./support";

// A 360x740 phone at 200% browser zoom (#134): the page is 180 CSS pixels wide. The battle screen
// scrolls as one page instead of squeezing the board, and no text is cut off.

test.use({ viewport: { width: 180, height: 370 } });

/**
 * Nothing on the page scrolls sideways, and all its visible text can be read: no word is cut off by
 * a box or the screen, runs out of its own box, or is broken across lines.
 */
async function expectReflows(page: Page): Promise<void> {
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const SLACK = 1;
    const name = (e: Element) => e.id || e.getAttribute("class") || e.tagName;
    for (const e of document.querySelectorAll("body, body *")) {
      const { overflowX } = getComputedStyle(e);
      if (
        ["auto", "scroll"].includes(overflowX) &&
        e.scrollWidth > e.clientWidth + SLACK
      )
        out.push(`${name(e)} scrolls sideways`);
    }
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const parent = n.parentElement!;
      if (
        !parent.checkVisibility({ visibilityProperty: true }) ||
        parent.closest("script, style, .zw-sr-only, .zs-sr")
      )
        continue;
      let block = parent;
      while (getComputedStyle(block).display.startsWith("inline"))
        block = block.parentElement!;
      // The boxes that can cut this text off. From the first that scrolls down outward, only at
      // their sides: text scrolled out of view can be scrolled back.
      const cuts: { box: DOMRect; sidesOnly: boolean; by: string }[] = [];
      let scrolls = false;
      for (let e: Element | null = parent; e; e = e.parentElement) {
        const { overflowX, overflowY, position } = getComputedStyle(e);
        scrolls ||= ["auto", "scroll"].includes(overflowY);
        if (overflowX !== "visible" || overflowY !== "visible")
          cuts.push({
            box: e.getBoundingClientRect(),
            sidesOnly: scrolls,
            by: name(e),
          });
        if (position === "fixed") break;
      }
      const own = block.getBoundingClientRect();
      for (const m of n.textContent!.matchAll(/[^\s-]+/g)) {
        const range = document.createRange();
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const r = range.getBoundingClientRect();
        if (r.width === 0) continue;
        const word = `"${m[0]}" in ${name(block)}`;
        const lines = new Set(
          [...range.getClientRects()].map((c) => Math.round(c.top)),
        );
        if (lines.size > 1) out.push(`${word} is broken across lines`);
        if (r.left < -SLACK || r.right > innerWidth + SLACK)
          out.push(`${word} is off the screen`);
        if (r.left < own.left - SLACK || r.right > own.right + SLACK)
          out.push(`${word} runs out of its box`);
        for (const { box, sidesOnly, by } of cuts)
          if (
            r.left < box.left - SLACK ||
            r.right > box.right + SLACK ||
            (!sidesOnly &&
              (r.top < box.top - SLACK || r.bottom > box.bottom + SLACK))
          )
            out.push(`${word} is cut off by ${by}`);
      }
    }
    return [...new Set(out)];
  });
  expect(problems).toEqual([]);
}

/** The screen at `url`, past its first-visit help card. */
async function openPastHelp(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expectSettled(page);
  await expectReflows(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("a full battle is placed and played to its outcome card", async ({
  page,
}) => {
  test.slow();
  const problems = watchErrors(page);
  await openPastHelp(page, "./?mode=battle");
  await expect(page.locator("#coach")).toContainText(
    // Escape closed the help card, so he speaks to a keyboard player.
    plainText(COACH_COPY.vessels("Choose")),
  );
  await expectReflows(page);
  await expect
    .poll(async () => (await tilePoints(page)).size, {
      message: "every tile can be tapped",
    })
    .toBe(49);
  await playOut(page, () => expectReflows(page));
  await expectReflows(page);
  await expectPrimaryReachable(page, mainButton(page));
  expect(problems()).toEqual([]);
});

test("Zoreo's longest tip stays off Zoreo and the tiles", async ({ page }) => {
  await openPastHelp(page, "./?mode=battle");
  const bubble = page.locator(".zw-coach-bubble");
  await expect(bubble).toBeVisible();
  const tips = Object.values(COACH_COPY).filter((t) => typeof t === "string");
  const longest = [
    ...tips,
    COACH_COPY.swallow("Choose", "burkholderia"),
    COACH_COPY.pickSwarm("Choose", { hello: true, explain: true }),
  ]
    .map(plainText)
    .reduce((a, b) => (b.length > a.length ? b : a));
  await page.locator(".zw-coach-text").evaluate((e, text) => {
    e.textContent = text;
  }, longest);
  await expectReflows(page);
  await expectApart(bubble, page.locator("#zoreo-corner"), "the tip and Zoreo");
  const box = (await bubble.boundingBox())!;
  const tops = [...(await tilePoints(page)).values()].map((p) => p.y);
  expect(tops).toHaveLength(49);
  expect(box.y + box.height).toBeLessThan(Math.min(...tops));
});

test("a picked swarm by key brings the board back into view", async ({
  page,
}) => {
  await openPastHelp(page, "./?mode=battle");
  await placeSwarmsAndStart(page);
  await page.locator("#app").evaluate((e) => {
    e.scrollTop = e.scrollHeight;
  });
  await expect(page.locator("#scene")).not.toBeInViewport();
  await page.keyboard.press("1");
  await expect(page.locator("#scene")).toBeFocused();
  await expect(page.locator("#scene")).toBeInViewport({ ratio: 0.5 });
});

test("the week is planned and played, one day under another", async ({
  page,
}) => {
  const problems = watchErrors(page);
  await openPastHelp(page, "./?mode=life&event=none");
  await expectReflows(page);
  const top = async (day: number, time: number) =>
    (await timeSlot(page, day, time).boundingBox())!.y;
  const tops = [
    await top(0, 0),
    await top(0, 1),
    await top(1, 0),
    await top(1, 1),
    await top(2, 0),
    await top(2, 1),
  ];
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  expect(new Set(tops).size).toBe(tops.length);
  // Tab follows the days too.
  await timeSlot(page, 0, 0).focus();
  await page.keyboard.press("Tab");
  await expect(timeSlot(page, 0, 1)).toBeFocused();

  await page.locator('[data-key="activity-band"]').click();
  await expectReflows(page);
  await timeSlot(page, 0, 1).click();
  await expectReflows(page);
  await page.locator('[data-key="play"]').click();
  await expect(
    page.getByText(LIFE_PANEL_COPY.titleDone(1), { exact: true }),
  ).toBeVisible();
  await expectReflows(page);
  expect(problems()).toEqual([]);
});

test("zooming in and out on the week lays its calendar out again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("./?mode=life&event=none");
  await expectSettled(page);
  await page.keyboard.press("Escape");
  // NaN, which equals nothing, if the redraw replaces the cell as it is measured.
  const y = async (day: number) =>
    (await timeSlot(page, day, 0).boundingBox())?.y ?? NaN;
  expect(await y(1)).toBe(await y(0));
  await page.setViewportSize({ width: 180, height: 370 });
  await expect.poll(async () => (await y(1)) > (await y(0))).toBe(true);
  await expectReflows(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await expect.poll(async () => (await y(1)) === (await y(0))).toBe(true);
});

test("a fight opens at the top, with what you brought in reach", async ({
  page,
}) => {
  await continueSummer(page, playedWeek({ bot: "risky", fight: "full" }));
  await expectSettled(page);
  await page.keyboard.press("Escape");
  await page.locator('[data-key="battle"]').click();
  await expectSettled(page);
  expect(await page.locator("#app").evaluate((e) => e.scrollTop)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const strip = page.locator(".zw-brought");
  await expect(strip).toBeVisible();
  await expectReflows(page);
  const last = strip.locator(".zw-brought-chip").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  await strip.getByRole("button").click();
  await expect(strip).toBeHidden();
});

test("the skin board leaves room to scroll the page by touch", async ({
  page,
}) => {
  await page.goto("./?mode=skin");
  await expectSettled(page);
  await mainButton(page).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectReflows(page);
  const board = (await page.locator("#scene").boundingBox())!;
  expect(board.y + board.height).toBeLessThanOrEqual(370 - 60);
});

test("in a taller narrow window the panel's parts do not overlap", async ({
  page,
}) => {
  await page.setViewportSize({ width: 288, height: 640 });
  await openPastHelp(page, "./?mode=life&event=none");
  await expectReflows(page);
  await expectApart(
    page.locator("#sideScroll > :last-child"),
    page.locator("#bar"),
    "the week's key and its Play button",
  );
  await expectPrimaryReachable(page, page.locator('[data-key="play"]'));
});

test("a finished week's review and its fight button can be read", async ({
  page,
}) => {
  await continueSummer(page, playedWeek({ bot: "risky", fight: "full" }));
  await expectSettled(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectReflows(page);
  await expectPrimaryReachable(page, page.locator('[data-key="battle"]'));
});

test("the summary and its score details", async ({ page }) => {
  await continueSummer(
    page,
    playCampaign(CAMPAIGN_BOTS.risky!, 1, {
      skirmish: "lung",
      residualKillChance: PARAMS.residualByVariant.xl,
    }),
  );
  await expect(
    page.getByRole("dialog", { name: SUMMARY_TITLE, exact: true }),
  ).toBeVisible();
  await expectSettled(page);
  await expectReflows(page);
  await page.getByRole("button", { name: SUMMARY_COPY.details }).click();
  await expect(
    page.getByRole("dialog", { name: SUMMARY_COPY.details, exact: true }),
  ).toBeVisible();
  await expectReflows(page);
});
