"use client";

import { useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";
import { emotions, entryTypes, risk, rules } from "@/config/trading";
import { checkSl, getPips, getTradePlan, type Direction, type SlStatus, type TradePlan } from "@/lib/calculations";
import { formatPips, formatPrice, formatRr, formatUsd } from "@/lib/format";
import { getBrokenRules, getRuleLabel, isAutoRuleBroken } from "@/lib/rules";
import { getSession, getSessionLabel } from "@/lib/session";
import { card, primaryButton } from "../../ui";
import { createTrade } from "./actions";

// ---------- helpers ----------

/** "2026-01-15T10:30" in the browser's local time, the format datetime-local inputs use. */
function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** Positive number, or null while the field is empty or half typed. */
function parsePositive(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** datetime-local value (local time) to a Date, or null. */
function parseLocal(text: string): Date | null {
  if (!text) return null;
  const d = new Date(text); // no offset in the string = local time
  return Number.isNaN(d.getTime()) ? null : d;
}

const slStatusText: Record<SlStatus, string> = { ok: "OK", warning: "Warning", broken: "Broken" };
const slStatusColor: Record<SlStatus, string> = { ok: "text-profit", warning: "text-warning", broken: "text-loss" };

// ---------- the form only renders in the browser, so "now" is my local time ----------

const noopSubscribe = () => () => {};

export default function TradeFormLoader() {
  const inBrowser = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  if (!inBrowser) {
    return <div className={`${card} h-96 animate-pulse`} aria-busy="true" aria-label="Loading form" />;
  }
  return <TradeForm />;
}

function TradeForm() {
  const [direction, setDirection] = useState<Direction | null>(null);
  const [entry, setEntry] = useState("");
  const [stopLoss, setStopLoss] = useState("");
  const [takeProfit, setTakeProfit] = useState("");
  const [lot, setLot] = useState(String(risk.normalLot));
  const [openedAt, setOpenedAt] = useState(() => toLocalInputValue(new Date()));
  const [ticked, setTicked] = useState<string[]>([]);
  const [entryType, setEntryType] = useState<string | null>(null);
  const [emotion, setEmotion] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const [formError, setFormError] = useState<{ message: string; errors?: string[] } | null>(null);
  const [saving, startSaving] = useTransition();

  // ---- live numbers (all math comes from src/lib) ----
  const entryN = parsePositive(entry);
  const slN = parsePositive(stopLoss);
  const tpN = parsePositive(takeProfit);
  const lotN = parsePositive(lot);
  const openedDate = parseLocal(openedAt);

  const slPips = entryN !== null && slN !== null ? getPips(entryN, slN) : null;

  let plan: TradePlan | null = null;
  let levelError: string | null = null;
  if (direction && entryN !== null && slN !== null && tpN !== null && lotN !== null) {
    try {
      plan = getTradePlan({ direction, entry: entryN, stopLoss: slN, takeProfit: tpN, lot: lotN });
    } catch (e) {
      levelError = e instanceof Error ? e.message : "SL or TP is on the wrong side of entry.";
    }
  }

  const slStatus = slPips !== null && !levelError ? checkSl(slPips) : null;
  const session = openedDate ? getSession(openedDate) : null;
  const brokenRules =
    plan && lotN !== null ? getBrokenRules({ slPips: plan.slPips, lot: lotN, tickedRuleIds: ticked }) : null;

  // ---- save ----
  function missingFields(): string[] {
    const missing: string[] = [];
    if (!direction) missing.push("Long or Short");
    if (entryN === null) missing.push("entry");
    if (slN === null) missing.push("stop loss");
    if (tpN === null) missing.push("take profit");
    if (lotN === null) missing.push("lot");
    if (!openedDate) missing.push("time opened");
    if (!entryType) missing.push("entry type");
    if (!emotion) missing.push("emotion");
    return missing;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missing = missingFields();
    if (missing.length > 0) {
      setFormError({ message: `Still needed: ${missing.join(", ")}.` });
      return;
    }
    if (levelError) {
      setFormError({ message: levelError });
      return;
    }
    setFormError(null);

    // Only raw inputs go to the server. It works out session, SL check and broken rules itself.
    const payload = {
      direction,
      entry: entryN,
      stopLoss: slN,
      takeProfit: tpN,
      lot: lotN,
      openedAt: openedDate!.toISOString(), // saved as UTC
      entryType,
      emotion,
      tickedRuleIds: ticked,
      notes,
    };

    startSaving(async () => {
      try {
        const result = await createTrade(payload);
        // Success redirects home; anything returned is a failure. Field values stay as typed.
        if (result && !result.ok) setFormError({ message: result.message, errors: result.errors });
      } catch {
        setFormError({ message: "Couldn't reach the server. Your entries are still here, try again." });
      }
    });
  }

  function toggleTick(id: string, on: boolean) {
    setTicked((prev) => (on ? [...prev, id] : prev.filter((x) => x !== id)));
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      {/* ---------- inputs ---------- */}
      <div className="space-y-6">
        <Section title="Trade">
          <ChoiceGroup
            legend="Direction"
            options={[
              { id: "long", label: "Long" },
              { id: "short", label: "Short" },
            ]}
            value={direction}
            onChange={(v) => setDirection(v as Direction)}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <NumberField id="entry" label="Entry" value={entry} onChange={setEntry} />
            <NumberField id="stopLoss" label="Stop loss" value={stopLoss} onChange={setStopLoss} />
            <NumberField id="takeProfit" label="Take profit" value={takeProfit} onChange={setTakeProfit} />
          </div>

          {levelError && (
            <p role="alert" className="rounded-xl border border-loss/40 bg-loss/10 px-4 py-3 text-sm text-loss">
              {levelError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NumberField id="lot" label="Lot" value={lot} onChange={setLot} />
            <div>
              <Label htmlFor="openedAt">Time opened (your local time)</Label>
              <input
                id="openedAt"
                type="datetime-local"
                value={openedAt}
                onChange={(e) => setOpenedAt(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>
        </Section>

        <Section title="Rules">
          <ul className="divide-y divide-line">
            {rules.map((rule) => (
              <li key={rule.id} className="py-3 first:pt-0 last:pb-0">
                {rule.check === "auto" ? (
                  <AutoRuleRow
                    label={rule.label}
                    result={
                      slPips === null || lotN === null || levelError
                        ? null
                        : rule.id === "sl_limit" && slStatus === "warning"
                          ? "warning"
                          : isAutoRuleBroken(rule.id, { slPips, lot: lotN })
                            ? "broken"
                            : "pass"
                    }
                  />
                ) : (
                  <label className="flex cursor-pointer items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={ticked.includes(rule.id)}
                      onChange={(e) => toggleTick(rule.id, e.target.checked)}
                      className="mt-0.5 size-5 shrink-0 cursor-pointer rounded accent-accent"
                    />
                    <span>{rule.label}</span>
                  </label>
                )}
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Context">
          <ChoiceGroup
            legend="Entry type"
            options={entryTypes}
            value={entryType}
            onChange={setEntryType}
          />
          <ChoiceGroup legend="Emotion before" options={emotions} value={emotion} onChange={setEmotion} />

          <details className="group rounded-xl border border-line">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl px-4 py-3 text-sm text-muted transition-colors hover:text-fg">
              <span>Notes (optional)</span>
              <span aria-hidden className="transition-transform duration-150 group-open:rotate-90">
                ›
              </span>
            </summary>
            <div className="px-4 pb-4">
              <label htmlFor="notes" className="sr-only">
                Notes
              </label>
              <textarea
                id="notes"
                rows={4}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={`${inputClass} h-auto py-3`}
              />
            </div>
          </details>
        </Section>
      </div>

      {/* ---------- live summary, sticky on desktop ---------- */}
      <aside className={`${card} space-y-5 p-5 lg:sticky lg:top-24`} aria-label="Trade summary">
        <div className="grid grid-cols-3 gap-3">
          <BigStat label="SL pips">
            {slPips !== null && !levelError ? formatPips(slPips) : "—"}
          </BigStat>
          <BigStat label="RR">{plan ? formatRr(plan.rr) : "—"}</BigStat>
          <BigStat label="$ risk">{plan ? formatUsd(plan.riskUsd) : "—"}</BigStat>
        </div>

        <p className="text-sm" aria-live="polite">
          <span className="text-muted">SL check: </span>
          {slStatus ? (
            <span className={`font-semibold ${slStatusColor[slStatus]}`}>{slStatusText[slStatus]}</span>
          ) : (
            <span className="text-muted">—</span>
          )}
        </p>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 text-sm">
          <SmallStat label="$ reward">{plan ? formatUsd(plan.rewardUsd) : "—"}</SmallStat>
          <SmallStat label={`${risk.partialAtR}R partial`}>{plan ? formatPrice(plan.partialPrice) : "—"}</SmallStat>
          <SmallStat label="Session" mono={false}>
            {session ? getSessionLabel(session) : "—"}
          </SmallStat>
        </dl>

        <Verdict brokenRules={brokenRules} />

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
          {saving ? "Saving…" : "Save trade"}
        </button>
      </aside>
    </form>
  );
}

// ---------- small pieces ----------

const inputClass =
  "block h-12 w-full rounded-xl border border-line bg-field px-3 text-fg placeholder:text-muted/60 " +
  "transition-colors duration-150 hover:border-muted/50 focus-visible:border-accent";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${card} space-y-5 p-5`}>
      <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-muted">
      {children}
    </label>
  );
}

function NumberField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(",", "."))}
        className={`${inputClass} font-mono text-lg`}
      />
    </div>
  );
}

function ChoiceGroup({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly { id: string; label: string }[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-medium text-muted">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const selected = value === o.id;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(o.id)}
              className={
                "h-12 min-w-24 flex-1 rounded-xl border px-4 text-sm font-medium transition-colors duration-150 sm:flex-none " +
                (selected
                  ? "border-accent bg-accent/15 text-fg"
                  : "border-line bg-field text-muted hover:border-muted/50 hover:text-fg")
              }
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function AutoRuleRow({ label, result }: { label: string; result: "pass" | "warning" | "broken" | null }) {
  const text = { pass: "Pass", warning: "Pass · warning", broken: "Broken" };
  const color = { pass: "text-profit", warning: "text-warning", broken: "text-loss" };
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span>
        {label} <span className="text-xs text-muted">(auto)</span>
      </span>
      <span className={`shrink-0 font-medium ${result ? color[result] : "text-muted"}`}>
        {result ? text[result] : "Waiting for numbers"}
      </span>
    </div>
  );
}

function BigStat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 truncate font-mono text-2xl font-semibold tabular-nums">{children}</p>
    </div>
  );
}

function SmallStat({ label, children, mono = true }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 ${mono ? "font-mono tabular-nums" : ""}`}>{children}</dd>
    </div>
  );
}

function Verdict({ brokenRules }: { brokenRules: string[] | null }) {
  if (brokenRules === null) {
    return (
      <p className="rounded-xl border border-line px-4 py-3 text-sm text-muted">
        Fill in direction, entry, SL, TP and lot to check your rules.
      </p>
    );
  }
  if (brokenRules.length === 0) {
    return (
      <p
        aria-live="polite"
        className="rounded-xl border border-profit/40 bg-profit/10 px-4 py-3 text-sm font-semibold text-profit"
      >
        Valid
      </p>
    );
  }
  return (
    <div aria-live="polite" className="rounded-xl border border-loss/40 bg-loss/10 px-4 py-3 text-sm text-loss">
      <p className="font-semibold">Rule broken</p>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
        {brokenRules.map((id) => (
          <li key={id}>{getRuleLabel(id)}</li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-loss/80">You can still save it.</p>
    </div>
  );
}
