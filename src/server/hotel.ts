import { createHotelDb, createHotelDeps, systemClock } from "@gahyki/thehotel";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { hotelSettings } from "./settings";

// One small pool per server instance. A missing DATABASE_URL is fine for `next build`; the first query fails.
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
// On Vercel, closes idle connections before an instance is suspended.
attachDatabasePool(pool);

export const hotel = createHotelDeps({
  db: createHotelDb({ pg: pool }),
  clock: systemClock,
  settings: hotelSettings(),
});
