import type { IsoDate } from "@gahyki/thehotel";
import { consumptionTax } from "@gahyki/thehotel/pricing";

// The building's seasonal rates, from its own rates page (araha-stay.jp, 2026-12-30): a "from" price per unit
// per night for the off, shoulder and top seasons, tax included.
//
// Assumptions where the site says nothing (documented in docs/architecture.md, Demo data):
// - Tax: the site does not say whether its prices include tax; Japan's total-price rule (総額表示) has prices
//   shown to guests include consumption tax, so they are read as tax-inclusive. TheHotel stores rates without
//   tax and adds 10%, so each rate here is the smallest one whose night with tax comes to the site's price.
// - Season dates: the site names the seasons by month and holiday only. Golden Week is 29 April to 5 May,
//   Obon 13 to 16 August and New Year 29 December to 3 January (the nights starting on those dates), and June,
//   which the site leaves out, is off season.

export type Season = "off" | "shoulder" | "top";

/** Tax-inclusive yen per unit per night, by season, by tier code. */
export const SITE_PRICES = {
  "royal-family-suite": { off: 80_000, shoulder: 95_000, top: 110_000 },
  "large-family-suite": { off: 39_000, shoulder: 44_000, top: 55_000 },
  "family-suite": { off: 33_000, shoulder: 38_000, top: 43_000 },
} as const satisfies Record<string, Record<Season, number>>;

export const TAX_BASIS_POINTS = 1000;

const TOP: ReadonlyArray<readonly [from: string, to: string]> = [
  ["04-29", "05-05"],
  ["08-13", "08-16"],
  ["12-29", "12-31"],
  ["01-01", "01-03"],
];
const OFF_MONTHS = new Set(["01", "04", "06", "11"]);

/** The season of the night that starts on `date`. */
export function seasonOf(date: IsoDate): Season {
  const monthDay = date.slice(5);
  if (TOP.some(([from, to]) => monthDay >= from && monthDay <= to)) return "top";
  return OFF_MONTHS.has(date.slice(5, 7)) ? "off" : "shoulder";
}

/** The tax-exclusive nightly rate whose one night, with TheHotel's 10% tax (rounded down), is `taxIncluded`. */
export function rateBeforeTax(taxIncluded: number): number {
  const rate = Math.ceil((taxIncluded * 10_000) / (10_000 + TAX_BASIS_POINTS));
  if (rate + consumptionTax(rate, TAX_BASIS_POINTS) !== taxIncluded) {
    throw new Error(`no tax-exclusive rate makes ${taxIncluded} yen with tax`);
  }
  return rate;
}
