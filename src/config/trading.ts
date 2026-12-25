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
} as const;

// "auto"   = the app checks it from the numbers
// "manual" = I tick it honestly
export const rules = [
  { id: "sl_limit", label: "SL is within my pip limit", check: "auto" },
  { id: "normal_size", label: "Lot is not above my normal size", check: "auto" },
  { id: "not_1m_only", label: "Setup is not based only on 1M structure", check: "manual" },
  { id: "choch_two_closes", label: "If I used a CHOCH, two candles closed beyond the level", check: "manual" },
  { id: "valid_entry", label: "Confirmation candle, or direct entry with confluence and a small SL", check: "manual" },
  { id: "focused", label: "Not driving, not at work", check: "manual" },
] as const;

export type RuleId = (typeof rules)[number]["id"];

export const entryTypes = [
  { id: "confirmation_1m", label: "1M confirmation" },
  { id: "confirmation_5m", label: "5M confirmation" },
  { id: "direct", label: "Direct entry" },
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
