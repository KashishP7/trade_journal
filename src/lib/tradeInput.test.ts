import { describe, expect, it } from "vitest";
import { tradeInputSchema, type TradeInput } from "./tradeInput";

const valid: TradeInput = {
  direction: "long",
  entry: 3630,
  stopLoss: 3627.5,
  takeProfit: 3640,
  lot: 0.1,
  openedAt: "2026-01-15T13:00:00.000Z",
  entryType: "direct",
  emotion: "calm",
  tickedRuleIds: ["focused", "focused"],
  notes: "  ",
};

describe("tradeInputSchema", () => {
  it("accepts a valid trade, dedupes ticks and turns blank notes into null", () => {
    const parsed = tradeInputSchema.parse(valid);
    expect(parsed.tickedRuleIds).toEqual(["focused"]);
    expect(parsed.notes).toBeNull();
  });

  it("rejects unknown ids and auto rule ids sent as ticks", () => {
    expect(tradeInputSchema.safeParse({ ...valid, emotion: "happy" }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, entryType: "guess" }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, tickedRuleIds: ["sl_limit"] }).success).toBe(false);
  });

  it("rejects bad numbers and dates", () => {
    expect(tradeInputSchema.safeParse({ ...valid, lot: 0 }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, lot: 0.123 }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, entry: Number.NaN }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, entry: 3630.123 }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, openedAt: "yesterday" }).success).toBe(false);
  });

  it("ignores extra fields like a browser-sent session or rule result", () => {
    const parsed = tradeInputSchema.parse({ ...valid, session: "asia", brokenRules: [] });
    expect(parsed).not.toHaveProperty("session");
    expect(parsed).not.toHaveProperty("brokenRules");
  });
});
