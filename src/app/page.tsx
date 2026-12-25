import Link from "next/link";
import { connection } from "next/server";
import { emotions, setups } from "@/config/trading";
import { getOutcome, getTotals, getTradePlan, type Direction, type Outcome } from "@/lib/calculations";
import {
  formatLot,
  formatPips,
  formatPrice,
  formatRr,
  formatSignedR,
  formatSignedUsd,
  formatSignedUsdShort,
} from "@/lib/format";
import { getSessionLabel } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";
import LocalTime from "./LocalTime";
import { brokenBadge, card, neutralBadge, primaryButton, secondaryButton, validBadge } from "./ui";

type TradeRow = {
  id: string;
  opened_at: string;
  direction: Direction;
  entry: number;
  stop_loss: number;
  take_profit: number;
  lot: number;
  session: string;
  setup: string | null; // null on trades logged before setups existed
  emotion_before: string | null;
  is_valid: boolean;
  status: "open" | "closed";
  pnl_usd: number | null;
  result_r: number | null;
  grade: string | null;
  partial_taken: boolean;
};

type Plan = { slPips: number; rr: number; riskUsd: number; rewardUsd: number };
type Closed = { pnlUsd: number; r: number; outcome: Outcome };
type TradeView = TradeRow & { plan: Plan | null; closed: Closed | null };

const toNumber = (v: unknown) => (v === null || v === undefined ? null : Number(v));

async function loadTrades(): Promise<{ ok: true; trades: TradeView[] } | { ok: false; message: string }> {
  try {
    const { data, error } = await getSupabase()
      .from("trades")
      .select(
        "id, opened_at, direction, entry, stop_loss, take_profit, lot, session, setup, emotion_before, " +
          "is_valid, status, pnl_usd, result_r, grade, partial_taken",
      )
      .order("opened_at", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) return { ok: false, message: error.message };

    const trades = ((data ?? []) as unknown as TradeRow[]).map((raw): TradeView => {
      // numeric columns can arrive as strings
      const row: TradeRow = {
        ...raw,
        entry: Number(raw.entry),
        stop_loss: Number(raw.stop_loss),
        take_profit: Number(raw.take_profit),
        lot: Number(raw.lot),
        pnl_usd: toNumber(raw.pnl_usd),
        result_r: toNumber(raw.result_r),
      };

      let plan: Plan | null = null;
      try {
        plan = getTradePlan({
          direction: row.direction,
          entry: row.entry,
          stopLoss: row.stop_loss,
          takeProfit: row.take_profit,
          lot: row.lot,
        });
      } catch {
        // shown as dashes
      }

      const closed =
        row.status === "closed" && row.pnl_usd !== null && row.result_r !== null
          ? { pnlUsd: row.pnl_usd, r: row.result_r, outcome: getOutcome(row.pnl_usd) }
          : null;

      return { ...row, plan, closed };
    });
    return { ok: true, trades };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "Unknown error" };
  }
}

// Missing values show a dash; ids no longer in config show as saved.
const emotionLabel = (id: string | null) => (id ? (emotions.find((e) => e.id === id)?.label ?? id) : "—");
const setupLabel = (id: string | null) => (id ? (setups.find((x) => x.id === id)?.label ?? id) : "—");
const directionLabel = (d: Direction) => (d === "long" ? "Long" : "Short");
const num = (v: number | null | undefined, f: (n: number) => string) =>
  v === null || v === undefined ? "—" : f(v);

const outcomeText: Record<Outcome, string> = { profit: "Profit", loss: "Loss", breakeven: "Breakeven" };
const outcomeColor: Record<Outcome, string> = { profit: "text-profit", loss: "text-loss", breakeven: "text-fg" };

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
          <TradesTable trades={result.trades} />
          <TradeCards trades={result.trades} />
        </>
      )}
    </main>
  );
}

function Totals({ trades }: { trades: TradeView[] }) {
  const closed = trades.flatMap((t) => (t.closed ? [t.closed] : []));
  const totals = getTotals(closed);
  const pnlColor = outcomeColor[getOutcome(totals.pnlUsd)];
  const rColor = totals.r > 0 ? "text-profit" : totals.r < 0 ? "text-loss" : "text-fg";
  return (
    <div className={`${card} mb-4 flex flex-wrap items-end gap-x-10 gap-y-4 p-5`}>
      <div>
        <p className="text-xs text-muted">Total P&amp;L</p>
        <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${pnlColor}`}>
          {formatSignedUsd(totals.pnlUsd)}
        </p>
      </div>
      <div>
        <p className="text-xs text-muted">Total R</p>
        <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${rColor}`}>{formatSignedR(totals.r)}</p>
      </div>
      <p className="text-sm text-muted">
        {closed.length} closed {closed.length === 1 ? "trade" : "trades"}
      </p>
    </div>
  );
}

function RulesBadge({ trade }: { trade: TradeView }) {
  return (
    <span className={trade.is_valid ? validBadge : brokenBadge}>{trade.is_valid ? "Valid" : "Rule broken"}</span>
  );
}

function CloseButton({ id }: { id: string }) {
  return (
    <Link href={`/trades/${id}/close`} className={`${secondaryButton} h-8`}>
      Close
    </Link>
  );
}

/** P&L block: risk/target + Close for open trades, the result for closed ones. */
function PnL({ trade, align = "right" }: { trade: TradeView; align?: "left" | "right" }) {
  const justify = align === "right" ? "justify-end text-right" : "justify-start text-left";
  if (trade.status === "open") {
    return (
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${justify}`}>
        <span className="font-mono text-xs text-muted tabular-nums">
          {trade.plan
            ? `Risk ${formatSignedUsdShort(-trade.plan.riskUsd)} / Target ${formatSignedUsdShort(trade.plan.rewardUsd)}`
            : "—"}
        </span>
        <CloseButton id={trade.id} />
      </div>
    );
  }
  if (!trade.closed) return <span className="text-muted">—</span>;
  const { outcome, pnlUsd, r } = trade.closed;
  return (
    <div className={align === "right" ? "text-right" : "text-left"}>
      <p className={`font-mono font-semibold whitespace-nowrap tabular-nums ${outcomeColor[outcome]}`}>
        {outcomeText[outcome]} {formatSignedUsd(pnlUsd)}
      </p>
      <div className={`mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted ${justify}`}>
        <span className="font-mono tabular-nums">{formatSignedR(r)}</span>
        {trade.grade && <span>· Grade {trade.grade}</span>}
        {trade.partial_taken && <span className={neutralBadge}>Partial</span>}
      </div>
    </div>
  );
}

function TradesTable({ trades }: { trades: TradeView[] }) {
  const th = "px-3 py-3 text-left text-xs font-medium text-muted whitespace-nowrap";
  const thNum = `${th} text-right`;
  const td = "px-3 py-4 align-top";
  const tdNum = `${td} text-right font-mono tabular-nums whitespace-nowrap`;
  const sub = "mt-1 text-xs text-muted";
  return (
    <div className={`${card} hidden lg:block`}>
      <table className="w-full text-sm">
        <thead className="border-b border-line">
          <tr>
            <th className={th}>Date</th>
            <th className={th}>Trade</th>
            <th className={thNum}>Entry</th>
            <th className={thNum}>Lot</th>
            <th className={thNum}>SL pips</th>
            <th className={thNum}>RR</th>
            <th className={th}>Emotion</th>
            <th className={th}>Rules</th>
            <th className={thNum}>P&amp;L</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {trades.map((t) => (
            <tr key={t.id} className="transition-colors duration-150 hover:bg-card-hover">
              <td className={td}>
                <p className="text-muted">
                  <LocalTime iso={t.opened_at} />
                </p>
                <p className={sub}>{getSessionLabel(t.session)}</p>
              </td>
              <td className={td}>
                <span className={neutralBadge}>{directionLabel(t.direction)}</span>
                <p className={sub}>{setupLabel(t.setup)}</p>
              </td>
              <td className={tdNum}>
                <p>{formatPrice(t.entry)}</p>
                <p className={sub}>SL {formatPrice(t.stop_loss)}</p>
                <p className="text-xs text-muted">TP {formatPrice(t.take_profit)}</p>
              </td>
              <td className={tdNum}>{formatLot(t.lot)}</td>
              <td className={tdNum}>{num(t.plan?.slPips, formatPips)}</td>
              <td className={tdNum}>{num(t.plan?.rr, formatRr)}</td>
              <td className={td}>{emotionLabel(t.emotion_before)}</td>
              <td className={td}>
                <RulesBadge trade={t} />
              </td>
              <td className={td}>
                <PnL trade={t} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TradeCards({ trades }: { trades: TradeView[] }) {
  return (
    <ul className="space-y-3 lg:hidden">
      {trades.map((t) => (
        <li key={t.id} className={`${card} p-4`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              <span className={neutralBadge}>{directionLabel(t.direction)}</span>
              <span className={neutralBadge}>{getSessionLabel(t.session)}</span>
              <RulesBadge trade={t} />
            </div>
            <p className="shrink-0 text-xs text-muted">
              <LocalTime iso={t.opened_at} />
            </p>
          </div>

          <div className="mt-4">
            <PnL trade={t} align="left" />
          </div>

          <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4">
            <CardStat label="SL pips" value={num(t.plan?.slPips, formatPips)} big />
            <CardStat label="RR" value={num(t.plan?.rr, formatRr)} big />
            <CardStat label="Lot" value={formatLot(t.lot)} big />
            <CardStat label="Entry" value={formatPrice(t.entry)} />
            <CardStat label="SL" value={formatPrice(t.stop_loss)} />
            <CardStat label="TP" value={formatPrice(t.take_profit)} />
          </dl>

          <p className="mt-4 border-t border-line pt-3 text-sm text-muted">
            <span className="text-xs">Setup</span> {setupLabel(t.setup)}
            <span className="mx-2 text-line">·</span>
            <span className="text-xs">Emotion</span> {emotionLabel(t.emotion_before)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function CardStat({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 font-mono tabular-nums ${big ? "text-lg font-semibold" : "text-sm"}`}>{value}</dd>
    </div>
  );
}
