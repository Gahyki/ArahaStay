// `npm run seed`: fills an empty database with the demo data (relative to SEED_TODAY or today in Asia/Tokyo). Plain Node 24 runs it.
import { createHotelDb } from "@gahyki/thehotel";
import { addDays } from "@gahyki/thehotel/dates";
import { buildSeed } from "./build.ts";
import { seedToday } from "./plan.ts";
import { writeSeed } from "./write.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL (see .env.example)");
const seed = buildSeed(seedToday());
const { plan } = seed;

const db = createHotelDb({ url, poolMax: 1 });
try {
  const { nights } = await writeSeed(db, seed);
  const reviews = seed.content.reduce((sum, content) => sum + (content.reviews?.length ?? 0), 0);
  console.log(
    [
      `Seeded ${seed.properties.length} building and ${nights} inventory nights (one per room type a night) from ${plan.today} to ${addDays(plan.inventoryEnd, -1)}.`,
      `${seed.bookings.length} confirmed bookings; every unit is booked on ${plan.soldOut.building.checkIn}.`,
      plan.leapDay
        ? `The Royal Family Suite is booked on ${plan.leapDay}; ${plan.leapStay?.checkIn} to ${plan.leapStay?.checkOut} is open in the other suites.`
        : "The next 29 February is beyond the booking horizon.",
      `${reviews} SAMPLE reviews: replace them with real, verified reviews before launch.`,
    ].join("\n"),
  );
} finally {
  await db.close();
}
