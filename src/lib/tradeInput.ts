// What the "log trade" form sends to the server, checked with zod.
// Only raw inputs: session, SL check, trades that day and broken rules are always worked out on the server.
// Empty optional fields become null.

import { z } from "zod";
import { emotions, instrument, setups } from "../config/trading";
import { manualRuleIds, type ManualRuleId } from "./rules";

type SetupId = (typeof setups)[number]["id"];
type EmotionId = (typeof emotions)[number]["id"];

// The database stores lot as numeric(6, 2).
const LOT_DECIMALS = 2;
const LOT_MAX = 9999.99;
const NOTES_MAX_LENGTH = 2000;
export const SHORT_TEXT_MAX_LENGTH = 120; // one-line fields: setup note, entry type, lesson

function hasAtMostDecimals(value: number, decimals: number): boolean {
  const scaled = value * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
}

/** Optional text: trimmed, and empty / missing / null all become null. */
export const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} can be at most ${max} characters`)
    .nullish()
    .transform((v) => (v ? v : null));

export const price = (label: string) =>
  z
    .number({ error: `${label} must be a number` })
    .positive(`${label} must be greater than 0`)
    .refine((v) => hasAtMostDecimals(v, instrument.priceDecimals), {
      error: `${label} can have at most ${instrument.priceDecimals} decimals`,
    });

export const tradeInputSchema = z.object({
  direction: z.enum(["long", "short"], { error: "Pick Long or Short" }),
  entry: price("Entry"),
  stopLoss: price("Stop loss"),
  takeProfit: price("Take profit"),
  lot: z
    .number({ error: "Lot must be a number" })
    .positive("Lot must be greater than 0")
    .max(LOT_MAX, "Lot is too large")
    .refine((v) => hasAtMostDecimals(v, LOT_DECIMALS), { error: `Lot can have at most ${LOT_DECIMALS} decimals` }),
  openedAt: z.iso.datetime({ error: "Time opened is not a valid date" }),
  setup: z.enum(setups.map((x) => x.id) as [SetupId, ...SetupId[]], { error: "Pick a setup" }),
  setupNote: optionalText("Setup note", SHORT_TEXT_MAX_LENGTH),
  entryType: optionalText("Entry type", SHORT_TEXT_MAX_LENGTH),
  emotion: z
    .enum(emotions.map((e) => e.id) as [EmotionId, ...EmotionId[]], { error: "Pick an emotion from the list" })
    .nullish()
    .transform((v) => v ?? null),
  tickedRuleIds: z
    .array(z.enum(manualRuleIds as [ManualRuleId, ...ManualRuleId[]]))
    .max(manualRuleIds.length)
    .transform((ids) => [...new Set(ids)]),
  notes: optionalText("Notes", NOTES_MAX_LENGTH),
});

export type TradeInput = z.input<typeof tradeInputSchema>;
export type ParsedTradeInput = z.output<typeof tradeInputSchema>;
