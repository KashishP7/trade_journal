import { describe, expect, it } from "vitest";
import { tradeInputSchema, type TradeInput } from "./tradeInput";

const valid: TradeInput = {
  direction: "long",
  entry: 3630,
  stopLoss: 3627.5,
  takeProfit: 3640,
  lot: 0.1,
  openedAt: "2026-01-15T13:00:00.000Z",
  setup: "qml",
  setupNote: "15M level, swept the low first",
  entryType: "5M engulfing",
  emotion: "calm",
  tickedRuleIds: ["focused", "focused"],
  notes: "Clean retest",
};

describe("tradeInputSchema", () => {
  it("accepts a full valid trade and dedupes ticks", () => {
    const parsed = tradeInputSchema.parse(valid);
    expect(parsed.tickedRuleIds).toEqual(["focused"]);
    expect(parsed).toMatchObject({
      setup: "qml",
      setupNote: "15M level, swept the low first",
      entryType: "5M engulfing",
      emotion: "calm",
      notes: "Clean retest",
    });
  });

  it("requires a setup from the config", () => {
    expect(tradeInputSchema.safeParse({ ...valid, setup: undefined }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, setup: "" }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, setup: "choch" }).success).toBe(false);
  });

  it("turns empty, blank, missing or null optional fields into null", () => {
    const blank = tradeInputSchema.parse({ ...valid, setupNote: "   ", entryType: "", emotion: null, notes: "  " });
    expect(blank).toMatchObject({ setupNote: null, entryType: null, emotion: null, notes: null });

    const { setupNote, entryType, emotion, notes, ...withoutOptional } = valid;
    void [setupNote, entryType, emotion, notes];
    const missing = tradeInputSchema.parse(withoutOptional);
    expect(missing).toMatchObject({ setupNote: null, entryType: null, emotion: null, notes: null });
  });

  it("trims optional text and limits its length", () => {
    expect(tradeInputSchema.parse({ ...valid, entryType: "  5M engulfing  " }).entryType).toBe("5M engulfing");
    expect(tradeInputSchema.safeParse({ ...valid, setupNote: "x".repeat(121) }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, entryType: "x".repeat(121) }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, notes: "x".repeat(2001) }).success).toBe(false);
  });

  it("rejects unknown emotions and auto or old rule ids sent as ticks", () => {
    expect(tradeInputSchema.safeParse({ ...valid, emotion: "happy" }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, tickedRuleIds: ["sl_limit"] }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, tickedRuleIds: ["max_trades"] }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, tickedRuleIds: ["choch_two_closes"] }).success).toBe(false);
  });

  it("rejects bad numbers and dates", () => {
    expect(tradeInputSchema.safeParse({ ...valid, lot: 0 }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, lot: 0.123 }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, entry: Number.NaN }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, entry: 3630.123 }).success).toBe(false);
    expect(tradeInputSchema.safeParse({ ...valid, openedAt: "yesterday" }).success).toBe(false);
  });

  it("ignores extra fields like a browser-sent session, rule result or trade count", () => {
    const parsed = tradeInputSchema.parse({ ...valid, session: "asia", brokenRules: [], earlierTradesToday: 0 });
    expect(parsed).not.toHaveProperty("session");
    expect(parsed).not.toHaveProperty("brokenRules");
    expect(parsed).not.toHaveProperty("earlierTradesToday");
  });
});
