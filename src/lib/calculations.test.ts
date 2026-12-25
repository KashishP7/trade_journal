import { describe, expect, it } from "vitest";
import { checkSl, getOutcome, getPips, getPnl, getTotals, getTradePlan, getTradeResult } from "./calculations";

describe("getPips", () => {
  it("returns distance in pips", () => {
    expect(getPips(3630, 3640)).toBe(100);
    expect(getPips(3630, 3632.3)).toBe(23);
  });

  it("is always positive", () => {
    expect(getPips(3640, 3630)).toBe(100);
    expect(Object.is(getPips(3630, 3630), 0)).toBe(true);
  });
});

describe("getPnl", () => {
  it("long 0.1 lot, 3630 to 3640 is +$100", () => {
    expect(getPnl("long", 3630, 3640, 0.1)).toBe(100);
  });

  it("short with the same prices is -$100", () => {
    expect(getPnl("short", 3630, 3640, 0.1)).toBe(-100);
  });

  it("never returns -0", () => {
    expect(Object.is(getPnl("short", 3630, 3630, 0.1), 0)).toBe(true);
  });
});

describe("checkSl", () => {
  it("classifies SL size against the limits", () => {
    expect(checkSl(25)).toBe("ok");
    expect(checkSl(25.1)).toBe("warning");
    expect(checkSl(30)).toBe("warning");
    expect(checkSl(30.1)).toBe("broken");
  });
});

describe("getTradePlan", () => {
  const longTrade = { direction: "long", entry: 3630, stopLoss: 3627.5, takeProfit: 3640, lot: 0.1 } as const;

  it("long 3630, SL 3627.5, TP 3640, 0.1 lot", () => {
    expect(getTradePlan(longTrade)).toEqual({
      slPips: 25,
      tpPips: 100,
      rr: 4,
      riskUsd: 25,
      rewardUsd: 100,
      partialPrice: 3632.5,
    });
  });

  it("puts a short's partial price below entry", () => {
    const plan = getTradePlan({ direction: "short", entry: 3630, stopLoss: 3632, takeProfit: 3620, lot: 0.1 });
    expect(plan.partialPrice).toBe(3628);
    expect(plan.rr).toBe(5);
  });

  it("throws when SL is on the wrong side of entry", () => {
    expect(() => getTradePlan({ ...longTrade, stopLoss: 3631 })).toThrow(/Stop loss .* wrong side/);
    expect(() => getTradePlan({ ...longTrade, stopLoss: 3630 })).toThrow(/Stop loss .* wrong side/);
    expect(() =>
      getTradePlan({ direction: "short", entry: 3630, stopLoss: 3628, takeProfit: 3620, lot: 0.1 }),
    ).toThrow(/Stop loss .* wrong side/);
  });

  it("throws when TP is on the wrong side of entry", () => {
    expect(() => getTradePlan({ ...longTrade, takeProfit: 3625 })).toThrow(/Take profit .* wrong side/);
    expect(() =>
      getTradePlan({ direction: "short", entry: 3630, stopLoss: 3632, takeProfit: 3640, lot: 0.1 }),
    ).toThrow(/Take profit .* wrong side/);
  });
});

describe("getTradeResult", () => {
  const trade = { direction: "long", entry: 3630, stopLoss: 3627.5, lot: 0.1 } as const;

  it("no partial, exit 3640: 100 pips, 4R, $100", () => {
    expect(getTradeResult({ ...trade, exit: 3640 })).toEqual({ pips: 100, r: 4, pnlUsd: 100 });
  });

  it("no partial, exit 3627.5: -25 pips, -1R, -$25", () => {
    expect(getTradeResult({ ...trade, exit: 3627.5 })).toEqual({ pips: -25, r: -1, pnlUsd: -25 });
  });

  it("treats a null partialPrice as no partial", () => {
    expect(getTradeResult({ ...trade, exit: 3640, partialPrice: null })).toEqual({ pips: 100, r: 4, pnlUsd: 100 });
  });

  it("partial at 3632.5, exit 3640: 62.5 pips, 2.5R, $62.50", () => {
    expect(getTradeResult({ ...trade, exit: 3640, partialPrice: 3632.5 })).toEqual({
      pips: 62.5,
      r: 2.5,
      pnlUsd: 62.5,
    });
  });

  it("partial at 3632.5, exit 3627.5: 0 pips, 0R, $0 (and no -0)", () => {
    const result = getTradeResult({ ...trade, exit: 3627.5, partialPrice: 3632.5 });
    expect(result).toEqual({ pips: 0, r: 0, pnlUsd: 0 });
    expect(Object.is(result.pips, 0)).toBe(true);
    expect(Object.is(result.r, 0)).toBe(true);
    expect(Object.is(result.pnlUsd, 0)).toBe(true);
  });

  it("uses the real partial price, not exactly 1R", () => {
    // partial at 3633 (30 pips), rest at 3640 (100 pips): 65 pips, 2.6R, $65
    expect(getTradeResult({ ...trade, exit: 3640, partialPrice: 3633 })).toEqual({ pips: 65, r: 2.6, pnlUsd: 65 });
  });

  it("short 3630, SL 3632, 0.1 lot, exit 3625, no partial: 50 pips, 2.5R, $50", () => {
    expect(
      getTradeResult({ direction: "short", entry: 3630, stopLoss: 3632, exit: 3625, lot: 0.1 }),
    ).toEqual({ pips: 50, r: 2.5, pnlUsd: 50 });
  });

  it("throws when SL is on the wrong side of entry", () => {
    expect(() => getTradeResult({ ...trade, stopLoss: 3635, exit: 3640 })).toThrow(/Stop loss .* wrong side/);
  });
});

describe("closing a trade: getTradeResult + getOutcome", () => {
  const long = { direction: "long", entry: 3640, stopLoss: 3638, lot: 0.1 } as const;

  function close(input: Parameters<typeof getTradeResult>[0]) {
    const result = getTradeResult(input);
    return { ...result, outcome: getOutcome(result.pnlUsd) };
  }

  it("long 3640, SL 3638, close 3644: 40 pips, 2R, $40, profit", () => {
    expect(close({ ...long, exit: 3644 })).toEqual({ pips: 40, r: 2, pnlUsd: 40, outcome: "profit" });
  });

  it("close 3638: -20 pips, -1R, -$20, loss", () => {
    expect(close({ ...long, exit: 3638 })).toEqual({ pips: -20, r: -1, pnlUsd: -20, outcome: "loss" });
  });

  it("close 3640: 0 pips, 0R, $0, breakeven", () => {
    const result = close({ ...long, exit: 3640 });
    expect(result).toEqual({ pips: 0, r: 0, pnlUsd: 0, outcome: "breakeven" });
    expect(Object.is(result.pnlUsd, 0)).toBe(true);
  });

  it("partial 3642, close 3644: 30 pips, 1.5R, $30, profit", () => {
    expect(close({ ...long, exit: 3644, partialPrice: 3642 })).toEqual({
      pips: 30,
      r: 1.5,
      pnlUsd: 30,
      outcome: "profit",
    });
  });

  it("partial 3642, close 3638: 0 pips, 0R, $0, breakeven", () => {
    expect(close({ ...long, exit: 3638, partialPrice: 3642 })).toEqual({
      pips: 0,
      r: 0,
      pnlUsd: 0,
      outcome: "breakeven",
    });
  });

  it("short 3630, SL 3632, close 3628.50: 15 pips, 0.75R, $15, profit", () => {
    expect(close({ direction: "short", entry: 3630, stopLoss: 3632, lot: 0.1, exit: 3628.5 })).toEqual({
      pips: 15,
      r: 0.75,
      pnlUsd: 15,
      outcome: "profit",
    });
  });
});

describe("getOutcome", () => {
  it("ignores float noise below a cent", () => {
    expect(getOutcome(0.004)).toBe("breakeven");
    expect(getOutcome(-0.004)).toBe("breakeven");
    expect(getOutcome(0.01)).toBe("profit");
    expect(getOutcome(-0.01)).toBe("loss");
  });
});

describe("getTotals", () => {
  it("sums P&L and R, rounded, never -0", () => {
    expect(getTotals([])).toEqual({ pnlUsd: 0, r: 0 });
    expect(getTotals([{ pnlUsd: 40, r: 2 }, { pnlUsd: -20, r: -1 }, { pnlUsd: 0.1, r: 0.2 }])).toEqual({
      pnlUsd: 20.1,
      r: 1.2,
    });
    const flat = getTotals([{ pnlUsd: 20, r: 1 }, { pnlUsd: -20, r: -1 }]);
    expect(Object.is(flat.pnlUsd, 0) && Object.is(flat.r, 0)).toBe(true);
  });
});
