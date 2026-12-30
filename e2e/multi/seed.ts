// `node e2e/multi/seed.ts`: the multi-building E2E project's database, E2E_MULTI_DATABASE_URL (migrated and empty):
// the demo seed and a made-up second building (building.ts). Never point it at the app's database.
import { createHotelDb } from "@gahyki/thehotel";
import { seedToday } from "../../src/seed/plan.ts";
import { writeSeed } from "../../src/seed/write.ts";
import { multiSeed } from "./building.ts";

const url = process.env.E2E_MULTI_DATABASE_URL;
if (!url) throw new Error("Set E2E_MULTI_DATABASE_URL to an empty, migrated database (README, Checks)");
if (url === process.env.DATABASE_URL) throw new Error("E2E_MULTI_DATABASE_URL must not be the app's DATABASE_URL");

const db = createHotelDb({ url, poolMax: 1 });
try {
  const seed = multiSeed(seedToday());
  const { nights } = await writeSeed(db, seed);
  console.log(
    `Seeded ${seed.properties.length} buildings and ${nights} inventory nights for the multi-building tests.`,
  );
} finally {
  await db.close();
}
