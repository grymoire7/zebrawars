/**
 * Leaky: catalase-negative, leaves peroxide a CGD cell can use, so engulfing kills it.
 * Sealed: catalase-positive, engulfing only contains it.
 */
export type Wall = "leaky" | "sealed";

/**
 * Growth shape drives the silhouette. It is kept separate from `wall` on purpose:
 * Staph aureus, Serratia and Burkholderia are sealed bacteria, so "round" must not mean "killable".
 */
export type GermShape = "bacterium" | "mold";

export interface GermKindDef {
  readonly wall: Wall;
  readonly shape: GermShape;
  readonly canSpore: boolean;
  /** Drawn as a straight rod instead of a round cluster, so a kind differs from staph by shape. */
  readonly look?: "rod";
}

export const GERM_KINDS = {
  strep: {
    wall: "leaky",
    shape: "bacterium",
    canSpore: false,
  },
  aspergillus: {
    wall: "sealed",
    shape: "mold",
    canSpore: true,
  },
  // A sealed bacterium: round like strep, but with the shell rim, so engulfing only contains it.
  staph: {
    wall: "sealed",
    shape: "bacterium",
    canSpore: false,
  },
  // A rod-shaped sealed bacterium, found in soil and muddy water; plays like staph.
  burkholderia: {
    wall: "sealed",
    shape: "bacterium",
    canSpore: false,
    look: "rod",
  },
} as const satisfies Record<string, GermKindDef>;

export type GermKindId = keyof typeof GERM_KINDS;

/** Every germ kind. */
export const GERM_KIND_IDS = Object.keys(GERM_KINDS) as GermKindId[];

export function isGermKindId(kind: string): kind is GermKindId {
  return Object.hasOwn(GERM_KINDS, kind);
}

export function germKind(kind: GermKindId): GermKindDef {
  return GERM_KINDS[kind];
}

export function wallOf(p: { readonly kind: GermKindId }): Wall {
  return GERM_KINDS[p.kind].wall;
}
