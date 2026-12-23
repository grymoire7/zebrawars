import { describe, it } from "vitest";
import { playBattle } from "./battle/bots";
import { lookahead } from "./battle/lookahead";
import { pct, per, printTable } from "./battleDepthSurvey";
import type { Campaign } from "./campaign";
import { CAMPAIGN_BOTS, playCampaign } from "./campaignBots";
import type { SkinPlayer } from "./skin/bots";

// Is the skin skirmish too easy for a thoughtful player? Decided no (#104; the reasons are in
// docs/specs/skin-skirmish-design.md section 4). Report only: nothing here is a target. Each
// full-meds campaign bot plays SEEDS seeded two-week campaigns, and the table gives the share of
// skirmishes cleared: lung by the thoughtful player (the campaign's own) and by the lookahead
// player replaying the same openings, skin by the ullage bot (the campaign's own) and by the skin
// lookahead player (#85), each in its own skin campaigns. A lost skin skirmish opens week 2 with an
// aftermath, so the two skin runs' week-2 skirmishes are not the same weeks, and each prints its
// own n. It asserts nothing, so no suite, hook or workflow runs it: print the table with
// `mise run report:skirmish`.
//
// Measured at 200 seeds: the lookahead player clears 97-98% of skirmishes in both games; the
// campaign's own players clear 83-92% of lung skirmishes and 63-75% of skin skirmishes.

const SEEDS = 200;
/** The campaign bots that take every dose (battleDepth.balance.test.ts's FULL_MEDS). */
const FULL_MEDS = ["home", "smarter", "forgetful"];

interface Clears {
  cleared: number;
  n: number;
}

const newClears = (): Clears => ({ cleared: 0, n: 0 });
const share = (c: Clears) => pct(per(c.cleared, c.n));

/** Adds the campaign's own skirmishes to `into`. */
function countSkirmishes(c: Campaign, into: Clears): void {
  for (const h of c.history) {
    if (h.result.kind !== "skirmish") continue;
    into.n++;
    if (h.result.outcome.grade === "cleared") into.cleared++;
  }
}

function lungClears(name: string): { careful: Clears; lookahead: Clears } {
  const careful = newClears();
  const strong = newClears();
  for (let seed = 1; seed <= SEEDS; seed++) {
    const c = playCampaign(CAMPAIGN_BOTS[name], seed, {}, (start) => {
      if (start.kind !== "skirmish") return;
      strong.n++;
      if (playBattle(lookahead, start, 0).outcome.grade === "cleared")
        strong.cleared++;
    });
    countSkirmishes(c, careful);
  }
  return { careful, lookahead: strong };
}

function skinClears(name: string, skinPlayer: SkinPlayer): Clears {
  const into = newClears();
  for (let seed = 1; seed <= SEEDS; seed++)
    countSkirmishes(
      playCampaign(CAMPAIGN_BOTS[name], seed, { skirmish: "skin", skinPlayer }),
      into,
    );
  return into;
}

describe("skirmish clears by player strength on full-meds weeks (#104)", () => {
  it("prints the table", () => {
    const lines = [
      "               lung skirmishes cleared   skin skirmishes cleared",
      "bot          n careful lookahead       n ullage     n lookahead",
    ];
    for (const name of FULL_MEDS) {
      const lung = lungClears(name);
      const ullage = skinClears(name, "ullage");
      const look = skinClears(name, "lookahead");
      lines.push(
        name.padEnd(10) +
          String(lung.careful.n).padStart(4) +
          share(lung.careful).padStart(8) +
          share(lung.lookahead).padStart(10) +
          String(ullage.n).padStart(8) +
          share(ullage).padStart(7) +
          String(look.n).padStart(6) +
          share(look).padStart(10),
      );
    }
    printTable(lines);
  }, 600_000);
});
