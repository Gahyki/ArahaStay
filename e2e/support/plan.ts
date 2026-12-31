import type { Stay } from "@gahyki/thehotel";
import type { TestInfo } from "@playwright/test";
import { localize } from "../../src/i18n/hotel";
import { type Locale, routing } from "../../src/i18n/routing";
import { formatPrice } from "../../src/lib/price";
import { OPEN_LANES, SLUGS, seedPlan, seedToday } from "../../src/seed/plan";
import { roomOf, TIERS, type TierCode } from "../../src/seed/properties";

export const LOCALES = routing.locales;
export type { Locale } from "../../src/i18n/routing";
export type { TierCode } from "../../src/seed/properties";
export { SLUGS };

// The seed's dates, from the same SEED_TODAY (or today in Asia/Tokyo) the seed ran with.
export const plan = seedPlan(seedToday());

/** The one building's slug. */
export const BUILDING = SLUGS.arahaStay;

/** A price at the building, in its yen, as the pages write it. */
export const yen = (amount: number, locale: string) => formatPrice(amount, "JPY", locale);

/** A tier of the building by its own name; TIERS[0] is the top tier. */
export const tierName = (code: TierCode, locale: Locale) =>
  localize(TIERS.find((tier) => tier.code === code)?.name ?? TIERS[0].name, locale);
export const topTierName = (locale: Locale) => tierName(TIERS[0].code, locale);

/** A tier's room card on the building's page (its room type's code is the tier's). */
export const roomCard = (code: TierCode) => `#room-${code}`;
export const tierIdOf = (code: TierCode) => roomOf(code).tier.id;

/**
 * Each area's slice of plan.open: one-night stays with every unit free (the building has four a night: the Royal
 * Family Suite, two Large Family Suites and the Family Suite). A test takes stay n of its area; the desktop and phone
 * projects get different nights. A night takes at most four holds at once, so most tests have one of their own; the
 * booking scenarios take one per run (e2e/booking/helpers.ts lane).
 */
export const OPEN_STAYS = {
  search: [0, 8],
  price: [8, 12],
  admin: [12, 24],
  payments: [24, 44],
  stays: [44, 52],
  journey: [52, 66],
  race: [66, 70],
  matrix: [70, 78],
  vercel: [78, 82],
  recovery: [82, 100],
  booking: [100, 180],
} as const satisfies Record<string, readonly [number, number]>;

export type Area = keyof typeof OPEN_STAYS;

export function openStay(area: Area, n: number, testInfo: Pick<TestInfo, "project">): Stay {
  const [from, to] = OPEN_STAYS[area];
  const index = from + n * 2 + (testInfo.project.name === "mobile" ? 1 : 0);
  const stay = plan.open[index];
  if (index >= to || index >= OPEN_LANES || !stay) throw new Error(`${area} has no open stay ${n}; widen OPEN_STAYS`);
  return stay;
}
