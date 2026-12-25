"use client";

import { useState, useTransition, type FormEvent } from "react";
import { grades } from "@/config/trading";
import { getOutcome, getTradeResult, type Direction, type Outcome } from "@/lib/calculations";
import { formatLot, formatPips, formatPrice, formatSignedR, formatSignedUsd } from "@/lib/format";
import { getPartialLots } from "@/lib/closeTrade";
import { ChoiceGroup, inputClass, Label, parsePositive, Section, TextField } from "../../../formParts";
import { card, primaryButton } from "../../../ui";
import { closeTrade } from "./actions";

type TradeForClose = {
  id: string;
  direction: Direction;
  entry: number;
  stopLoss: number;
  takeProfit: number;
  lot: number;
  oneRPrice: number;
};

const outcomeText: Record<Outcome, string> = { profit: "Profit", loss: "Loss", breakeven: "Breakeven" };
const outcomeColor: Record<Outcome, string> = { profit: "text-profit", loss: "text-loss", breakeven: "text-fg" };

const signedPips = (v: number) => `${v > 0 ? "+" : ""}${formatPips(v)}`;

export default function CloseForm({ trade }: { trade: TradeForClose }) {
  const [closePrice, setClosePrice] = useState("");
  const [tookPartial, setTookPartial] = useState(false);
  const [partialPrice, setPartialPrice] = useState(formatPrice(trade.oneRPrice));
  const [widenedStop, setWidenedStop] = useState(false);
  const [grade, setGrade] = useState<string | null>(null);
  const [lesson, setLesson] = useState("");

  const [formError, setFormError] = useState<{ message: string; errors?: string[] } | null>(null);
  const [saving, startSaving] = useTransition();

  // ---- live result (math from src/lib; the server recalculates on save) ----
  const closeN = parsePositive(closePrice);
  const partialN = tookPartial ? parsePositive(partialPrice) : null;
  const partialReady = !tookPartial || partialN !== null;
  const result =
    closeN !== null && partialReady
      ? getTradeResult({
          direction: trade.direction,
          entry: trade.entry,
          stopLoss: trade.stopLoss, // original SL
          exit: closeN,
          lot: trade.lot,
          partialPrice: partialN,
        })
      : null;
  const outcome = result ? getOutcome(result.pnlUsd) : null;
  const { partialLot, restLot } = getPartialLots(trade.lot);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing: string[] = [];
    if (closeN === null) missing.push("close price");
    if (tookPartial && partialN === null) missing.push("partial price");
    if (!grade) missing.push("execution grade");
    if (missing.length > 0) {
      setFormError({ message: `Still needed: ${missing.join(", ")}.` });
      return;
    }
    setFormError(null);

    // Only what I did goes to the server. It loads entry, SL, TP and lot itself and recalculates everything.
    const payload = {
      tradeId: trade.id,
      closePrice: closeN,
      tookPartial,
      partialPrice: partialN,
      widenedStop,
      grade,
      lesson,
    };

    startSaving(async () => {
      try {
        const res = await closeTrade(payload);
        // Success redirects home; anything returned is a failure. Field values stay as typed.
        if (res && !res.ok) setFormError({ message: res.message, errors: res.errors });
      } catch {
        setFormError({ message: "Couldn't reach the server. Your entries are still here, try again." });
      }
    });
  }

  const smallButton =
    "h-8 rounded-lg border border-line bg-field px-3 font-mono text-xs text-muted transition-colors duration-150 " +
    "hover:border-muted/50 hover:text-fg";

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <div className="space-y-6">
        <Section title="Close">
          <div>
            <div className="mb-1.5 flex items-end justify-between gap-3">
              <Label htmlFor="closePrice">Close price</Label>
              <div className="flex gap-2">
                <button type="button" className={smallButton} onClick={() => setClosePrice(formatPrice(trade.takeProfit))}>
                  TP
                </button>
                <button type="button" className={smallButton} onClick={() => setClosePrice(formatPrice(trade.stopLoss))}>
                  SL
                </button>
              </div>
            </div>
            <input
              id="closePrice"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={closePrice}
              onChange={(e) => setClosePrice(e.target.value.replace(",", "."))}
              className={`${inputClass} font-mono text-lg`}
            />
          </div>

          <div className="space-y-3">
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={tookPartial}
                onChange={(e) => setTookPartial(e.target.checked)}
                className="size-5 shrink-0 cursor-pointer rounded accent-accent"
              />
              <span>I took a partial</span>
            </label>

            {tookPartial && (
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-line p-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="partialPrice">Partial price</Label>
                  <input
                    id="partialPrice"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={partialPrice}
                    onChange={(e) => setPartialPrice(e.target.value.replace(",", "."))}
                    className={`${inputClass} font-mono text-lg`}
                  />
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-medium text-muted">Lot split</p>
                  <p className="flex h-12 items-center font-mono text-lg tabular-nums">
                    {formatLot(trade.lot)} = {formatLot(partialLot)} + {formatLot(restLot)}
                  </p>
                </div>
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={widenedStop}
                onChange={(e) => setWidenedStop(e.target.checked)}
                className="size-5 shrink-0 cursor-pointer rounded accent-accent"
              />
              <span>I widened my stop</span>
            </label>
          </div>
        </Section>

        <Section title="Review">
          <div>
            <ChoiceGroup legend="Execution grade" options={gradeOptions} value={grade} onChange={setGrade} />
            <p className="mt-2 text-xs text-muted">
              Grade how well you followed your plan, not whether it made money.
            </p>
          </div>
          <TextField id="lesson" label="Lesson (optional)" placeholder="" value={lesson} onChange={setLesson} />
        </Section>
      </div>

      <aside className={`${card} space-y-5 p-5 lg:sticky lg:top-24`} aria-label="Result">
        <div aria-live="polite">
          <p className="text-xs text-muted">Result</p>
          {result && outcome ? (
            <>
              <p className={`mt-1 font-mono text-3xl font-semibold tabular-nums ${outcomeColor[outcome]}`}>
                {outcomeText[outcome]} {formatSignedUsd(result.pnlUsd)}
              </p>
              <p className="mt-2 font-mono text-sm text-muted tabular-nums">
                {signedPips(result.pips)} pips · {formatSignedR(result.r)}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-muted">
              {closeN === null ? "Enter the close price to see the result." : "Enter the partial price."}
            </p>
          )}
        </div>

        {formError && (
          <div role="alert" className="rounded-xl border border-loss/40 bg-loss/10 px-4 py-3 text-sm text-loss">
            <p>{formError.message}</p>
            {formError.errors && formError.errors.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-5">
                {formError.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <button type="submit" disabled={saving} className={`${primaryButton} h-12 w-full text-base`}>
          {saving ? "Saving…" : "Save"}
        </button>
      </aside>
    </form>
  );
}

const gradeOptions = grades.map((g) => ({ id: g, label: g }));
