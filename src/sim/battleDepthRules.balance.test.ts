import { describe, it } from "vitest";
import {
  num,
  pct,
  per,
  printTable,
  survey,
  type Acc,
} from "./battleDepthSurvey";
import type { BattleKind } from "./types";

// The battle-depth survey with #87's rules on (placement, varied germs, move range 2, big germs
// and fight heat), every bot placing its swarms (#94): a table for the attack (engulfAll),
// spread-out (spacedAttack), thoughtful and lookahead players. It asserts nothing: the full-battle
// targets (#83) follow Tracy's playtest. Under placement the attack and thoughtful players
// play by #95's habits (no idling next to another swarm; the heat rules and the door rule), and
// the skirmish targets proposed from this table (#95's comment on #87) become assertions once
// the rules are on by default.
// See the table with `npx vitest run src/sim/battleDepthRules.balance.test.ts --silent=false`.

/**
 * The campaign bots surveyed: the spike's weeks (planner plays the same weeks as smarter, and the
 * early-doctor risky week sits between risky and riskyNoDoctor).
 */
const RULES_CAMPAIGN_BOTS = [
  "home",
  "smarter",
  "risky",
  "mixed",
  "skipMeds",
  "forgetful",
  "riskyNoDoctor",
];
const rulesRows = Object.fromEntries(
  RULES_CAMPAIGN_BOTS.map((n) => [n, survey(n, true)]),
) as Record<string, Record<BattleKind, Acc>>;

describe("battle depth survey with #87's rules", () => {
  it("prints the table with #87's rules on, for the four players", () => {
    const lines = [
      "with #87's rules: tissue lost, backup, cleared per battle",
      "bot        kind      n   turns | engulfAll: lost backup clear | spacedAttack: lost backup clear | thoughtful: lost backup clear | lookahead: lost backup clear",
    ];
    for (const [name, r] of Object.entries(rulesRows)) {
      for (const kind of ["full", "skirmish"] as const) {
        const a = r[kind];
        lines.push(
          `${name.padEnd(10)} ${kind.padEnd(8)} ${String(a.n).padStart(4)}` +
            `${num(per(a.turns, a.n))} |` +
            `${num(per(a.allLost, a.n))}${pct(per(a.allBackup, a.n))}${pct(per(a.allCleared, a.n))} |` +
            `${num(per(a.spacedLost, a.n))}${pct(per(a.spacedBackup, a.n))}${pct(per(a.spacedCleared, a.n))} |` +
            `${num(per(a.lost, a.n))}${pct(per(a.backup, a.n))}${pct(per(a.cleared, a.n))} |` +
            `${num(per(a.lookLost, a.n))}${pct(per(a.lookBackup, a.n))}${pct(per(a.lookCleared, a.n))}`,
        );
      }
    }
    printTable(lines);
  });
});
