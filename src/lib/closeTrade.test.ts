import { describe, expect, it } from "vitest";
import { closeInputSchema, type CloseInput } from "./closeInput";
import { getBrokenRulesAfterClose, getCloseResult, getPartialLots } from "./closeTrade";
import { getRuleLabel } from "./rules";

describe("getCloseResult", () => {
  const trade = { entry: 3640, stopLoss: 3638, takeProfit: 3644 };

  it("tp, sl, breakeven or manual from the close price", () => {
    expect(getCloseResult({ ...trade, closePrice: 3644 })).toBe("tp");
    expect(getCloseResult({ ...trade, closePrice: 3638 })).toBe("sl");
    expect(getCloseResult({ ...trade, closePrice: 3640 })).toBe("breakeven");
    expect(getCloseResult({ ...trade, closePrice: 3642.3 })).toBe("manual");
    expect(getCloseResult({ ...trade, closePrice: 3644.01 })).toBe("manual");
  });

  it("ignores float noise below the quote precision", () => {
    expect(getCloseResult({ ...trade, closePrice: 3644.0000001 })).toBe("tp");
  });
});

describe("getPartialLots", () => {
  it("splits 0.10 into 0.05 + 0.05", () => {
    const { partialLot, restLot } = getPartialLots(0.1);
    expect(partialLot).toBeCloseTo(0.05, 10);
    expect(restLot).toBeCloseTo(0.05, 10);
  });
});

describe("getBrokenRulesAfterClose", () => {
  it("adds stop_widened only when the stop was widened, once", () => {
    expect(getBrokenRulesAfterClose([], false)).toEqual([]);
    expect(getBrokenRulesAfterClose(["focused"], true)).toEqual(["focused", "stop_widened"]);
    expect(getBrokenRulesAfterClose(["stop_widened"], true)).toEqual(["stop_widened"]);
  });

  it("stop_widened has a readable label from config", () => {
    expect(getRuleLabel("stop_widened")).not.toBe("stop_widened");
  });
});

describe("closeInputSchema", () => {
  const valid: CloseInput = {
    tradeId: "3f2b8c1e-4d5a-4b6c-9e7f-1a2b3c4d5e6f",
    closePrice: 3644,
    tookPartial: false,
    partialPrice: null,
    widenedStop: false,
    grade: "A",
    lesson: "",
  };

  it("accepts a close and turns a blank lesson into null", () => {
    expect(closeInputSchema.parse(valid)).toMatchObject({ lesson: null, partialPrice: null });
  });

  it("requires a grade A-D", () => {
    expect(closeInputSchema.safeParse({ ...valid, grade: undefined }).success).toBe(false);
    expect(closeInputSchema.safeParse({ ...valid, grade: "E" }).success).toBe(false);
  });

  it("requires a partial price only when a partial was taken", () => {
    expect(closeInputSchema.safeParse({ ...valid, tookPartial: true }).success).toBe(false);
    expect(closeInputSchema.parse({ ...valid, tookPartial: true, partialPrice: 3642 }).partialPrice).toBe(3642);
    expect(closeInputSchema.parse({ ...valid, tookPartial: false, partialPrice: 3642 }).partialPrice).toBeNull();
  });

  it("rejects bad prices and ids, ignores browser-sent results", () => {
    expect(closeInputSchema.safeParse({ ...valid, closePrice: 0 }).success).toBe(false);
    expect(closeInputSchema.safeParse({ ...valid, closePrice: 3644.123 }).success).toBe(false);
    expect(closeInputSchema.safeParse({ ...valid, tradeId: "abc" }).success).toBe(false);
    const parsed = closeInputSchema.parse({ ...valid, pnlUsd: 9999, entry: 1, result: "tp" });
    expect(parsed).not.toHaveProperty("pnlUsd");
    expect(parsed).not.toHaveProperty("entry");
    expect(parsed).not.toHaveProperty("result");
  });
});
