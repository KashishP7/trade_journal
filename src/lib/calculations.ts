// Pure trade math for the journal. No UI, no database.
// Every instrument and risk number comes from src/config/trading.ts.

import { instrument, risk } from "../config/trading";

export type Direction = "long" | "short";
export type SlStatus = "ok" | "warning" | "broken";

export type TradePlanInput = {
  direction: Direction;
  entry: number;
  stopLoss: number;
  takeProfit: number;
  lot: number;
};

export type TradePlan = {
  slPips: number;
  tpPips: number;
  rr: number;
  riskUsd: number;
  rewardUsd: number;
  partialPrice: number;
};

export type TradeResultInput = {
  direction: Direction;
  entry: number;
  stopLoss: number;
  exit: number;
  lot: number;
  partialPrice?: number | null;
};

/** All values are signed: negative means a loss. */
export type TradeResult = {
  pips: number;
  r: number;
  pnlUsd: number;
};

// ---------- internal helpers (unrounded) ----------

/** Rounds to `decimals`, symmetric around zero, clears float noise, never returns -0. */
function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const scaled = Number((Math.abs(value) * factor).toPrecision(12));
  const result = (Math.sign(value) * Math.round(scaled)) / factor;
  return result === 0 ? 0 : result;
}

// Pips, R and dollars are reported to 2 decimals (not an instrument setting, so not in config).
const OUTPUT_DECIMALS = 2;

function roundOut(value: number): number {
  return round(value, OUTPUT_DECIMALS);
}

/** +1 for long, -1 for short. */
function sign(direction: Direction): 1 | -1 {
  return direction === "long" ? 1 : -1;
}

/** Price move in the trade's favour (negative = against). */
function favourableMove(direction: Direction, entry: number, price: number): number {
  return (price - entry) * sign(direction);
}

function rawPnl(direction: Direction, entry: number, exit: number, lot: number): number {
  return favourableMove(direction, entry, exit) * lot * instrument.contractSize;
}

function assertFinite(values: Record<string, number>): void {
  for (const [name, value] of Object.entries(values)) {
    if (!Number.isFinite(value)) {
      throw new Error(`${name} must be a finite number, got ${value}`);
    }
  }
}

function assertDirection(direction: Direction): void {
  if (direction !== "long" && direction !== "short") {
    throw new Error(`direction must be "long" or "short", got "${direction}"`);
  }
}

function assertLot(lot: number): void {
  if (lot <= 0) throw new Error(`lot must be greater than 0, got ${lot}`);
}

/** Throws if the stop loss is not on the losing side of entry. */
function assertStopLossSide(direction: Direction, entry: number, stopLoss: number): void {
  if (favourableMove(direction, entry, stopLoss) >= 0) {
    const expected = direction === "long" ? "below" : "above";
    throw new Error(
      `Stop loss ${stopLoss} is on the wrong side of entry ${entry}: for a ${direction} it must be ${expected} entry.`,
    );
  }
}

// ---------- public API ----------

/** Distance between two prices in pips, always positive. */
export function getPips(priceA: number, priceB: number): number {
  assertFinite({ priceA, priceB });
  return roundOut(Math.abs(priceA - priceB) / instrument.pipSize);
}

/** Profit or loss in dollars. Long = (exit - entry) x lot x contractSize; short is the reverse. */
export function getPnl(direction: Direction, entry: number, exit: number, lot: number): number {
  assertDirection(direction);
  assertFinite({ entry, exit, lot });
  assertLot(lot);
  return roundOut(rawPnl(direction, entry, exit, lot));
}

/** "ok" up to maxSlPips, "warning" up to absoluteMaxSlPips, "broken" above that. */
export function checkSl(slPips: number): SlStatus {
  assertFinite({ slPips });
  // Compare at output precision so float noise (25.0000001) doesn't flip the status.
  const pips = roundOut(Math.abs(slPips));
  if (pips <= risk.maxSlPips) return "ok";
  if (pips <= risk.absoluteMaxSlPips) return "warning";
  return "broken";
}

/** Planned numbers for a trade before it is taken. */
export function getTradePlan({ direction, entry, stopLoss, takeProfit, lot }: TradePlanInput): TradePlan {
  assertDirection(direction);
  assertFinite({ entry, stopLoss, takeProfit, lot });
  assertLot(lot);
  assertStopLossSide(direction, entry, stopLoss);
  if (favourableMove(direction, entry, takeProfit) <= 0) {
    const expected = direction === "long" ? "above" : "below";
    throw new Error(
      `Take profit ${takeProfit} is on the wrong side of entry ${entry}: for a ${direction} it must be ${expected} entry.`,
    );
  }

  const slDistance = Math.abs(entry - stopLoss);
  const tpDistance = Math.abs(takeProfit - entry);

  return {
    slPips: roundOut(slDistance / instrument.pipSize),
    tpPips: roundOut(tpDistance / instrument.pipSize),
    rr: roundOut(tpDistance / slDistance),
    riskUsd: roundOut(slDistance * lot * instrument.contractSize),
    rewardUsd: roundOut(tpDistance * lot * instrument.contractSize),
    partialPrice: round(entry + sign(direction) * slDistance * risk.partialAtR, instrument.priceDecimals),
  };
}

/**
 * Actual result of a closed trade.
 * No partialPrice (undefined or null): the whole position closes at exit.
 * With partialPrice: partialFraction closes there, the rest at exit, and the result is combined.
 */
export function getTradeResult({
  direction,
  entry,
  stopLoss,
  exit,
  lot,
  partialPrice,
}: TradeResultInput): TradeResult {
  assertDirection(direction);
  assertFinite({ entry, stopLoss, exit, lot });
  assertLot(lot);
  assertStopLossSide(direction, entry, stopLoss);

  const legs: { price: number; fraction: number }[] =
    partialPrice === undefined || partialPrice === null
      ? [{ price: exit, fraction: 1 }]
      : [
          { price: partialPrice, fraction: risk.partialFraction },
          { price: exit, fraction: 1 - risk.partialFraction },
        ];
  if (legs.length === 2) assertFinite({ partialPrice: legs[0].price });

  const slDistance = Math.abs(entry - stopLoss);
  let move = 0; // position-weighted price move
  let pnl = 0;
  for (const leg of legs) {
    move += favourableMove(direction, entry, leg.price) * leg.fraction;
    pnl += rawPnl(direction, entry, leg.price, lot * leg.fraction);
  }

  return {
    pips: roundOut(move / instrument.pipSize),
    r: roundOut(move / slDistance),
    pnlUsd: roundOut(pnl),
  };
}

export type Outcome = "profit" | "loss" | "breakeven";

/** Profit, loss or breakeven from a result's dollar P&L (as returned by getTradeResult). */
export function getOutcome(pnlUsd: number): Outcome {
  assertFinite({ pnlUsd });
  const rounded = roundOut(pnlUsd);
  if (rounded > 0) return "profit";
  if (rounded < 0) return "loss";
  return "breakeven";
}

/** Total P&L and R across closed trades. */
export function getTotals(results: readonly { pnlUsd: number; r: number }[]): { pnlUsd: number; r: number } {
  let pnl = 0;
  let r = 0;
  for (const result of results) {
    assertFinite({ pnlUsd: result.pnlUsd, r: result.r });
    pnl += result.pnlUsd;
    r += result.r;
  }
  return { pnlUsd: roundOut(pnl), r: roundOut(r) };
}
