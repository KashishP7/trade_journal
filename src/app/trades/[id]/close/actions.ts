"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTradeResult } from "@/lib/calculations";
import { closeInputSchema } from "@/lib/closeInput";
import { getBrokenRulesAfterClose, getCloseResult } from "@/lib/closeTrade";
import { getSupabase } from "@/lib/supabase";
import { getSavedTrade } from "@/lib/tradeStore";

export type CloseTradeResult = { ok: false; message: string; errors?: string[] };

/**
 * Closes an open trade. Entry, SL, TP and lot come from the database, and pips, R, P&L,
 * result and broken rules are all recalculated here. The update only matches a trade that is
 * still open, so a trade can't be closed twice. Success redirects home; failure returns a message.
 */
export async function closeTrade(input: unknown): Promise<CloseTradeResult> {
  const parsed = closeInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Some fields need fixing before this trade can be closed.",
      errors: [...new Set(parsed.error.issues.map((issue) => issue.message))],
    };
  }
  const close = parsed.data;

  try {
    const trade = await getSavedTrade(close.tradeId);
    if (!trade) return { ok: false, message: "This trade no longer exists." };
    if (trade.status !== "open") return { ok: false, message: "This trade is already closed." };

    // R always uses the original SL saved with the trade.
    const result = getTradeResult({
      direction: trade.direction,
      entry: trade.entry,
      stopLoss: trade.stopLoss,
      exit: close.closePrice,
      lot: trade.lot,
      partialPrice: close.partialPrice,
    });

    const { data, error } = await getSupabase()
      .from("trades")
      .update({
        status: "closed",
        closed_at: new Date().toISOString(),
        exit_price: close.closePrice,
        result: getCloseResult({
          entry: trade.entry,
          stopLoss: trade.stopLoss,
          takeProfit: trade.takeProfit,
          closePrice: close.closePrice,
        }),
        partial_taken: close.tookPartial,
        partial_price: close.partialPrice,
        result_pips: result.pips,
        result_r: result.r,
        pnl_usd: result.pnlUsd,
        grade: close.grade,
        lesson: close.lesson,
        kept_stop: !close.widenedStop,
        broken_rules: getBrokenRulesAfterClose(trade.brokenRules, close.widenedStop),
      })
      .eq("id", trade.id)
      .eq("status", "open") // never close a trade twice, even if two saves race
      .select("id");
    if (error) return { ok: false, message: `Couldn't close the trade: ${error.message}` };
    if (!data || data.length === 0) return { ok: false, message: "This trade is already closed." };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't reach the database." };
  }

  revalidatePath("/");
  redirect("/"); // outside try/catch: redirect works by throwing
}
