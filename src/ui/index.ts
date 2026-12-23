const need = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} element missing`);
  return el;
};

/** Full-window overlay for modals (outcome, how to play); it never holds board panels. */
export function getUiRoot(): HTMLElement {
  return need("ui");
}

/**
 * Where screens build: the coach bubble's live region (on the board, #107) and the fight's label
 * under it (#117), then the side panel's pinned status strip, scrollable column and pinned control
 * bar, and the battle bar.
 */
export function getPanels(): {
  coach: HTMLElement;
  fightLabel: HTMLElement;
  status: HTMLElement;
  scroll: HTMLElement;
  bar: HTMLElement;
  dock: HTMLElement;
} {
  return {
    coach: need("coach"),
    fightLabel: need("fightLabel"),
    status: need("status"),
    scroll: need("sideScroll"),
    bar: need("bar"),
    dock: need("dock"),
  };
}
