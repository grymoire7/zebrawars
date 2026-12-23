import type { SwarmId } from "./types";

/** "A", "A and B", "A, B and C". */
export const joinNames = (names: readonly string[]): string =>
  names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * The one name a player sees for a swarm: s1 is "Swarm 1", the number key that picks it. Ids
 * never reach player-facing text (src/app/playerIds.test.ts). It lives under src/sim because the
 * reasons an order is refused need it too, like germNames.
 */
export const swarmName = (id: SwarmId): string =>
  `Swarm ${id.replace(/^s/, "")}`;
