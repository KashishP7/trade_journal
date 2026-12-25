// Every rule and instrument number lives here.
// Supporting another trader later = a different version of this file.

export const instrument = {
  symbol: "XAUUSD",
  pipSize: 0.1, // 1 pip = 0.10 price move
  contractSize: 100, // 1.00 lot = 100 oz, so $ = price move x lot x 100
  priceDecimals: 2,
} as const;

export const risk = {
  normalLot: 0.1,
  maxSlPips: 25, // above this: warning
  absoluteMaxSlPips: 30, // above this: rule broken
  partialAtR: 1,
  partialFraction: 0.5,
  tiltLossLimit: 2, // losses in one day before the tilt guard kicks in
  maxTradesPerDay: 2,
} as const;

// My trading day runs on Toronto time (daylight saving handled by the time zone).
export const journalTimeZone = "America/Toronto";

// "auto"   = the app checks it from the numbers
// "manual" = I tick it honestly
export const rules = [
  { id: "sl_limit", label: "SL is within my pip limit", check: "auto" },
  { id: "normal_size", label: "Lot is not above my normal size", check: "auto" },
  { id: "max_trades", label: `Max ${risk.maxTradesPerDay} trades a day`, check: "auto" },
  { id: "with_direction", label: "With the 1H/15M direction, not mid-range", check: "manual" },
  { id: "level_marked", label: "Level was marked before the session", check: "manual" },
  { id: "valid_entry", label: "Confirmation candle closed, or direct entry with confluence and a small SL", check: "manual" },
  { id: "stop_placement", label: "Stop is beyond the wick or structure", check: "manual" },
  {
    id: "not_chasing",
    label: "Not chasing: no breakout candle, late entry, or re-entry right after a stop-out",
    check: "manual",
  },
  {
    id: "focused",
    label: "Focused: not driving, no news candle. At work only on a break with SL and TP set",
    check: "manual",
  },
] as const;

export type RuleId = (typeof rules)[number]["id"];

// Rules checked when I close a trade. A broken one is added to the trade's broken rules.
export const closeRules = [
  { id: "stop_widened", label: "Kept my original stop (didn't widen it)" },
] as const;

// Execution grade when closing: how well I followed my plan, not whether it made money.
export const grades = ["A", "B", "C", "D"] as const;

export const setups = [
  { id: "sbr_rbs", label: "SBR/RBS" },
  { id: "qml", label: "QML" },
  { id: "double_top_bottom", label: "Double top/bottom" },
  { id: "tjl", label: "TJL1/TJL2" },
  { id: "other", label: "Other" },
] as const;

export const emotions = [
  { id: "calm", label: "Calm" },
  { id: "confident", label: "Confident" },
  { id: "fomo", label: "FOMO" },
  { id: "revenge", label: "Revenge" },
  { id: "bored", label: "Bored" },
  { id: "one_more", label: "One more" },
] as const;

// Hours are New York time, so daylight saving is handled for us.
// A session runs from its start hour until the next one begins.
export const sessions = {
  timeZone: "America/New_York",
  starts: [
    { id: "london", label: "London", hour: 3 },
    { id: "new_york", label: "New York", hour: 8 },
    { id: "asia", label: "Asia", hour: 17 },
  ],
} as const;
