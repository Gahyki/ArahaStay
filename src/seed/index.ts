// `npm run seed`: fills an empty database with the demo properties and their rooms. Plain Node 24 runs it.
import { createHotelDb, DEFAULT_SETTINGS, systemClock } from "@gahyki/thehotel";
import { addDays, isIsoDate, nextLeapDay, todayInHotelZone } from "@gahyki/thehotel/dates";
import { findInventoryDrift, insertInventory, insertPropertyFixture } from "@gahyki/thehotel/testing";
import { demoProperties } from "./properties.ts";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL (see .env.example)");
const today = process.env.SEED_TODAY ?? todayInHotelZone(systemClock.now());
if (!isIsoDate(today)) throw new Error("SEED_TODAY must be a real date, YYYY-MM-DD");

// Rooms on sale for every stay that can start inside the booking horizon, from tonight on.
const until = addDays(today, DEFAULT_SETTINGS.bookingHorizonDays + DEFAULT_SETTINGS.maxStayNights);

const db = createHotelDb({ url, poolMax: 1 });
try {
  const { properties } = await db.orm.public.Property.aggregate((aggregate) => ({ properties: aggregate.count() }));
  if (properties > 0) throw new Error("The database already has properties; seed only an empty one");

  const nights = await db.transaction(async (tx) => {
    for (const fixture of demoProperties) await insertPropertyFixture(tx, fixture);
    const ranges = demoProperties.flatMap(({ roomTypes }) =>
      roomTypes.map((room) => ({
        roomTypeId: room.id,
        from: today,
        to: until,
        total: room.tierKind === "double_king" ? 2 : 3,
      })),
    );
    return insertInventory(tx, ranges);
  });

  const drift = await findInventoryDrift(db);
  if (drift.length > 0) throw new Error(`Inventory drift on ${drift.length} nights`);
  console.log(
    `Seeded ${demoProperties.length} properties and ${nights} room nights from ${today} to ${addDays(until, -1)}` +
      ` (next 29 February: ${nextLeapDay(today)}).`,
  );
} finally {
  await db.close();
}
