// Which trading session a moment belongs to, from the session start hours in config.
// Hours are read in New York time through Intl, so daylight saving is handled for us.

import { sessions } from "../config/trading";

export type SessionId = (typeof sessions.starts)[number]["id"];

const hourInSessionZone = new Intl.DateTimeFormat("en-US", {
  timeZone: sessions.timeZone,
  hour: "numeric",
  hourCycle: "h23",
});

// Earliest start first, so we can walk forward through the day.
const startsByHour = [...sessions.starts].sort((a, b) => a.hour - b.hour);

/** Session id for a moment. A session runs from its start hour until the next one begins. */
export function getSession(date: Date): SessionId {
  if (Number.isNaN(date.getTime())) throw new Error("getSession needs a valid date");

  const hourPart = hourInSessionZone.formatToParts(date).find((part) => part.type === "hour");
  const hour = Number(hourPart?.value);

  // Before the first start of the day we're still in the last session of the previous day.
  let current = startsByHour[startsByHour.length - 1];
  for (const start of startsByHour) {
    if (start.hour <= hour) current = start;
  }
  return current.id;
}

export function getSessionLabel(id: string): string {
  return sessions.starts.find((s) => s.id === id)?.label ?? id;
}
