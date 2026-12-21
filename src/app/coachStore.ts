// The coach's memory across sessions (#108): the seen marks and the player's on/off switch, kept in
// localStorage under one versioned key. Like best scores, every storage access is wrapped, so a
// missing, blocked, full or throwing storage behaves as "nothing seen, coach on", and the session
// keeps its seen marks in memory.

import {
  COACH_CATALOGUE,
  START_COACH,
  type CoachMarkId,
  type CoachState,
} from "./coachModel";
import type { CoachSession } from "./screen";

export const COACH_KEY = "zebrawars.coach";
const FORMAT = 1;

/** The two pieces of storage this module uses; a fake can stand in for tests. */
export interface CoachStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** What is stored: the marks seen for good, and the switch. */
export interface SavedCoach {
  readonly seen: readonly CoachMarkId[];
  readonly on: boolean;
}

/** Nothing seen, coach on: the model's own start. */
const FRESH: SavedCoach = { seen: START_COACH.seen, on: START_COACH.on };

const KNOWN = new Set<string>(COACH_CATALOGUE.map((m) => m.id));

/** The browser's storage, looked up on use because even reading the property can throw. */
function browserStorage(): CoachStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The stored coach; fresh when storage is missing, throws or holds something malformed. */
export function loadCoach(
  storage: CoachStorage | null = browserStorage(),
): SavedCoach {
  try {
    const raw = storage?.getItem(COACH_KEY);
    if (!raw) return FRESH;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return FRESH;
    const d = data as { v?: unknown; seen?: unknown; on?: unknown };
    if (d.v !== FORMAT || !Array.isArray(d.seen) || typeof d.on !== "boolean")
      return FRESH;
    // A mark renamed or removed since it was seen is dropped.
    const seen = d.seen.filter(
      (id): id is CoachMarkId => typeof id === "string" && KNOWN.has(id),
    );
    return { seen, on: d.on };
  } catch {
    return FRESH;
  }
}

/** Stores the coach. Never throws; false when storage was missing or threw. */
export function saveCoach(
  saved: SavedCoach,
  storage: CoachStorage | null = browserStorage(),
): boolean {
  try {
    if (!storage) return false;
    storage.setItem(
      COACH_KEY,
      JSON.stringify({ v: FORMAT, seen: saved.seen, on: saved.on }),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * The app's one coach state for the page session, started from storage. Only the seen marks and
 * the switch are stored, and only when they change; the rest (which turn a mark showed on, a
 * shelled germ swallowed) lasts the session. When storage fails, the state in memory still holds.
 */
export function createCoachSession(
  storage: CoachStorage | null = browserStorage(),
): CoachSession {
  const saved = loadCoach(storage);
  let state: CoachState = { ...START_COACH, seen: saved.seen, on: saved.on };
  return {
    get: () => state,
    set(next) {
      const prev = state;
      state = next;
      if (
        prev.on !== next.on ||
        prev.seen.length !== next.seen.length ||
        prev.seen.some((id, i) => next.seen[i] !== id)
      )
        saveCoach({ seen: next.seen, on: next.on }, storage);
    },
  };
}
