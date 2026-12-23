// The data a menu card is drawn from, apart from the drawing (menu.ts), so pure models can build one.

/** One choice on a menu card: a big button with a small line under it, or a greyed note. */
export interface MenuItem {
  readonly label: string;
  readonly sub?: string;
  /** Lines under the button (best scores). */
  readonly lines?: readonly string[];
  /** Absent: shown greyed and not tappable. A returned string is shown under the button (saved). */
  readonly onClick?: () => string | void;
  /** A small item: plain weight and smaller type, for a facilitator's side action. */
  readonly small?: boolean;
  /** The main choice on a scene card (the bright button). */
  readonly primary?: boolean;
}

export interface MenuModel {
  readonly title: string;
  readonly tagline?: string;
  /** A heading over the items. */
  readonly heading?: string;
  /** Paragraphs under the tagline. */
  readonly paragraphs?: readonly string[];
  readonly items?: readonly MenuItem[];
  /**
   * A question card: focus lands on the first of `buttons` (the safe one) instead of the card,
   * not on a button inside `body` or the items.
   */
  readonly focusFirstButton?: boolean;
  /**
   * Shown over the board instead of covering it (a story card at a fight's end): a see-through
   * backdrop, a raised card, and a `look` button that clears the card to reveal the board, with
   * a `show` tab to bring it back.
   */
  readonly overBoard?: { readonly look: string; readonly show: string };
  /**
   * Show the bright title scene behind the card and style the card and buttons to match; with
   * `wordmark` the title is drawn as the game's logo (the heading keeps the text for readers),
   * and `beta` puts the Beta sticker on the logo.
   */
  readonly scene?: { readonly wordmark: boolean; readonly beta?: boolean };
  readonly buttons?: readonly {
    readonly label: string;
    readonly primary?: boolean;
    /** A returned string is shown under the buttons and the card stays (an export, not an answer). */
    readonly onClick: () => string | void;
  }[];
}
