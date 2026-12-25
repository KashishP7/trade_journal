// Display formatting only. No math lives here.

import { instrument } from "../config/trading";


const upTo2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const exactly2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const priceFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: instrument.priceDecimals,
  maximumFractionDigits: instrument.priceDecimals,
  useGrouping: false,
});

export const formatPrice = (v: number) => priceFormat.format(v);
// Saved lots have 2 decimals; a split part (e.g. half of 0.15) can need 3.
const lotFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
export const formatLot = (v: number) => lotFormat.format(v);
export const formatPips = (v: number) => upTo2.format(v);
export const formatRr = (v: number) => exactly2.format(v);
export const formatUsd = (v: number) => `${v < 0 ? "-" : ""}$${exactly2.format(Math.abs(v))}`;

const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "-" : "");

/** "+$40.00", "-$20.00", "$0.00" */
export const formatSignedUsd = (v: number) => `${sign(v)}$${exactly2.format(Math.abs(v))}`;

/** "+2.00R", "-1.00R", "0.00R" */
export const formatSignedR = (v: number) => `${sign(v)}${exactly2.format(Math.abs(v))}R`;

/** "+$40", "-$12.50": cents only when there are any. */
export const formatSignedUsdShort = (v: number) => {
  const abs = Math.abs(v);
  return `${sign(v)}$${Number.isInteger(abs) ? abs : exactly2.format(abs)}`;
};
