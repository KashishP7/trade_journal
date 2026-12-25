// My trading day, in the journal time zone from config (daylight saving safe via Intl).

import { journalTimeZone } from "../config/trading";

const dayParts = new Intl.DateTimeFormat("en-US", {
  timeZone: journalTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "YYYY-MM-DD" of the journal day this moment falls on. */
export function getJournalDay(date: Date): string {
  if (Number.isNaN(date.getTime())) throw new Error("getJournalDay needs a valid date");
  const parts = Object.fromEntries(dayParts.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** A day is at most 25 hours (DST fall-back), so this window always covers everything before it on the same day. */
export const SAME_DAY_LOOKBACK_MS = 25 * 60 * 60 * 1000;

/**
 * How many already-saved trades were opened on the same journal day at or before `openedAt`.
 * A trade saved with the exact same open time counts too.
 */
export function countPriorSameDay(openedAt: Date, otherOpenedAts: readonly (Date | string)[]): number {
  const day = getJournalDay(openedAt);
  return otherOpenedAts.filter((other) => {
    const d = new Date(other);
    return d.getTime() <= openedAt.getTime() && getJournalDay(d) === day;
  }).length;
}
