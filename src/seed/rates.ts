import type { IsoDate } from "@gahyki/thehotel";
import { t } from "./text.ts";

// The building's seasonal rates, from its own rates page (araha-stay.jp, 2026-12-30): a "from" price per unit
// per night for the off, shoulder and top seasons, tax included.
//
// Assumptions where the site says nothing (documented in docs/architecture.md, Demo data):
// - Tax: the site does not say whether its prices include tax; Japan's total-price rule (総額表示) has prices
//   shown to guests include consumption tax, so they are read as tax-inclusive and entered as they are
//   (CONSUMPTION_TAX.included): a stay costs exactly its nights at these prices.
// - Season dates: the site's table gives months (off: January, April, November) and holidays (top) only, as read
//   on 2026-12-30 and not yet confirmed by the owner. Golden Week is 29 April to 5 May, Obon 13 to 16 August and
//   New Year 29 December to 3 January (the nights starting on those dates); June, which the site leaves out, is off
//   season; every other night is shoulder.

export type Season = "off" | "shoulder" | "top";

/** Tax-inclusive yen per unit per night, by season, by tier code. */
export const SITE_PRICES = {
  "royal-family-suite": { off: 80_000, shoulder: 95_000, top: 110_000 },
  "large-family-suite": { off: 39_000, shoulder: 44_000, top: 55_000 },
  "family-suite": { off: 33_000, shoulder: 38_000, top: 43_000 },
} as const satisfies Record<string, Record<Season, number>>;

/** Japan's consumption tax, 10%, already in the prices; its part of a total is rounded down to the yen. */
export const CONSUMPTION_TAX = {
  name: t("Consumption tax", "消費税", "消费税", "消費稅", "소비세"),
  basisPoints: 1000,
  included: true,
  rounding: "floor",
} as const;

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
