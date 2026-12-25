import { describe, expect, it } from "vitest";
import { risk } from "../config/trading";
import { getBrokenRules, manualRuleIds } from "./rules";

const allTicked = { tickedRuleIds: manualRuleIds, lot: risk.normalLot };

describe("getBrokenRules", () => {
  it("returns nothing for a clean trade", () => {
    expect(getBrokenRules({ ...allTicked, slPips: 20 })).toEqual([]);
  });

  it("sl_limit: a warning (28 pips) is not broken", () => {
    expect(getBrokenRules({ ...allTicked, slPips: 28 })).toEqual([]);
  });

  it("sl_limit: 30.1 pips is broken", () => {
    expect(getBrokenRules({ ...allTicked, slPips: 30.1 })).toEqual(["sl_limit"]);
  });

  it("normal_size: normal lot is fine, above it is broken", () => {
    expect(getBrokenRules({ ...allTicked, slPips: 20, lot: risk.normalLot })).toEqual([]);
    expect(getBrokenRules({ ...allTicked, slPips: 20, lot: risk.normalLot + 0.01 })).toEqual(["normal_size"]);
  });

  it("every manual rule breaks when not ticked", () => {
    expect(getBrokenRules({ slPips: 20, lot: risk.normalLot, tickedRuleIds: [] })).toEqual(manualRuleIds);
  });

  it("only the unticked manual rules break", () => {
    const [first, ...rest] = manualRuleIds;
    expect(getBrokenRules({ slPips: 20, lot: risk.normalLot, tickedRuleIds: rest })).toEqual([first]);
  });

  it("lists auto and manual breaks together", () => {
    const broken = getBrokenRules({ slPips: 31, lot: risk.normalLot * 2, tickedRuleIds: [] });
    expect(broken).toEqual(["sl_limit", "normal_size", ...manualRuleIds]);
  });
});
