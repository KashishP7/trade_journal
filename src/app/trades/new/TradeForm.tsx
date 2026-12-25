"use client";

import { useEffect, useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";
import { emotions, risk, rules, setups } from "@/config/trading";
import { checkSl, getPips, getTradePlan, type Direction, type SlStatus, type TradePlan } from "@/lib/calculations";
import { formatPips, formatPrice, formatRr, formatUsd } from "@/lib/format";
import { getJournalDay } from "@/lib/journalDay";
import { getBrokenRules, getRuleLabel, isAutoRuleBroken, type AutoRuleId } from "@/lib/rules";
import { getSession, getSessionLabel } from "@/lib/session";
import { card, primaryButton } from "../../ui";
import { createTrade, getEarlierTradesToday } from "./actions";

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

type AutoResult = { state: "pass" | "warning" | "broken" | "waiting" | "unknown"; detail?: string };

/** Earlier trades that day, for the chosen time. `iso` says which time the answer is for. */
type DayCount = { iso: string; count: number | null };

const DAY_COUNT_DEBOUNCE_MS = 300;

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
  const [setup, setSetup] = useState<string | null>(null);
  const [setupNote, setSetupNote] = useState("");
  const [entryType, setEntryType] = useState("");
  const [emotion, setEmotion] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [dayCount, setDayCount] = useState<DayCount | null>(null);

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

  // ---- trades already opened earlier that day (asked from the server, which re-checks on save) ----
  const openedIso = openedDate ? openedDate.toISOString() : null;
  useEffect(() => {
    if (!openedIso) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let count: number | null = null;
      try {
        const result = await getEarlierTradesToday(openedIso);
        if (result.ok) count = result.count;
      } catch {
        // shown as "couldn't check"
      }
      if (!cancelled) setDayCount({ iso: openedIso, count });
    }, DAY_COUNT_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [openedIso]);

  const dayCountReady = dayCount !== null && dayCount.iso === openedIso;
  const earlierTradesToday = dayCountReady ? dayCount.count : null;
  const dayWord = openedDate && getJournalDay(openedDate) === getJournalDay(new Date()) ? "today" : "that day";

  function autoResult(id: AutoRuleId): AutoResult {
    if (id === "max_trades") {
      if (!openedDate) return { state: "waiting" };
      if (!dayCountReady) return { state: "waiting", detail: "Checking…" };
      if (earlierTradesToday === null) return { state: "unknown", detail: "Couldn't check, rechecked on save" };
      const detail = `Trade ${earlierTradesToday + 1} of ${risk.maxTradesPerDay} ${dayWord}`;
      return { state: isAutoRuleBroken(id, { slPips: 0, lot: 0, earlierTradesToday }) ? "broken" : "pass", detail };
    }
    if (slPips === null || lotN === null || levelError) return { state: "waiting" };
    const broken = isAutoRuleBroken(id, { slPips, lot: lotN, earlierTradesToday: 0 });
    if (broken) return { state: "broken" };
    return { state: id === "sl_limit" && slStatus === "warning" ? "warning" : "pass" };
  }

  const brokenRules =
    plan && lotN !== null && earlierTradesToday !== null
      ? getBrokenRules({ slPips: plan.slPips, lot: lotN, earlierTradesToday, tickedRuleIds: ticked })
      : null;
  const verdictWaitingText = !plan
    ? "Fill in direction, entry, SL, TP and lot to check your rules."
    : !dayCountReady
      ? `Checking trades ${dayWord}…`
      : `Couldn't check trades ${dayWord}. The server checks all rules again when you save.`;

  // ---- save ----
  function missingFields(): string[] {
    const missing: string[] = [];
    if (!direction) missing.push("Long or Short");
    if (entryN === null) missing.push("entry");
    if (slN === null) missing.push("stop loss");
    if (tpN === null) missing.push("take profit");
    if (lotN === null) missing.push("lot");
    if (!openedDate) missing.push("time opened");
    if (!setup) missing.push("setup");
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

    // Only raw inputs go to the server. It works out session, SL check, trades that day and broken rules itself.
    // Empty optional fields are turned into null by the server's validation.
    const payload = {
      direction,
      entry: entryN,
      stopLoss: slN,
      takeProfit: tpN,
      lot: lotN,
      openedAt: openedDate!.toISOString(), // saved as UTC
      setup,
      setupNote,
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
                  <AutoRuleRow label={rule.label} result={autoResult(rule.id)} />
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
          <ChoiceGroup legend="Setup" options={setups} value={setup} onChange={setSetup} />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              id="setupNote"
              label="Setup note (optional)"
              placeholder="15M level, swept the low first"
              value={setupNote}
              onChange={setSetupNote}
            />
            <TextField
              id="entryType"
              label="Entry type (optional)"
              placeholder="5M engulfing"
              value={entryType}
              onChange={setEntryType}
            />
          </div>

          <ChoiceGroup
            legend="Emotion before (optional, tap again to clear)"
            options={emotions}
            value={emotion}
            onChange={(id) => setEmotion((current) => (current === id ? null : id))}
          />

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

        <Verdict brokenRules={brokenRules} waitingText={verdictWaitingText} />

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

const SHORT_TEXT_MAX_LENGTH = 120; // matches the server's limit for one-line fields

function TextField({
  id,
  label,
  placeholder,
  value,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <input
        id={id}
        type="text"
        autoComplete="off"
        maxLength={SHORT_TEXT_MAX_LENGTH}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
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

function AutoRuleRow({ label, result }: { label: string; result: AutoResult }) {
  const text = {
    pass: "Pass",
    warning: "Pass · warning",
    broken: "Broken",
    waiting: "Waiting for numbers",
    unknown: "Unknown",
  };
  const color = {
    pass: "text-profit",
    warning: "text-warning",
    broken: "text-loss",
    waiting: "text-muted",
    unknown: "text-muted",
  };
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span>
        {label} <span className="text-xs text-muted">(auto)</span>
      </span>
      <span className="shrink-0 text-right">
        {result.detail && result.state === "waiting" ? (
          <span className="text-muted">{result.detail}</span>
        ) : (
          <>
            <span className={`font-medium ${color[result.state]}`}>{text[result.state]}</span>
            {result.detail && (
              <span className="mt-0.5 block font-mono text-xs text-muted tabular-nums">{result.detail}</span>
            )}
          </>
        )}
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

function Verdict({ brokenRules, waitingText }: { brokenRules: string[] | null; waitingText: string }) {
  if (brokenRules === null) {
    return <p className="rounded-xl border border-line px-4 py-3 text-sm text-muted">{waitingText}</p>;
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
