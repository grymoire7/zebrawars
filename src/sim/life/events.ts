import { PARAMS } from "../params";
import type { EventId } from "./types";

export type { EventId };

/** The deck, in draw order. */
export const EVENT_IDS: readonly EventId[] = [
  "examReview",
  "stomachBug",
  "familyDinner",
  "busyNight",
];

export interface EventDef {
  readonly id: EventId;
  readonly title: string;
  readonly text: string;
  /** Slots the event takes (day 0-based, slot 0 = day, 1 = evening). */
  readonly blocks: readonly { day: number; slot: number }[];
  /** A change to that day's starting energy. */
  readonly energy: { day: number; delta: number } | null;
  /** That day's pills slip with `chance` unless slot `restSlot` is a rest. */
  readonly slip: { day: number; chance: number; restSlot: number } | null;
  /** The day log's line when the event slips the pills; null for an event that cannot. */
  readonly slipLine: string | null;
}

const WORDS: Record<
  EventId,
  { title: string; text: string; slipLine: string | null }
> = {
  examReview: {
    title: "Exam review",
    text: "Day 3 daytime is taken up by exam review. Plan around it.",
    slipLine: null,
  },
  stomachBug: {
    title: "Stomach bug",
    text: "A stomach bug on day 2: you start that day with 1 less energy, and the day's routine is shaky unless you rest in the daytime.",
    slipLine: "The stomach bug made the day shaky, and the pills slipped.",
  },
  familyDinner: {
    title: "Family dinner",
    text: "Day 1 evening is a family dinner. Plan around it.",
    slipLine: null,
  },
  busyNight: {
    title: "Busy night at home",
    text: "Day 2 evening is hectic at home, and the usual pill reminder may get missed unless you keep the evening quiet.",
    slipLine: "It was a hectic day, and the pills slipped.",
  },
};

// PARAMS is constant, so each definition is built once.
const EVENT_DEFS = new Map<EventId, EventDef>();

export function eventDef(id: EventId): EventDef {
  let def = EVENT_DEFS.get(id);
  if (!def) {
    def = { id, ...WORDS[id], ...PARAMS.life.events[id] };
    EVENT_DEFS.set(id, def);
  }
  return def;
}

/**
 * The week's event: a pure function of seed and week, so consecutive weeks never repeat and no
 * dice are read or moved.
 */
export function eventFor(seed: number, week: number): EventId {
  const mix = Math.imul(seed ^ PARAMS.campaign.eventSalt, 0x9e3779b1) >>> 0;
  return EVENT_IDS[(mix + week - 1) % EVENT_IDS.length];
}
