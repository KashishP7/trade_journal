// What the "log trade" form sends to the server, checked with zod.
// Only raw inputs: session, SL check and broken rules are always worked out on the server.

import { z } from "zod";
import { emotions, entryTypes, instrument } from "../config/trading";
import { manualRuleIds, type ManualRuleId } from "./rules";

type EntryTypeId = (typeof entryTypes)[number]["id"];
type EmotionId = (typeof emotions)[number]["id"];

// The database stores lot as numeric(6, 2).
const LOT_DECIMALS = 2;
const LOT_MAX = 9999.99;
const NOTES_MAX_LENGTH = 2000;

function hasAtMostDecimals(value: number, decimals: number): boolean {
  const scaled = value * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
}

const price = (label: string) =>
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
  entryType: z.enum(entryTypes.map((e) => e.id) as [EntryTypeId, ...EntryTypeId[]], {
    error: "Pick an entry type",
  }),
  emotion: z.enum(emotions.map((e) => e.id) as [EmotionId, ...EmotionId[]], { error: "Pick an emotion" }),
  tickedRuleIds: z
    .array(z.enum(manualRuleIds as [ManualRuleId, ...ManualRuleId[]]))
    .max(manualRuleIds.length)
    .transform((ids) => [...new Set(ids)]),
  notes: z
    .string()
    .trim()
    .max(NOTES_MAX_LENGTH, `Notes can be at most ${NOTES_MAX_LENGTH} characters`)
    .optional()
    .transform((v) => (v ? v : null)),
});

export type TradeInput = z.input<typeof tradeInputSchema>;
export type ParsedTradeInput = z.output<typeof tradeInputSchema>;
