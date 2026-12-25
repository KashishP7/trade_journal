import Link from "next/link";
import { connection } from "next/server";
import { emotions, setups } from "@/config/trading";
import { getTradePlan, type Direction } from "@/lib/calculations";
import { formatLot, formatPips, formatPrice, formatRr } from "@/lib/format";
import { getSessionLabel } from "@/lib/session";
import { getSupabase } from "@/lib/supabase";
import LocalTime from "./LocalTime";
import { brokenBadge, card, neutralBadge, primaryButton, validBadge } from "./ui";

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
};

type TradeView = TradeRow & { slPips: number | null; rr: number | null };

async function loadTrades(): Promise<{ ok: true; trades: TradeView[] } | { ok: false; message: string }> {
  try {
    const { data, error } = await getSupabase()
      .from("trades")
      .select("id, opened_at, direction, entry, stop_loss, take_profit, lot, session, setup, emotion_before, is_valid, status")
      .order("opened_at", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) return { ok: false, message: error.message };

    const trades = (data ?? []).map((raw) => {
      // numeric columns can arrive as strings
      const row: TradeRow = {
        ...(raw as TradeRow),
        entry: Number(raw.entry),
        stop_loss: Number(raw.stop_loss),
        take_profit: Number(raw.take_profit),
        lot: Number(raw.lot),
      };
      try {
        const plan = getTradePlan({
          direction: row.direction,
          entry: row.entry,
          stopLoss: row.stop_loss,
          takeProfit: row.take_profit,
          lot: row.lot,
        });
        return { ...row, slPips: plan.slPips, rr: plan.rr };
      } catch {
        return { ...row, slPips: null, rr: null };
      }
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
const num = (v: number | null, f: (n: number) => string) => (v === null ? "—" : f(v));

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
          <TradesTable trades={result.trades} />
          <TradeCards trades={result.trades} />
        </>
      )}
    </main>
  );
}

function StatusBadges({ trade }: { trade: TradeView }) {
  return (
    <>
      <span className={trade.is_valid ? validBadge : brokenBadge}>{trade.is_valid ? "Valid" : "Rule broken"}</span>
      <span className={neutralBadge}>{trade.status === "open" ? "Open" : "Closed"}</span>
    </>
  );
}

function TradesTable({ trades }: { trades: TradeView[] }) {
  const th = "px-4 py-3 text-left text-xs font-medium text-muted whitespace-nowrap";
  const thNum = `${th} text-right`;
  const td = "px-4 py-4 whitespace-nowrap";
  const tdNum = `${td} text-right font-mono tabular-nums`;
  return (
    <div className={`${card} hidden overflow-x-auto md:block`}>
      <table className="w-full text-sm">
        <thead className="border-b border-line">
          <tr>
            <th className={th}>Date</th>
            <th className={th}>Direction</th>
            <th className={thNum}>Entry</th>
            <th className={thNum}>SL</th>
            <th className={thNum}>TP</th>
            <th className={thNum}>Lot</th>
            <th className={thNum}>SL pips</th>
            <th className={thNum}>RR</th>
            <th className={th}>Session</th>
            <th className={th}>Setup</th>
            <th className={th}>Emotion</th>
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {trades.map((t) => (
            <tr key={t.id} className="transition-colors duration-150 hover:bg-card-hover">
              <td className={`${td} text-muted`}>
                <LocalTime iso={t.opened_at} />
              </td>
              <td className={td}>
                <span className={neutralBadge}>{directionLabel(t.direction)}</span>
              </td>
              <td className={tdNum}>{formatPrice(t.entry)}</td>
              <td className={tdNum}>{formatPrice(t.stop_loss)}</td>
              <td className={tdNum}>{formatPrice(t.take_profit)}</td>
              <td className={tdNum}>{formatLot(t.lot)}</td>
              <td className={tdNum}>{num(t.slPips, formatPips)}</td>
              <td className={tdNum}>{num(t.rr, formatRr)}</td>
              <td className={td}>
                <span className={neutralBadge}>{getSessionLabel(t.session)}</span>
              </td>
              <td className={td}>
                {t.setup ? <span className={neutralBadge}>{setupLabel(t.setup)}</span> : <span className="text-muted">—</span>}
              </td>
              <td className={td}>{emotionLabel(t.emotion_before)}</td>
              <td className={td}>
                <div className="flex gap-1.5">
                  <StatusBadges trade={t} />
                </div>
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
    <ul className="space-y-3 md:hidden">
      {trades.map((t) => (
        <li key={t.id} className={`${card} p-4`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              <span className={neutralBadge}>{directionLabel(t.direction)}</span>
              <span className={neutralBadge}>{getSessionLabel(t.session)}</span>
            </div>
            <p className="shrink-0 text-xs text-muted">
              <LocalTime iso={t.opened_at} />
            </p>
          </div>

          <dl className="mt-4 grid grid-cols-3 gap-3">
            <CardStat label="SL pips" value={num(t.slPips, formatPips)} big />
            <CardStat label="RR" value={num(t.rr, formatRr)} big />
            <CardStat label="Lot" value={formatLot(t.lot)} big />
            <CardStat label="Entry" value={formatPrice(t.entry)} />
            <CardStat label="SL" value={formatPrice(t.stop_loss)} />
            <CardStat label="TP" value={formatPrice(t.take_profit)} />
          </dl>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <p className="text-sm text-muted">
              <span className="text-xs">Setup</span> {setupLabel(t.setup)}
              <span className="mx-2 text-line">·</span>
              <span className="text-xs">Emotion</span> {emotionLabel(t.emotion_before)}
            </p>
            <div className="flex gap-1.5">
              <StatusBadges trade={t} />
            </div>
          </div>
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
