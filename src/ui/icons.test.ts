// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { icon, setIconPicture } from "./icons";

const URL = "data:image/png;base64,AAAA";

describe("icon", () => {
  afterEach(() => setIconPicture("swarm", null));

  it("shows the board's own picture of a piece once there is one, hidden from screen readers", () => {
    setIconPicture("swarm", URL);
    const swarm = icon("swarm");
    expect(swarm.tagName).toBe("IMG");
    expect(swarm.getAttribute("src")).toBe(URL);
    expect(swarm.getAttribute("alt")).toBe("");
    expect(swarm.getAttribute("aria-hidden")).toBe("true");
    expect(swarm.getAttribute("data-icon")).toBe("swarm");
  });

  it("falls back to a drawing with no picture, and a picture changes no other icon", () => {
    expect(icon("swarm").tagName.toLowerCase()).toBe("svg");
    setIconPicture("swarm", URL);
    expect(icon("vessel").tagName.toLowerCase()).toBe("svg");
  });
});
