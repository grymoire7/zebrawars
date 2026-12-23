// The small pictures that sit beside a word in Zoreo's coach marks and lead a row of the Key (#118). Each
// is drawn after its board piece in palette colours (classes in src/theme/styles.css, "Inline
// pictures"), and differs from the others by shape as well as colour.

const SVG = "http://www.w3.org/2000/svg";

/** Every picture's name: copy places one with its name in brackets, as in "swarm[swarm]". */
export const ICON_NAMES = ["swarm", "vessel"] as const;
export type IconName = (typeof ICON_NAMES)[number];

/** Each picture's circles in a 16 by 16 box: centre x, centre y, radius. */
const CIRCLES: Readonly<
  Record<IconName, readonly (readonly [number, number, number])[]>
> = {
  // A loose cluster of cells, one in the middle and six around it.
  swarm: [
    [8, 2.9, 2.4],
    [12.6, 5.4, 2.4],
    [12.4, 10.8, 2.4],
    [7.9, 13.1, 2.4],
    [3.5, 10.5, 2.4],
    [3.3, 5.2, 2.4],
    [8, 8, 2.6],
  ],
  // The board's double ring.
  vessel: [
    [8, 8, 7],
    [8, 8, 3.8],
  ],
};

/** The picture as an inline SVG sized to the text, hidden from screen readers. */
export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", `zw-icon zw-icon--${name}`);
  svg.setAttribute("data-icon", name);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const [cx, cy, r] of CIRCLES[name]) {
    const c = document.createElementNS(SVG, "circle");
    c.setAttribute("cx", String(cx));
    c.setAttribute("cy", String(cy));
    c.setAttribute("r", String(r));
    svg.append(c);
  }
  return svg;
}
