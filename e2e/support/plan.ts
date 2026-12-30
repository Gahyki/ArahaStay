import type { Stay } from "@gahyki/thehotel";
import { localize } from "@gahyki/thehotel/client";
import type { TestInfo } from "@playwright/test";
import { type Locale, routing } from "../../src/i18n/routing";
import { OPEN_LANES, SLUGS as SEED_SLUGS, seedPlan, seedToday } from "../../src/seed/plan";
import { TIERS } from "../../src/seed/properties";

export const LOCALES = routing.locales;
export type { Locale } from "../../src/i18n/routing";

// The seed's dates, from the same SEED_TODAY (or today in Asia/Tokyo) the seed ran with.
const seeded = seedPlan(seedToday());

// The seed has one building now. Until the specs are rewritten for it, they keep the three-property demo's names:
// araha-beach is the real building, the two fictional properties are gone (their pages 404, so specs that use
// them fail), and their sold-out stays map to the building's.
export const SLUGS = {
  ...SEED_SLUGS,
  arahaBeach: SEED_SLUGS.arahaStay,
  americanVillage: "american-village",
  miyakojima: "miyakojima",
} as const;
export const plan = {
  ...seeded,
  soldOut: {
    ...seeded.soldOut,
    americanVillage: seeded.soldOut.building,
    arahaBeachDoubleKing: seeded.soldOut.topTier,
  },
};

/** The building's top tier, by its own name. */
export const topTierName = (locale: Locale) => localize(TIERS[0].name, locale);

/**
 * Each area's slice of plan.open: one-night stays with every room free at every property. A test takes stay n of
 * its area; the desktop and phone projects get different nights, so parallel runs never share rooms. The booking
 * slice is shared out by night (e2e/booking/helpers.ts LANES), each run on another room type.
 */
export const OPEN_STAYS = {
  search: [0, 8],
  price: [8, 12],
  admin: [12, 20],
  payments: [20, 28],
  stays: [28, 36],
  journey: [36, 40],
  race: [40, 44],
  matrix: [44, 52],
  vercel: [52, 56],
  booking: [56, 64],
} as const satisfies Record<string, readonly [number, number]>;

export type Area = keyof typeof OPEN_STAYS;

export function openStay(area: Area, n: number, testInfo: Pick<TestInfo, "project">): Stay {
  const [from, to] = OPEN_STAYS[area];
  const index = from + n * 2 + (testInfo.project.name === "mobile" ? 1 : 0);
  const stay = plan.open[index];
  if (index >= to || index >= OPEN_LANES || !stay) throw new Error(`${area} has no open stay ${n}; widen OPEN_STAYS`);
  return stay;
}
