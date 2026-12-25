import { describe, expect, it } from "vitest";
import { getSession, getSessionLabel } from "./session";

describe("getSession", () => {
  it("uses New York winter time (EST)", () => {
    expect(getSession(new Date("2026-01-15T07:59Z"))).toBe("asia");
    expect(getSession(new Date("2026-01-15T08:00Z"))).toBe("london");
    expect(getSession(new Date("2026-01-15T13:00Z"))).toBe("new_york");
    expect(getSession(new Date("2026-01-15T22:00Z"))).toBe("asia");
  });

  it("uses New York summer time (EDT)", () => {
    expect(getSession(new Date("2026-07-15T07:00Z"))).toBe("london");
  });

  it("throws on an invalid date", () => {
    expect(() => getSession(new Date("not a date"))).toThrow();
  });
});

describe("getSessionLabel", () => {
  it("returns the label from config", () => {
    expect(getSessionLabel("new_york")).toBe("New York");
  });
});
