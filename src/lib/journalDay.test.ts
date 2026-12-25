import { describe, expect, it } from "vitest";
import { countEarlierSameDay, getJournalDay } from "./journalDay";

describe("getJournalDay", () => {
  it("uses Toronto winter time (EST)", () => {
    expect(getJournalDay(new Date("2026-01-15T04:59Z"))).toBe("2026-01-14");
    expect(getJournalDay(new Date("2026-01-15T05:00Z"))).toBe("2026-01-15");
  });

  it("uses Toronto summer time (EDT)", () => {
    expect(getJournalDay(new Date("2026-07-15T03:59Z"))).toBe("2026-07-14");
    expect(getJournalDay(new Date("2026-07-15T04:00Z"))).toBe("2026-07-15");
  });
});

describe("countEarlierSameDay", () => {
  const openedAt = new Date("2026-01-15T15:00Z"); // 10:00 Toronto

  it("counts only earlier trades on the same Toronto day", () => {
    const others = [
      "2026-01-15T04:59Z", // Jan 14 in Toronto: other day
      "2026-01-15T05:00Z", // Jan 15, earlier: counts
      new Date("2026-01-15T14:59Z"), // Jan 15, earlier: counts
      "2026-01-15T15:00Z", // same moment: not earlier
      "2026-01-15T16:00Z", // later: doesn't count
    ];
    expect(countEarlierSameDay(openedAt, others)).toBe(2);
  });

  it("returns 0 with no other trades", () => {
    expect(countEarlierSameDay(openedAt, [])).toBe(0);
  });
});
