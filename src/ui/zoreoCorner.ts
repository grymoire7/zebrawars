import { calm } from "../render/motion";
import { nextBlinkDelayMs, uniquifyIds, type Gaze } from "../app/zoreoModel";
import type { ZoreoRepeat } from "../app/screen";
import { COACH_REPEAT_LABEL } from "../app/coachModel";
import { byKeyboard } from "./keyboardClick";
import zoreoSvg from "./zoreo/Zoreo.svg?raw";

/** Zoreo's head in the corner of the board; where he looks says which phase the player is in. */
export interface ZoreoCorner extends ZoreoRepeat {
  /** Where his mouth is on the page (client pixels), or null while he is hidden. */
  mouth(): { x: number; y: number } | null;
  /** Look at the panel or the board, or hide. Idempotent; a change of gaze blinks once. */
  set(gaze: Gaze | null): void;
  dispose(): void;
}

// The corner crop of the art (docs: src/ui/zoreo/README.md): ears, mohawk, snout and blue band.
const CORNER_VIEWBOX = 'viewBox="16 -26 240 270"';
const ART_VIEWBOX = 'viewBox="0 -26 254 306"';
const BLINK_MS = 180;

let copies = 0;

/**
 * Adds the corner head to `board` (a positioned element). Placement and the turn are CSS, keyed on
 * `data-gaze`, because they depend on the layout (see the `#zoreo-corner` rules in src/theme/styles.css).
 */
export function createZoreoCorner(board: HTMLElement): ZoreoCorner {
  const el = document.createElement("div");
  el.id = "zoreo-corner";
  el.innerHTML = uniquifyIds(zoreoSvg, `zc${++copies}`)
    .replace(ART_VIEWBOX, CORNER_VIEWBOX)
    .replace("<svg ", '<svg focusable="false" aria-hidden="true" ');
  let ask: ((byKeyboard: boolean) => void) | null = null;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "zw-zoreo-repeat";
  button.hidden = true;
  button.setAttribute("aria-label", COACH_REPEAT_LABEL);
  button.addEventListener("click", (e) => ask?.(byKeyboard(e)));
  el.append(button);
  board.append(el);

  let gaze: Gaze | null = null;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let blinkEnd: ReturnType<typeof setTimeout> | undefined;

  const blink = () => {
    if (calm()) return;
    el.classList.add("blink");
    clearTimeout(blinkEnd);
    blinkEnd = setTimeout(() => el.classList.remove("blink"), BLINK_MS);
  };
  const arm = () => {
    idle = setTimeout(() => {
      if (gaze) blink();
      arm();
    }, nextBlinkDelayMs(Math.random()));
  };
  arm();

  return {
    set(next) {
      el.toggleAttribute("data-calm", calm());
      if (next === gaze) return;
      gaze = next;
      if (next) {
        el.dataset.gaze = next;
        blink();
      } else {
        delete el.dataset.gaze;
      }
    },
    offerRepeat(onAsk) {
      ask = onAsk;
      button.hidden = onAsk === null;
    },
    focus: () => button.focus(),
    mouth() {
      // The smile path's box follows the layout and the flip, so there is no art maths here.
      const r = el.querySelector('[id$="-smile"]')?.getBoundingClientRect();
      if (!r || r.width === 0 || r.height === 0) return null;
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    dispose() {
      clearTimeout(idle);
      clearTimeout(blinkEnd);
      el.remove();
    },
  };
}
