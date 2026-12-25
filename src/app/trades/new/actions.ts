"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { instrument } from "@/config/trading";
import { getTradePlan } from "@/lib/calculations";
import { getBrokenRules } from "@/lib/rules";
import { getSession } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";
import { tradeInputSchema } from "@/lib/tradeInput";
import { countPriorTradesToday } from "@/lib/tradesToday";

export type CreateTradeResult = { ok: false; message: string; errors?: string[] };
export type PriorTradesResult = { ok: true; count: number } | { ok: false };

/**
 * Saves a new trade. Everything derived (session, SL pips, trades that day, broken rules) is
 * recalculated here from the raw inputs, so nothing the browser claims about them is trusted.
 * On success it redirects home; on failure it returns a message and the form keeps its values.
 */
export async function createTrade(input: unknown): Promise<CreateTradeResult> {
  const parsed = tradeInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Some fields need fixing before this trade can be saved.",
      errors: [...new Set(parsed.error.issues.map((issue) => issue.message))],
    };
  }
  const trade = parsed.data;

  let slPips: number;
  try {
    // Throws a clear message if SL or TP is on the wrong side of entry.
    slPips = getTradePlan(trade).slPips;
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "SL or TP is on the wrong side of entry." };
  }

  const openedAt = new Date(trade.openedAt);

  try {
    const priorTradesToday = await countPriorTradesToday(openedAt);
    const brokenRules = getBrokenRules({
      slPips,
      lot: trade.lot,
      priorTradesToday,
      tickedRuleIds: trade.tickedRuleIds,
    });

    const { error } = await getSupabase()
      .from("trades")
      .insert({
        symbol: instrument.symbol,
        direction: trade.direction,
        opened_at: openedAt.toISOString(),
        session: getSession(openedAt),
        entry: trade.entry,
        stop_loss: trade.stopLoss,
        take_profit: trade.takeProfit,
        lot: trade.lot,
        setup: trade.setup,
        setup_note: trade.setupNote,
        entry_type: trade.entryType,
        emotion_before: trade.emotion,
        broken_rules: brokenRules,
        notes: trade.notes,
      });
    if (error) return { ok: false, message: `Couldn't save the trade: ${error.message}` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Couldn't reach the database." };
  }

  revalidatePath("/");
  redirect("/"); // outside try/catch: redirect works by throwing
}

/** Live preview for the form: saved trades opened at or before this time on the same journal day. Read-only. */
export async function getPriorTradesToday(openedAtIso: unknown): Promise<PriorTradesResult> {
  const parsed = z.iso.datetime().safeParse(openedAtIso);
  if (!parsed.success) return { ok: false };
  try {
    return { ok: true, count: await countPriorTradesToday(new Date(parsed.data)) };
  } catch {
    return { ok: false };
  }
}
