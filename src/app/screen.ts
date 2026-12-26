import type * as THREE from "three";
import type { BattleState } from "../sim/types";
import type { DifficultyId } from "../sim/difficulty";
import type { ArcId, VariantId } from "./arcs";
import type { Run } from "./run";
import type { SkinStart } from "./skinModel";
import type { TutorialPart } from "./tutorialModel";
import type { CoachState } from "./coachModel";

/** What a screen (battle or life phase) is given to build on. */
export interface ScreenEnv {
  readonly canvas: HTMLCanvasElement;
  readonly camera: THREE.PerspectiveCamera;
  /** Zoreo's mouth in client pixels, or null while he is hidden (a pill starts there). */
  readonly mouth?: () => { x: number; y: number } | null;
  /** Zoreo's corner head, which can repeat his last coach mark (#121). */
  readonly zoreo?: ZoreoRepeat;
  /** A fresh child scene for this screen's meshes; removed when the screen is disposed. */
  readonly root: THREE.Scene;
  readonly panels: {
    readonly coach: HTMLElement;
    /** Over the board, under the coach bubble; empty (and hidden) but in Arc 1's fights. */
    readonly fightLabel: HTMLElement;
    readonly status: HTMLElement;
    readonly scroll: HTMLElement;
    readonly bar: HTMLElement;
    readonly dock: HTMLElement;
  };
  /** Full-window overlay for modals. */
  readonly ui: HTMLElement;
  /** Switch screens. */
  readonly go: (to: ScreenRequest) => void;
  /** The coach's state, held by the app for the whole session (fights, arcs, restarts). */
  readonly coach: CoachSession;
}

/** What a fight asks of Zoreo's corner head. */
export interface ZoreoRepeat {
  /**
   * Makes him a button that repeats his last line (#121), or only a picture again with null. As a
   * picture he lets clicks through to the board.
   */
  offerRepeat(onAsk: ((byKeyboard: boolean) => void) | null): void;
  /** Moves focus to his button, if he is one. */
  focus(): void;
}

/** The session's one coach state: a battle screen reads it and writes it back. */
export interface CoachSession {
  get(): CoachState;
  set(state: CoachState): void;
}

export interface Screen {
  tick(dtSeconds: number): void;
  setStats(text: string): void;
  /**
   * Browser Back during play (a screen with the game menu): open or close the menu. Absent on
   * screens where Back should simply behave as the browser does.
   */
  back?(): void;
  /**
   * The page is going away, perhaps for good, and nothing will dispose the screen: hand the run
   * whatever it has not been told yet. The screen may also be shown again and play on.
   */
  leave?(): void;
  dispose(): void;
}

/**
 * Where to go next. A battle may arrive with a ready state (from the life phase), and the
 * campaign screens carry their Run. `campaign` starts a fresh run from the URL's debug start.
 * The title, arc picker and arc-complete screens carry the chosen variant (and arc);
 * `arcPlay` starts an arc.
 */
export type ScreenRequest =
  | { readonly mode: "battle"; battle?: BattleState; run?: Run }
  | { readonly mode: "life"; run?: Run }
  | { readonly mode: "campaign"; seed?: number; variant?: VariantId }
  | { readonly mode: "summary"; run: Run }
  | { readonly mode: "epilogue"; run: Run }
  | { readonly mode: "title" }
  /** The About card, opened from the title. */
  | { readonly mode: "about" }
  | { readonly mode: "arcs"; variant: VariantId }
  | {
      readonly mode: "arcPlay";
      arc: ArcId;
      variant: VariantId;
      /** The campaign arc only: absent is standard. */
      difficulty?: DifficultyId;
      /** A given seed (Replay); absent, the run's own. */
      seed?: number;
      /** Arc 1 only: play this part now. Absent, the arc opens with its intro card. */
      part?: TutorialPart;
      /** Arc 2 only: the intro card has been seen (Begin, or a restart). Absent, the arc opens with it. */
      introSeen?: boolean;
    }
  | {
      readonly mode: "arcIntro";
      arc: ArcId;
      variant: VariantId;
      seed?: number;
      difficulty?: DifficultyId;
    }
  | { readonly mode: "continue" }
  /** The skin skirmish on its own (a debug start); the fields are what `parseSkin` reads. */
  | ({ readonly mode: "skin" } & SkinStart)
  /** The week-end skin skirmish, played for the run in progress. */
  | { readonly mode: "skinWeek"; readonly run: Run }
  | { readonly mode: "arcComplete"; arc: ArcId; variant: VariantId };

export type Mode = "campaign" | "life" | "battle" | "skin";

/**
 * No `mode` starts the campaign; `?mode=life`, `?mode=battle` and `?mode=skin` are standalone
 * debug entries.
 */
export function parseMode(params: URLSearchParams): Mode {
  const m = params.get("mode");
  return m === "life" || m === "battle" || m === "skin" ? m : "campaign";
}
