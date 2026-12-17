// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { battleSettings } from "../sim/params";
import { battleHelpLines, createHelp, placementHelp } from "./help";

describe("the How to play dialog", () => {
  afterEach(() => document.body.replaceChildren());

  it("reads its lines again each time it opens, so a rebuilt battle's rules show", () => {
    let settings = battleSettings("full");
    const help = createHelp(document.body, {
      lines: () => battleHelpLines(settings),
    });
    const [placingTitle] = placementHelp(settings.moveRange);
    help.open();
    expect(document.body.textContent).not.toContain(placingTitle);
    help.close();

    settings = battleSettings("full", true);
    help.open();
    expect(document.body.textContent).toContain(placingTitle);
    help.dispose();
  });
});
