import type { Stay } from "@gahyki/thehotel";
import type { TestInfo } from "@playwright/test";
import { OPEN_LANES, SLUGS, seedPlan, seedToday } from "../../src/seed/plan";

// The seed's dates, from the same SEED_TODAY (or today in Asia/Tokyo) the seed ran with.
export const plan = seedPlan(seedToday());
export { SLUGS };

/**
 * Each area's slice of plan.open: one-night stays with every room free at every property. A test takes stay n of
 * its area; the desktop and phone projects get different nights, so parallel runs never share rooms.
 */
export const OPEN_STAYS = {
  booking: [0, 24],
  stays: [24, 36],
  search: [36, 44],
  home: [44, 48],
  admin: [48, 56],
  payments: [56, 64],
} as const satisfies Record<string, readonly [number, number]>;

export type Area = keyof typeof OPEN_STAYS;

export function openStay(area: Area, n: number, testInfo: Pick<TestInfo, "project">): Stay {
  const [from, to] = OPEN_STAYS[area];
  const index = from + n * 2 + (testInfo.project.name === "mobile" ? 1 : 0);
  const stay = plan.open[index];
  if (index >= to || index >= OPEN_LANES || !stay) throw new Error(`${area} has no open stay ${n}; widen OPEN_STAYS`);
  return stay;
}
