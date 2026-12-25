import Link from "next/link";
import { connection } from "next/server";
import { emotions, setups } from "@/config/trading";
import { getOutcome, getTotals, getTradePlan, type Direction } from "@/lib/calculations";
import { formatSignedR, formatSignedUsd } from "@/lib/format";
import { getRuleLabel } from "@/lib/rules";
import { getSessionLabel } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";
import TradeList, { type TradeItem } from "./TradeList";
import { card, primaryButton } from "./ui";

type TradeRow = {
  id: string;
  opened_at: string;
  closed_at: string | null;
  direction: Direction;
  entry: number;
  stop_loss: number;
  take_profit: number;
  lot: number;
  exit_price: number | null;
  session: string;
  setup: string | null; // null on trades logged before setups existed
  setup_note: string | null;
  entry_type: string | null;
  emotion_before: string | null;
  notes: string | null;
  broken_rules: string[] | null;
  is_valid: boolean;
  status: "open" | "closed";
  result_pips: number | null;
  result_r: number | null;
  pnl_usd: number | null;
  partial_taken: boolean;
  partial_price: number | null;
  kept_stop: boolean | null; // null on trades closed before this was recorded
  grade: string | null;
  lesson: string | null;
};

const COLUMNS =
  "id, opened_at, closed_at, direction, entry, stop_loss, take_profit, lot, exit_price, session, setup, setup_note, " +
  "entry_type, emotion_before, notes, broken_rules, is_valid, status, result_pips, result_r, pnl_usd, partial_taken, " +
  "partial_price, kept_stop, grade, lesson";

// numeric columns can arrive as strings
const toNumber = (v: unknown) => (v === null || v === undefined ? null : Number(v));

// Ids no longer in config show as saved.
const emotionLabel = (id: string | null) => (id ? (emotions.find((e) => e.id === id)?.label ?? id) : null);
const setupLabel = (id: string | null) => (id ? (setups.find((x) => x.id === id)?.label ?? id) : null);

function toItem(raw: TradeRow): TradeItem {
  const entry = Number(raw.entry);
  const stopLoss = Number(raw.stop_loss);
  const takeProfit = Number(raw.take_profit);
  const lot = Number(raw.lot);
  const pnlUsd = toNumber(raw.pnl_usd);
  const r = toNumber(raw.result_r);

  let plan: TradeItem["plan"] = null;
  try {
    plan = getTradePlan({ direction: raw.direction, entry, stopLoss, takeProfit, lot });
  } catch {
    // shown without plan numbers
  }

  return {
    id: raw.id,
    openedAt: raw.opened_at,
    closedAt: raw.closed_at,
    direction: raw.direction,
    entry,
    stopLoss,
    takeProfit,
    lot,
    exitPrice: toNumber(raw.exit_price),
    session: getSessionLabel(raw.session),
    setup: setupLabel(raw.setup),
    setupNote: raw.setup_note,
    entryType: raw.entry_type,
    emotion: emotionLabel(raw.emotion_before),
    notes: raw.notes,
    isValid: raw.is_valid,
    brokenRules: (raw.broken_rules ?? []).map(getRuleLabel),
    status: raw.status,
    plan,
    closed:
      raw.status === "closed" && pnlUsd !== null && r !== null
        ? {
            pnlUsd,
            r,
            pips: toNumber(raw.result_pips),
            outcome: getOutcome(pnlUsd),
            partialPrice: raw.partial_taken ? toNumber(raw.partial_price) : null,
            keptStop: raw.kept_stop,
            grade: raw.grade,
            lesson: raw.lesson,
          }
        : null,
  };
}

async function loadTrades(): Promise<{ ok: true; trades: TradeItem[] } | { ok: false; message: string }> {
  try {
    const { data, error } = await getSupabase()
      .from("trades")
      .select(COLUMNS)
      .order("opened_at", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) return { ok: false, message: error.message };
    return { ok: true, trades: ((data ?? []) as unknown as TradeRow[]).map(toItem) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Unknown error" };
  }
}

const signColor = (v: number) => (v > 0 ? "text-profit" : v < 0 ? "text-loss" : "text-fg");

export default async function Home() {
  await connection(); // read the database on every request, not at build time
  const result = await loadTrades();

  return (
    <main>
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Trades</h1>
        {result.ok && result.trades.length > 0 && (
          <p className="text-sm text-muted">
            {result.trades.length} {result.trades.length === 1 ? "trade" : "trades"}
          </p>
        )}
      </div>

      {!result.ok ? (
        <div role="alert" className={`${card} border-loss/40 p-6`}>
          <p className="font-semibold text-loss">Couldn&apos;t load your trades</p>
          <p className="mt-1 font-mono text-sm break-words text-muted">{result.message}</p>
          <p className="mt-3 text-sm text-muted">Check your connection and Supabase settings, then reload.</p>
        </div>
      ) : result.trades.length === 0 ? (
        <div className={`${card} flex flex-col items-center px-6 py-16 text-center`}>
          <p className="text-lg font-semibold">No trades yet</p>
          <p className="mt-1 text-sm text-muted">Log your first trade to start the journal.</p>
          <Link href="/trades/new" className={`${primaryButton} mt-6 h-11 text-sm`}>
            Log trade
          </Link>
        </div>
      ) : (
        <>
          <Totals trades={result.trades} />
          <TradeList trades={result.trades} />
        </>
      )}
    </main>
  );
}

function Totals({ trades }: { trades: TradeItem[] }) {
  const closed = trades.flatMap((t) => (t.closed ? [t.closed] : []));
  const totals = getTotals(closed);
  return (
    <div className={`${card} mb-4 flex flex-wrap items-end gap-x-10 gap-y-4 p-5`}>
      <div>
        <p className="text-xs text-muted">Total P&amp;L</p>
        <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${signColor(totals.pnlUsd)}`}>
          {formatSignedUsd(totals.pnlUsd)}
        </p>
      </div>
      <div>
        <p className="text-xs text-muted">Total R</p>
        <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${signColor(totals.r)}`}>
          {formatSignedR(totals.r)}
        </p>
      </div>
      <p className="text-sm text-muted">
        {closed.length} closed {closed.length === 1 ? "trade" : "trades"}
      </p>
    </div>
  );
}
