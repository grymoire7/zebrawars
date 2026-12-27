/** The cards open now. A set, so closing one does not release the board under another. */
const holders = new Set<HTMLElement>();

const sync = () => {
  const app = document.getElementById("app");
  if (app) app.inert = holders.size > 0;
};

/**
 * Makes the board and side panel (`#app`) inert while the card in `owner` (its backdrop) is open, so Tab stays out of
 * them. `#ui` stays live: it holds the cards and the Menu button.
 */
export function holdModal(owner: HTMLElement): void {
  holders.add(owner);
  sync();
}

/**
 * Releases `owner`'s hold: its card is closed, collapsed or disposed. Safe when it holds nothing.
 * Call it before focusing anything in `#app`: a browser refuses focus inside an inert part.
 */
export function releaseModal(owner: HTMLElement): void {
  holders.delete(owner);
  sync();
}

/**
 * Gives focus back to `to` as a dialog closes. If another card opened under the dialog meanwhile (a
 * fight can end behind the menu), `to` is inert behind it, so that card takes focus instead.
 */
export function returnFocus(to: HTMLElement | null): void {
  const target = to?.closest("[inert]")
    ? [...holders].at(-1)?.querySelector<HTMLElement>('[role="dialog"]')
    : to;
  target?.focus({ preventScroll: true });
}
