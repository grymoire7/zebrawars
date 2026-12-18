// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { battleSettings } from "../sim/params";
import type { BattleSettings } from "../sim/types";
import { battleHelpLines, createHelp, placementHelp } from "./help";

describe("the How to play dialog", () => {
  afterEach(() => document.body.replaceChildren());

  it("reads its lines again each time it opens, so a rebuilt battle's rules show", () => {
    // The tutorial's fixed starts: no placement.
    let settings: BattleSettings = { ...battleSettings("full"), vessels: null };
    const help = createHelp(document.body, {
      lines: () => battleHelpLines(settings),
    });
    const [placingTitle] = placementHelp(settings.moveRange);
    help.open();
    expect(document.body.textContent).not.toContain(placingTitle);
    help.close();

    settings = battleSettings("full");
    help.open();
    expect(document.body.textContent).toContain(placingTitle);
    help.dispose();
  });
});
