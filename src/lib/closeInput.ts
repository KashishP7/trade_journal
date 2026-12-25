// What the close form sends to the server, checked with zod. Empty optional fields become null.

import { z } from "zod";
import { grades } from "../config/trading";
import { optionalText, price, SHORT_TEXT_MAX_LENGTH } from "./tradeInput";

/** What the close form sends. Entry, SL, TP and lot are never taken from here: the server loads them. */
export const closeInputSchema = z
  .object({
    tradeId: z.uuid({ error: "Unknown trade" }),
    closePrice: price("Close price"),
    tookPartial: z.boolean(),
    partialPrice: price("Partial price").nullish(),
    widenedStop: z.boolean(),
    grade: z.enum(grades, { error: "Pick an execution grade" }),
    lesson: optionalText("Lesson", SHORT_TEXT_MAX_LENGTH),
  })
  .superRefine((v, ctx) => {
    if (v.tookPartial && (v.partialPrice === null || v.partialPrice === undefined)) {
      ctx.addIssue({ code: "custom", path: ["partialPrice"], message: "Enter the partial price" });
    }
  })
  .transform((v) => ({ ...v, partialPrice: v.tookPartial ? (v.partialPrice ?? null) : null }));

export type CloseInput = z.input<typeof closeInputSchema>;
