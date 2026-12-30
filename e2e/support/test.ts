import { todayInHotelZone } from "@gahyki/thehotel/dates";
import { test as base } from "@playwright/test";
import { seededToday } from "./db";
import { stubTiles } from "./tiles";

export { expect } from "@playwright/test";

// Playwright's test with blank map tiles in every context; a spec's own page.route for tiles takes precedence.
// Every test also checks that the seed's dates still hold: they are relative to the day it ran, in Tokyo.
export const test = base.extend<{ tiles: undefined; seedDay: undefined }, { seeded: string | null }>({
  seeded: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads a fixture's dependencies from this pattern
    async ({}, use) => use(process.env.DATABASE_URL ? await seededToday() : null),
    { scope: "worker" },
  ],
  seedDay: [
    async ({ seeded }, use) => {
      const today = todayInHotelZone(new Date());
      if (seeded && seeded !== today) {
        throw new Error(
          `The database was seeded for ${seeded}, but today in Tokyo is ${today}: re-seed it and run again`,
        );
      }
      await use(undefined);
    },
    { auto: true },
  ],
  tiles: [
    async ({ context }, use) => {
      await stubTiles(context);
      await use(undefined);
    },
    { auto: true },
  ],
});
