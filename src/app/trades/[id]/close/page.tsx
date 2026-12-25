import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getTradePlan } from "@/lib/calculations";
import { formatLot, formatPrice } from "@/lib/format";
import { getSavedTrade, type SavedTrade } from "@/lib/tradeStore";
import { card, primaryButton } from "../../../ui";
import CloseForm from "./CloseForm";

export const metadata: Metadata = { title: "Close trade · Gold Journal" };

export default async function CloseTradePage(props: PageProps<"/trades/[id]/close">) {
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();

  let trade: SavedTrade | null;
  try {
    trade = await getSavedTrade(id);
  } catch (e) {
    return (
      <main>
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Close trade</h1>
        <div role="alert" className={`${card} border-loss/40 p-6`}>
          <p className="font-semibold text-loss">Couldn&apos;t load this trade</p>
          <p className="mt-1 font-mono text-sm break-words text-muted">
            {e instanceof Error ? e.message : "Unknown error"}
          </p>
        </div>
      </main>
    );
  }
  if (!trade) notFound();

  const summary = (
    <p className="mb-6 font-mono text-sm text-muted tabular-nums">
      {trade.direction === "long" ? "Long" : "Short"} · {formatLot(trade.lot)} lot · Entry {formatPrice(trade.entry)} ·
      SL {formatPrice(trade.stopLoss)} · TP {formatPrice(trade.takeProfit)}
    </p>
  );

  if (trade.status !== "open") {
    return (
      <main>
        <h1 className="mb-2 text-2xl font-semibold tracking-tight">Close trade</h1>
        {summary}
        <div className={`${card} flex flex-col items-start gap-4 p-6`}>
          <p className="font-semibold">This trade is already closed.</p>
          <Link href="/" className={`${primaryButton} h-11 text-sm`}>
            Back to trades
          </Link>
        </div>
      </main>
    );
  }

  // The 1R price, to prefill the partial
  const { partialPrice } = getTradePlan(trade);

  return (
    <main>
      <h1 className="mb-2 text-2xl font-semibold tracking-tight">Close trade</h1>
      {summary}
      <CloseForm
        trade={{
          id: trade.id,
          direction: trade.direction,
          entry: trade.entry,
          stopLoss: trade.stopLoss,
          takeProfit: trade.takeProfit,
          lot: trade.lot,
          oneRPrice: partialPrice,
        }}
      />
    </main>
  );
}
