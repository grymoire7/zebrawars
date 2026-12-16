import { describe, expect, it } from "vitest";
import { BOTS, CHARGE_BOTS, playBattle } from "./battle/bots";
import { lookahead } from "./battle/lookahead";
import { CAMPAIGN_BOTS, playCampaign } from "./campaignBots";
import { campaignSummary } from "./campaign";
import { SCENARIO_LOADOUTS, SCENARIO_NAMES } from "./scenarios";
import { battleFromLoadout } from "./battle/setup";

// A golden master of what the game does today: bot campaigns and bot-played scenario battles,
// each reduced to a short digest. A rule that is off by default must leave every digest as it is.
// When a change is meant to alter play, update the snapshot (vitest -u) and say why in the commit.

/** FNV-1a over the JSON, 8 hex digits. A battle's own settings are left out: they are its input. */
function digest(value: unknown): string {
  const json = JSON.stringify(value, (k, v: unknown) =>
    k === "settings" ? undefined : v,
  );
  let h = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    h ^= json.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

const SEEDS = [1, 2, 3, 4];

describe("golden master", () => {
  it("bot campaigns play as they did", () => {
    const out: Record<string, string> = {};
    for (const bot of ["risky", "smarter", "mixed", "skipMeds"]) {
      for (const seed of SEEDS) {
        for (const difficulty of ["standard", "harder"] as const) {
          const c = playCampaign(CAMPAIGN_BOTS[bot], seed, { difficulty });
          const s = campaignSummary(c);
          out[`${bot} ${seed} ${difficulty}`] =
            `${s.grades.cleared}/${s.grades.contained}/${s.grades.neededBackup} ` +
            `${s.skirmishes.cleared}/${s.skirmishes.notCleared} lost ${s.tissueLost} ` +
            digest(c.history);
        }
      }
    }
    expect(out).toMatchSnapshot();
  });

  it("scenario battles play as they did", () => {
    const out: Record<string, string> = {};
    for (const name of SCENARIO_NAMES) {
      for (const seed of SEEDS) {
        const start = battleFromLoadout(SCENARIO_LOADOUTS[name](seed));
        const players = [
          ...Object.keys(BOTS).map(
            (bot) =>
              [
                bot,
                playBattle(BOTS[bot], start, seed, CHARGE_BOTS.eager),
              ] as const,
          ),
          ["lookahead", playBattle(lookahead, start, seed)] as const,
        ];
        for (const [player, { outcome, final }] of players) {
          out[`${name} ${seed} ${player}`] =
            `${outcome.grade} turn ${final.turn} lost ${outcome.tissue.lost} ` +
            digest(final);
        }
      }
    }
    expect(out).toMatchSnapshot();
  });
});
