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
}

const WORDS: Record<EventId, { title: string; text: string }> = {
  examReview: {
    title: "Exam review",
    text: "Day 3 morning is taken up by exam review. Plan around it.",
  },
  stomachBug: {
    title: "Stomach bug",
    text: "A stomach bug on day 2: you start that day with 1 less energy, and the day's routine is shaky unless you rest that morning.",
  },
  familyDinner: {
    title: "Family dinner",
    text: "Day 1 evening is a family dinner. Plan around it.",
  },
  busyNight: {
    title: "Busy night at home",
    text: "Day 2 evening is hectic at home, and the usual pill reminder may get missed unless you keep the evening quiet.",
  },
};

export function eventDef(id: EventId): EventDef {
  return { id, ...WORDS[id], ...PARAMS.life.events[id] };
}

/**
 * The week's event: a pure function of seed and week, so consecutive weeks never repeat and no
 * dice are read or moved.
 */
export function eventFor(seed: number, week: number): EventId {
  const mix = Math.imul(seed ^ PARAMS.campaign.eventSalt, 0x9e3779b1) >>> 0;
  return EVENT_IDS[(mix + week - 1) % EVENT_IDS.length];
}
