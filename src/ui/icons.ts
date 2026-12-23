// The small pictures that sit beside a word in Zoreo's coach marks and lead a row of the Key (#118). Each
// differs from the others by shape as well as colour. The vessel, a flat symbol on the board, is a
// drawing in palette colours (classes in src/theme/styles.css, "Inline pictures"). The swarm is a
// picture of the board's own cells (src/render/pieceIcons.ts), with a drawing to stand in until one
// has been taken.

const SVG = "http://www.w3.org/2000/svg";

/** Every picture's name: copy places one with its name in brackets, as in "swarm[swarm]". */
export const ICON_NAMES = ["swarm", "vessel"] as const;
export type IconName = (typeof ICON_NAMES)[number];

/** Each drawing's circles in a 16 by 16 box: centre x, centre y, radius. */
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
