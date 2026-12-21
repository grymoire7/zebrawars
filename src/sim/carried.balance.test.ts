import { describe, expect, it } from "vitest";
import { playBattle } from "./battle/bots";
import { lookahead } from "./battle/lookahead";
import { CAMPAIGN_BOTS, playCampaign } from "./campaignBots";
import { num, pct, per, printTable } from "./battleDepthSurvey";

// Walling off (#112): granulomas form when the body walls a load off on its own (CARRIED_ON), and
// the player has no wall-off order (wallOffOrder off). This checks the decision behind it: on the
// risky and mixed weeks' full battles (300 seeded campaigns, the thoughtful player's openings),
// the lookahead player given the wall-off order back does no better than without it, and the body
// does wall loads off. See the table with
// `npx vitest run src/sim/carried.balance.test.ts --silent=false`.

const SEEDS = 300;
const WEEKS = ["risky", "mixed"] as const;

interface Row {
  n: number;
  lost: number;
  backup: number;
  cleared: number;
  /** Battles that end with a granuloma the fight made. */
  walled: number;
}
const row = (): Row => ({ n: 0, lost: 0, backup: 0, cleared: 0, walled: 0 });

const survey = () => {
  const out = {} as Record<(typeof WEEKS)[number], { body: Row; order: Row }>;
  for (const week of WEEKS) {
    const body = row();
    const order = row();
    for (let seed = 1; seed <= SEEDS; seed++)
      playCampaign(CAMPAIGN_BOTS[week], seed, {}, (start) => {
        if (start.kind !== "full") return;
        const withOrder = {
          ...start,
          settings: { ...start.settings, wallOffOrder: true },
        };
        for (const [r, b] of [
          [body, start],
          [order, withOrder],
        ] as const) {
          const { outcome, final } = playBattle(lookahead, b, 0);
          r.n++;
          r.lost += outcome.tissue.lost;
          r.backup += outcome.grade === "neededBackup" ? 1 : 0;
          r.cleared += outcome.grade === "cleared" ? 1 : 0;
          r.walled += final.granulomas.length > b.granulomas.length ? 1 : 0;
        }
      });
    out[week] = { body, order };
  }
  return out;
};

describe("walling off (#112)", () => {
  const rows = survey();

  it("prints the table", () => {
    const lines = ["week   lookahead        n   lost backup clear walled"];
    for (const week of WEEKS)
      for (const k of ["body", "order"] as const) {
        const r = rows[week][k];
        lines.push(
          `${week.padEnd(6)} ${(k === "body" ? "body only" : "with the order").padEnd(15)}` +
            `${String(r.n).padStart(4)}${num(per(r.lost, r.n))}` +
            `${pct(per(r.backup, r.n))}${pct(per(r.cleared, r.n))}${pct(per(r.walled, r.n))}`,
        );
      }
    printTable(lines);
  });

  // Measured (tissue lost, backup, cleared, battles with a granuloma the fight made), body only /
  // with the order: risky 1.18, 10%, 69%, 12% / 1.19, 10%, 68%, 14%; mixed 0.62, 5%, 80%, 8% /
  // 0.63, 5%, 80%, 9%.
  it.each(WEEKS)(
    "gives the strong player nothing for the wall-off order on %s weeks",
    (week) => {
      const { body, order } = rows[week];
      expect(per(order.lost, order.n)).toBeGreaterThan(
        per(body.lost, body.n) - 0.1,
      );
      expect(per(order.cleared, order.n)).toBeLessThan(
        per(body.cleared, body.n) + 0.03,
      );
      expect(per(order.backup, order.n)).toBeGreaterThan(
        per(body.backup, body.n) - 0.02,
      );
    },
  );

  it.each(WEEKS)(
    "lets the body wall loads off in some %s full battles",
    (week) => {
      const { body } = rows[week];
      expect(per(body.walled, body.n)).toBeGreaterThanOrEqual(0.03);
    },
  );
});
