// Display formatting only. No math lives here.

import { instrument } from "../config/trading";

const LOT_DECIMALS = 2;

const upTo2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const exactly2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const priceFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: instrument.priceDecimals,
  maximumFractionDigits: instrument.priceDecimals,
  useGrouping: false,
});

export const formatPrice = (v: number) => priceFormat.format(v);
export const formatLot = (v: number) => v.toFixed(LOT_DECIMALS);
export const formatPips = (v: number) => upTo2.format(v);
export const formatRr = (v: number) => exactly2.format(v);
export const formatUsd = (v: number) => `${v < 0 ? "-" : ""}$${exactly2.format(Math.abs(v))}`;
