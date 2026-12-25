// Shared class names so buttons and cards look the same everywhere.

export const card = "rounded-2xl border border-line bg-card";

export const primaryButton =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 font-semibold text-on-accent " +
  "transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

export const badge = "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap";
export const neutralBadge = `${badge} border-line bg-bg text-muted`;
export const validBadge = `${badge} border-profit/30 bg-profit/10 text-profit`;
export const brokenBadge = `${badge} border-loss/30 bg-loss/10 text-loss`;
export const secondaryButton =
  "inline-flex items-center justify-center rounded-lg border border-line bg-field px-3 text-sm font-medium text-fg " +
  "transition-colors duration-150 hover:border-muted/50 hover:bg-card-hover";
