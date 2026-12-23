// The small pictures that sit beside a word in Zoreo's coach marks and lead a row of the Key (#118). Each
// differs from the others by shape as well as colour. The vessel, a flat symbol on the board, is a
// drawing in palette colours (classes in src/theme/styles.css, "Inline pictures"). The swarm and each
// germ (#119) are pictures of the board's own pieces (src/render/pieceIcons.ts), with a drawing to
// stand in until one has been taken.

import { GERM_KIND_IDS, GERM_KINDS, isGermKindId } from "../sim/germs";

const SVG = "http://www.w3.org/2000/svg";

/** Every picture's name: copy places one with its name in brackets, as in "swarm[swarm]". */
export const ICON_NAMES = ["swarm", "vessel", ...GERM_KIND_IDS] as const;
export type IconName = (typeof ICON_NAMES)[number];

/** A round bacterium's stand-in: a tight cluster of beads. */
const CLUSTER = [
  [5.6, 6.2, 2.6],
  [10.4, 6.2, 2.6],
  [8, 10.4, 2.6],
] as const;

/** Each drawing's circles in a 16 by 16 box: centre x, centre y, radius. A shell is drawn on top. */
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
  strep: CLUSTER,
  staph: CLUSTER,
  burkholderia: [
    [4, 8, 2],
    [8, 8, 2],
    [12, 8, 2],
  ],
  // A small body with spike tips around it.
  aspergillus: [
    [8, 8, 2.4],
    [8, 3.6, 1],
    [11.8, 5.8, 1],
    [11.8, 10.2, 1],
    [8, 12.4, 1],
    [4.2, 10.2, 1],
    [4.2, 5.8, 1],
  ],
};
/** The ring of a germ with a shell. */
const SHELL = [8, 8, 7.2] as const;

const pictures = new Map<IconName, string>();

/** Shows this image URL for the icon from now on, or its drawing again with null. */
export function setIconPicture(name: IconName, url: string | null): void {
  if (url === null) pictures.delete(name);
  else pictures.set(name, url);
}

/** The icon, sized to the text and hidden from screen readers. */
export function icon(name: IconName): HTMLImageElement | SVGSVGElement {
  const url = pictures.get(name);
  return url === undefined ? drawing(name) : picture(name, url);
}

function picture(name: IconName, url: string): HTMLImageElement {
  const img = document.createElement("img");
  img.className = "zw-icon zw-icon--picture";
  img.dataset.icon = name;
  img.src = url;
  img.alt = "";
  img.setAttribute("aria-hidden", "true");
  return img;
}

function drawing(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  const germ = isGermKindId(name);
  svg.setAttribute("class", `zw-icon zw-icon--${germ ? "germ" : name}`);
  if (germ) svg.style.setProperty("--germ", `var(--zw-${name})`);
  svg.setAttribute("data-icon", name);
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const at of CIRCLES[name]) svg.append(circle(at));
  if (germ && GERM_KINDS[name].wall === "sealed") {
    const shell = circle(SHELL);
    shell.setAttribute("class", "zw-icon-shell");
    svg.append(shell);
  }
  return svg;
}

function circle([cx, cy, r]: readonly [
  number,
  number,
  number,
]): SVGCircleElement {
  const c = document.createElementNS(SVG, "circle");
  c.setAttribute("cx", String(cx));
  c.setAttribute("cy", String(cy));
  c.setAttribute("r", String(r));
  return c;
}
