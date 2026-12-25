import { describe, expect, it } from "vitest";
import { risk } from "../config/trading";
import { getBrokenRules, getRuleLabel, manualRuleIds } from "./rules";

const clean = { tickedRuleIds: manualRuleIds, lot: risk.normalLot, slPips: 20, priorTradesToday: 0 };

describe("getBrokenRules", () => {
  it("returns nothing for a clean trade", () => {
    expect(getBrokenRules(clean)).toEqual([]);
  });

  it("sl_limit: a warning (28 pips) is not broken", () => {
    expect(getBrokenRules({ ...clean, slPips: 28 })).toEqual([]);
  });

  it("sl_limit: 30.1 pips is broken", () => {
    expect(getBrokenRules({ ...clean, slPips: 30.1 })).toEqual(["sl_limit"]);
  });

  it("normal_size: normal lot is fine, above it is broken", () => {
    expect(getBrokenRules({ ...clean, lot: risk.normalLot })).toEqual([]);
    expect(getBrokenRules({ ...clean, lot: risk.normalLot + 0.01 })).toEqual(["normal_size"]);
  });

  it("max_trades: 0 or 1 prior trades (same open time included) is fine, 2 is broken", () => {
    expect(getBrokenRules({ ...clean, priorTradesToday: 0 })).toEqual([]);
    expect(getBrokenRules({ ...clean, priorTradesToday: 1 })).toEqual([]);
    expect(getBrokenRules({ ...clean, priorTradesToday: 2 })).toEqual(["max_trades"]);
    expect(getBrokenRules({ ...clean, priorTradesToday: 3 })).toEqual(["max_trades"]);
  });

  it("every manual rule breaks when not ticked", () => {
    expect(getBrokenRules({ ...clean, tickedRuleIds: [] })).toEqual(manualRuleIds);
  });

  it("only the unticked manual rules break", () => {
    const [first, ...rest] = manualRuleIds;
    expect(getBrokenRules({ ...clean, tickedRuleIds: rest })).toEqual([first]);
  });

  it("lists auto and manual breaks together, in config order", () => {
    const broken = getBrokenRules({ slPips: 31, lot: risk.normalLot * 2, priorTradesToday: 2, tickedRuleIds: [] });
    expect(broken).toEqual(["sl_limit", "normal_size", "max_trades", ...manualRuleIds]);
  });
});

describe("rules config", () => {
  it("has the 9 rules in order", () => {
    expect(manualRuleIds).toEqual([
      "with_direction",
      "level_marked",
      "valid_entry",
      "stop_placement",
      "not_chasing",
      "focused",
    ]);
  });

  it("builds the max trades label from the number", () => {
    expect(getRuleLabel("max_trades")).toBe(`Max ${risk.maxTradesPerDay} trades a day`);
  });

  it("falls back to the id for old rule ids", () => {
    expect(getRuleLabel("choch_two_closes")).toBe("choch_two_closes");
  });
});
