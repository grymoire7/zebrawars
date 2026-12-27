// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { lastInputWasKey, onInputChange, trackInput } from "./lastInput";

const key = (k: string) =>
  window.dispatchEvent(new KeyboardEvent("keydown", { key: k }));
const press = () => window.dispatchEvent(new Event("pointerdown"));

beforeAll(() => trackInput(window));
beforeEach(press);

describe("the last input", () => {
  it("is a key after a key, and not after a pointer press", () => {
    key("Tab");
    expect(lastInputWasKey()).toBe(true);
    press();
    expect(lastInputWasKey()).toBe(false);
  });

  it("does not count a modifier held on its own", () => {
    for (const k of ["Shift", "Control", "Alt", "Meta"]) key(k);
    expect(lastInputWasKey()).toBe(false);
  });

  it("tells a listener only when it changes, until it unsubscribes", () => {
    const changed = vi.fn();
    const stop = onInputChange(changed);
    key("a");
    key("b");
    expect(changed).toHaveBeenCalledTimes(1);
    press();
    expect(changed).toHaveBeenCalledTimes(2);
    stop();
    key("a");
    expect(changed).toHaveBeenCalledTimes(2);
  });
});
