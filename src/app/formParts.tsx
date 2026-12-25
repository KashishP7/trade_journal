// Form building blocks shared by the log and close forms. Used inside client components.

import type { ReactNode } from "react";
import { card } from "./ui";

/** Positive number, or null while the field is empty or half typed. */
export function parsePositive(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const inputClass =
  "block h-12 w-full rounded-xl border border-line bg-field px-3 text-fg placeholder:text-muted/60 " +
  "transition-colors duration-150 hover:border-muted/50 focus-visible:border-accent";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${card} space-y-5 p-5`}>
      <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

export function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-muted">
      {children}
    </label>
  );
}

export function NumberField({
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

export function TextField({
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

export function ChoiceGroup({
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

export function BigStat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 truncate font-mono text-2xl font-semibold tabular-nums">{children}</p>
    </div>
  );
}

export function SmallStat({ label, children, mono = true }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 ${mono ? "font-mono tabular-nums" : ""}`}>{children}</dd>
    </div>
  );
}
