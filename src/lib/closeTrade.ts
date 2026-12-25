// Pure helpers for closing a trade. All P&L math is in calculations.ts (getTradeResult).

import { instrument, risk } from "../config/trading";

export type CloseResult = "tp" | "sl" | "breakeven" | "manual";

export const STOP_WIDENED_RULE_ID = "stop_widened";

/** Compare prices at the instrument's quote precision, so 3644 and 3644.000001 are the same price. */
function samePrice(a: number, b: number): boolean {
  const factor = 10 ** instrument.priceDecimals;
  return Math.round(a * factor) === Math.round(b * factor);
}

/** "tp" if the close price is my TP, "sl" if it's my SL, "breakeven" if it's my entry, otherwise "manual". */
export function getCloseResult({
  entry,
  stopLoss,
  takeProfit,
  closePrice,
}: {
  entry: number;
  stopLoss: number;
  takeProfit: number;
  closePrice: number;
}): CloseResult {
  if (samePrice(closePrice, takeProfit)) return "tp";
  if (samePrice(closePrice, stopLoss)) return "sl";
  if (samePrice(closePrice, entry)) return "breakeven";
  return "manual";
}

/** How the lot splits when a partial is taken (partialFraction from config). Display only. */
export function getPartialLots(lot: number): { partialLot: number; restLot: number } {
  const partialLot = lot * risk.partialFraction;
  return { partialLot, restLot: lot - partialLot };
}

/** The trade's broken rules after closing: widening the stop adds stop_widened (once). */
export function getBrokenRulesAfterClose(existing: readonly string[], widenedStop: boolean): string[] {
  if (!widenedStop || existing.includes(STOP_WIDENED_RULE_ID)) return [...existing];
  return [...existing, STOP_WIDENED_RULE_ID];
}
