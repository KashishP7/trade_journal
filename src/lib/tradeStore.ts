import "server-only";
import type { Direction } from "./calculations";
import { getSupabase } from "./supabase";

/** The saved plan of one trade, as the close page and close action need it. */
export type SavedTrade = {
  id: string;
  status: "open" | "closed";
  direction: Direction;
  entry: number;
  stopLoss: number; // the original SL: never changed after logging
  takeProfit: number;
  lot: number;
  setup: string | null;
  openedAt: string;
  brokenRules: string[];
};

/** Loads one trade by id, or null if there's no such trade. Throws on database errors. Read-only. */
export async function getSavedTrade(id: string): Promise<SavedTrade | null> {
  const { data, error } = await getSupabase()
    .from("trades")
    .select("id, status, direction, entry, stop_loss, take_profit, lot, setup, opened_at, broken_rules")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Couldn't load the trade: ${error.message}`);
  if (!data) return null;
  return {
    id: data.id,
    status: data.status,
    direction: data.direction,
    // numeric columns can arrive as strings
    entry: Number(data.entry),
    stopLoss: Number(data.stop_loss),
    takeProfit: Number(data.take_profit),
    lot: Number(data.lot),
    setup: data.setup,
    openedAt: data.opened_at,
    brokenRules: data.broken_rules ?? [],
  };
}
