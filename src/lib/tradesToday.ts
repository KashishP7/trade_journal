import "server-only";
import { countPriorSameDay, SAME_DAY_LOOKBACK_MS } from "./journalDay";
import { getSupabase } from "./supabase";

/** Number of saved trades opened at or before `openedAt` on the same journal day. Read-only. */
export async function countPriorTradesToday(openedAt: Date): Promise<number> {
  const { data, error } = await getSupabase()
    .from("trades")
    .select("opened_at")
    .gte("opened_at", new Date(openedAt.getTime() - SAME_DAY_LOOKBACK_MS).toISOString())
    .lte("opened_at", openedAt.toISOString());
  if (error) throw new Error(`Couldn't count today's trades: ${error.message}`);
  return countPriorSameDay(
    openedAt,
    (data ?? []).map((row) => row.opened_at as string),
  );
}
