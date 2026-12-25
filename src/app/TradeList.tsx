"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Direction, Outcome } from "@/lib/calculations";
import {
  formatLot,
  formatPips,
  formatPrice,
  formatRr,
  formatSignedR,
  formatSignedUsd,
  formatSignedUsdShort,
} from "@/lib/format";
import LocalTime from "./LocalTime";
import { brokenBadge, card, neutralBadge, secondaryButton, validBadge } from "./ui";

/** One trade, prepared on the server. Labels are already resolved; missing values are null. */
export type TradeItem = {
  id: string;
  openedAt: string;
  closedAt: string | null;
  direction: Direction;
  entry: number;
  stopLoss: number;
  takeProfit: number;
  lot: number;
  exitPrice: number | null;
  session: string;
  setup: string | null;
  setupNote: string | null;
  entryType: string | null;
  emotion: string | null;
  notes: string | null;
  isValid: boolean;
  brokenRules: string[];
  status: "open" | "closed";
  plan: { slPips: number; rr: number; riskUsd: number; rewardUsd: number } | null;
  closed: {
    pnlUsd: number;
    r: number;
    pips: number | null;
    outcome: Outcome;
    partialPrice: number | null;
    keptStop: boolean | null;
    grade: string | null;
    lesson: string | null;
  } | null;
};

const outcomeText: Record<Outcome, string> = { profit: "Profit", loss: "Loss", breakeven: "Breakeven" };
const outcomeColor: Record<Outcome, string> = { profit: "text-profit", loss: "text-loss", breakeven: "text-fg" };
const directionLabel = (d: Direction) => (d === "long" ? "Long" : "Short");
const signedPips = (v: number) => `${v > 0 ? "+" : ""}${formatPips(v)}`;

// Desktop columns: time · direction · entry · exit · lot · P&L · rules · arrow
const GRID = "lg:grid lg:grid-cols-[minmax(0,1.5fr)_72px_88px_88px_56px_minmax(0,2fr)_112px_20px] lg:gap-4";

export default function TradeList({ trades }: { trades: TradeItem[] }) {
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className={`${card} overflow-hidden`}>
      <div className={`hidden border-b border-line px-4 py-3 text-xs font-medium text-muted ${GRID}`} aria-hidden>
        <span>Open / Close</span>
        <span>Trade</span>
        <span className="text-right">Entry</span>
        <span className="text-right">Exit</span>
        <span className="text-right">Lot</span>
        <span className="text-right">P&amp;L</span>
        <span>Rules</span>
        <span />
      </div>
      <ul className="divide-y divide-line">
        {trades.map((t) => (
          <TradeRow key={t.id} trade={t} expanded={openIds.has(t.id)} onToggle={() => toggle(t.id)} />
        ))}
      </ul>
    </div>
  );
}

function TradeRow({ trade: t, expanded, onToggle }: { trade: TradeItem; expanded: boolean; onToggle: () => void }) {
  const detailsId = `trade-details-${t.id}`;
  const rulesBadge = <span className={t.isValid ? validBadge : brokenBadge}>{t.isValid ? "Valid" : "Rule broken"}</span>;
  const exit = t.exitPrice === null ? "—" : formatPrice(t.exitPrice);

  return (
    <li>
      {/* The whole row is one toggle button laid underneath the content; the Close link sits above it. */}
      <div className="relative transition-colors duration-150 hover:bg-card-hover">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={detailsId}
          aria-label={`${directionLabel(t.direction)} at ${formatPrice(t.entry)}: ${expanded ? "hide" : "show"} details`}
          className="absolute inset-0 h-full w-full cursor-pointer focus-visible:outline-offset-[-2px]"
        />

        <div className={`pointer-events-none relative px-4 py-4 text-sm ${GRID} lg:items-center`}>
          {/* ---- desktop cells ---- */}
          <div className="hidden min-w-0 lg:block">
            <p className="text-muted">
              <LocalTime iso={t.openedAt} />
            </p>
            {t.closedAt && (
              <p className="mt-0.5 text-xs text-muted">
                → <LocalTime iso={t.closedAt} />
              </p>
            )}
          </div>
          <div className="hidden lg:block">
            <span className={neutralBadge}>{directionLabel(t.direction)}</span>
          </div>
          <p className="hidden text-right font-mono tabular-nums lg:block">{formatPrice(t.entry)}</p>
          <p className={`hidden text-right font-mono tabular-nums lg:block ${t.exitPrice === null ? "text-muted" : ""}`}>
            {exit}
          </p>
          <p className="hidden text-right font-mono tabular-nums lg:block">{formatLot(t.lot)}</p>
          <div className="hidden lg:block">
            <PnL trade={t} align="right" />
          </div>
          <div className="hidden lg:block">{rulesBadge}</div>
          <div className="hidden justify-end lg:flex">
            <Arrow expanded={expanded} />
          </div>

          {/* ---- phone / tablet card ---- */}
          <div className="space-y-3 lg:hidden">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className={neutralBadge}>{directionLabel(t.direction)}</span>
                {rulesBadge}
              </div>
              <div className="flex items-center gap-2 text-xs text-muted">
                <LocalTime iso={t.openedAt} />
                <Arrow expanded={expanded} />
              </div>
            </div>
            <p className="font-mono text-sm tabular-nums">
              {formatPrice(t.entry)} <span className="text-muted">→</span>{" "}
              <span className={t.exitPrice === null ? "text-muted" : ""}>{exit}</span>
              <span className="ml-3 text-xs text-muted">Lot</span> {formatLot(t.lot)}
            </p>
            {t.closedAt && (
              <p className="-mt-2 text-xs text-muted">
                Closed <LocalTime iso={t.closedAt} />
              </p>
            )}
            <PnL trade={t} align="left" />
          </div>
        </div>
      </div>

      {expanded && <Details trade={t} id={detailsId} />}
    </li>
  );
}

function Arrow({ expanded }: { expanded: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-block text-base leading-none text-muted transition-transform duration-150 ${expanded ? "rotate-90" : ""}`}
    >
      ›
    </span>
  );
}

/** Open: risk / target and the Close button. Closed: the result. */
function PnL({ trade: t, align }: { trade: TradeItem; align: "left" | "right" }) {
  const justify = align === "right" ? "justify-end text-right" : "justify-start text-left";
  if (t.status === "open") {
    return (
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${justify}`}>
        <span className="font-mono text-xs text-muted tabular-nums">
          {t.plan
            ? `Risk ${formatSignedUsdShort(-t.plan.riskUsd)} / Target ${formatSignedUsdShort(t.plan.rewardUsd)}`
            : "—"}
        </span>
        {/* Above the row button, so clicking it never opens the details */}
        <Link href={`/trades/${t.id}/close`} className={`${secondaryButton} pointer-events-auto relative z-10 h-8`}>
          Close
        </Link>
      </div>
    );
  }
  if (!t.closed) return <p className={`text-muted ${justify}`}>—</p>;
  return (
    <p className={`font-mono font-semibold whitespace-nowrap tabular-nums ${outcomeColor[t.closed.outcome]} ${justify}`}>
      {outcomeText[t.closed.outcome]} {formatSignedUsd(t.closed.pnlUsd)}
    </p>
  );
}

// ---------- details ----------

type Field = { label: string; value: ReactNode | null | undefined; mono?: boolean; wide?: boolean };

function Details({ trade: t, id }: { trade: TradeItem; id: string }) {
  const plan: Field[] = [
    { label: "SL", value: formatPrice(t.stopLoss), mono: true },
    { label: "TP", value: formatPrice(t.takeProfit), mono: true },
    { label: "SL pips", value: t.plan && formatPips(t.plan.slPips), mono: true },
    { label: "RR", value: t.plan && formatRr(t.plan.rr), mono: true },
    { label: "Session", value: t.session },
  ];
  const setup: Field[] = [
    { label: "Setup", value: t.setup },
    { label: "Setup note", value: t.setupNote, wide: true },
    { label: "Entry type", value: t.entryType },
    { label: "Emotion", value: t.emotion },
    { label: "Notes", value: t.notes, wide: true },
  ];
  const c = t.closed;
  const result: Field[] = c
    ? [
        { label: "Pips", value: c.pips === null ? null : signedPips(c.pips), mono: true },
        { label: "R", value: formatSignedR(c.r), mono: true },
        { label: "Partial price", value: c.partialPrice === null ? null : formatPrice(c.partialPrice), mono: true },
        { label: "Stop widened", value: c.keptStop === null ? null : c.keptStop ? "No" : "Yes" },
        { label: "Grade", value: c.grade },
        { label: "Lesson", value: c.lesson, wide: true },
      ]
    : [];

  return (
    <div id={id} className="border-t border-line bg-bg/40 px-4 py-5">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <Group title="Plan" fields={plan} />
        <Group title="Setup" fields={setup} />
        <div>
          <GroupTitle>Rules</GroupTitle>
          {t.brokenRules.length === 0 ? (
            <p className="text-sm text-profit">All rules followed</p>
          ) : (
            <ul className="space-y-1 text-sm text-loss">
              {t.brokenRules.map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          )}
        </div>
        {c && <Group title="Result" fields={result} />}
      </div>
    </div>
  );
}

function GroupTitle({ children }: { children: ReactNode }) {
  return <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{children}</h3>;
}

/** A small labelled group. Empty fields are left out, and so is a group with nothing in it. */
function Group({ title, fields }: { title: string; fields: Field[] }) {
  const shown = fields.filter((f) => f.value !== null && f.value !== undefined && f.value !== "");
  if (shown.length === 0) return null;
  return (
    <div className="min-w-0">
      <GroupTitle>{title}</GroupTitle>
      <dl className="space-y-1.5 text-sm">
        {shown.map((f) =>
          f.wide ? (
            <div key={f.label}>
              <dt className="text-xs text-muted">{f.label}</dt>
              <dd className="mt-0.5 break-words whitespace-pre-wrap">{f.value}</dd>
            </div>
          ) : (
            <div key={f.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-xs text-muted">{f.label}</dt>
              <dd className={`text-right ${f.mono ? "font-mono tabular-nums" : ""}`}>{f.value}</dd>
            </div>
          ),
        )}
      </dl>
    </div>
  );
}
