import { COACH_GOT_IT, type CoachMark } from "../app/coachModel";
import { bubbleTail, type Point } from "../app/zoreoModel";
import { calm } from "../render/motion";
import { setItalicText } from "./italics";

// The coach bubble (#107): Zoreo says one coach mark's line, with a "Got it" button, in a speech
// bubble whose tail points at his mouth. `root` is #coach, the polite live region inside
// #coachBand, a band at the top of the board that the board's framing keeps clear of tiles. The
// band is shown for the whole fight, so a mark appearing or going never moves the board. Zoreo's
// corner head looks at the board (left) in a fight, so he faces the bubble. It never takes focus.

export interface CoachBubble {
  /** Shows the mark, or empties the bubble with null (the band stays). */
  update(mark: CoachMark | null): void;
  /** Empties the bubble and gives the band back to the board. */
  clear(): void;
}

const SVG = "http://www.w3.org/2000/svg";
/** The tail's base on the bubble's edge, and how far it keeps from the rounded corners. */
const TAIL_BASE = 14;
const TAIL_CORNER = 10;

export function createCoachBubble(
  root: HTMLElement,
  onDismiss: (id: CoachMark["id"]) => void,
  mouth: () => Point | null,
): CoachBubble {
  const band = root.parentElement ?? root;
  band.toggleAttribute("data-on", true);

  const bubble = document.createElement("div");
  bubble.className = "zw-coach-bubble";
  const tail = document.createElementNS(SVG, "svg");
  tail.classList.add("zw-coach-tail");
  tail.setAttribute("aria-hidden", "true");
  tail.setAttribute("focusable", "false");
  const shape = document.createElementNS(SVG, "polygon");
  tail.append(shape);
  const text = document.createElement("p");
  text.className = "zw-coach-text";
  const got = document.createElement("button");
  got.type = "button";
  got.className = "zw-btn zw-coach-got";
  setItalicText(got, COACH_GOT_IT);
  bubble.append(tail, text, got);

  let shown: CoachMark | null = null;
  got.addEventListener("click", () => {
    if (shown) onDismiss(shown.id);
  });

  const aim = () => {
    if (!bubble.isConnected) return;
    const m = mouth();
    // Zoreo is hidden: no tail pointing at an empty corner.
    if (!m) {
      tail.style.display = "none";
      return;
    }
    // Layout offsets, not the bubble's client box: its entrance animation scales it.
    const b = band.getBoundingClientRect();
    const box = {
      left: b.left + bubble.offsetLeft,
      top: b.top + bubble.offsetTop,
      width: bubble.offsetWidth,
      height: bubble.offsetHeight,
    };
    const pts = bubbleTail(box, m, TAIL_BASE, TAIL_CORNER);
    tail.style.display = pts ? "" : "none";
    if (!pts) return;
    // One pixel into the bubble, so no seam shows between the two.
    shape.setAttribute(
      "points",
      pts.map((p, i) => `${i === 1 ? p.x : p.x - 1},${p.y}`).join(" "),
    );
  };
  // The layout changes (a resize, a rotation): the bubble and Zoreo move, so re-aim.
  const watch = new ResizeObserver(aim);
  watch.observe(band);
  // Zoreo slides and turns (CSS transitions on a change of gaze, as a fight mounts, or showing
  // again): re-aim once he has stopped.
  const settled = (e: TransitionEvent) => {
    if ((e.target as Element | null)?.closest?.("#zoreo-corner")) aim();
  };
  document.addEventListener("transitionend", settled);

  return {
    update(mark) {
      const was = shown;
      shown = mark;
      if (!mark) {
        root.replaceChildren();
        return;
      }
      setItalicText(text, mark.text);
      // Built only when empty, so the live region announces a change of text, not each refresh.
      if (!root.firstChild) root.append(bubble);
      if (was?.id !== mark.id) {
        // A new mark pops out of his mouth, unless motion is unwelcome.
        bubble.classList.remove("zw-coach-enter");
        bubble.toggleAttribute("data-calm", calm());
        void bubble.offsetWidth;
        bubble.classList.add("zw-coach-enter");
      }
      aim();
    },
    clear() {
      shown = null;
      watch.disconnect();
      document.removeEventListener("transitionend", settled);
      root.replaceChildren();
      band.toggleAttribute("data-on", false);
    },
  };
}
