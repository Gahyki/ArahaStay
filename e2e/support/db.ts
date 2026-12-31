import { createHotelDb, createHotelDeps, type HotelDb, isHotelError } from "@gahyki/thehotel";
import { type BookingView, cancelBooking, getBooking } from "@gahyki/thehotel/booking";
import { getHold, type HoldView } from "@gahyki/thehotel/inventory";
import { createFakePaymentPort, createTestAdmin } from "@gahyki/thehotel/testing";
import { expect } from "@playwright/test";
import { SITE_SETTINGS } from "../../src/server/settings";

// Reads the E2E server's database (DATABASE_URL) through TheHotel, as staff tools would.

const dbs = new Map<string, HotelDb>();
/** The main E2E server's database (DATABASE_URL), or another server's. */
function hotelDb(url = process.env.DATABASE_URL): HotelDb {
  if (!url) throw new Error("Set DATABASE_URL to the E2E server's database");
  const db = dbs.get(url) ?? createHotelDb({ url, poolMax: 1 });
  dbs.set(url, db);
  return db;
}

/** The first night on sale: the day the seed ran for (it puts rooms on sale from its today). */
export async function seededToday(url?: string): Promise<string | null> {
  const first = await hotelDb(url)
    .orm.public.InventoryDay.orderBy((day) => day.date.asc())
    .select("date")
    .first();
  return first ? String(first.date) : null;
}

/** Every booking TheHotel has for a hold (at most one may exist). */
export async function bookingsOfHold(holdId: string): Promise<BookingView[]> {
  const deps = createHotelDeps({ db: hotelDb(), settings: SITE_SETTINGS });
  const rows = await hotelDb().orm.public.Booking.where({ holdId }).select("id").all();
  return Promise.all(rows.map((row) => getBooking(deps, row.id)));
}

export function bookingOf(bookingId: string): Promise<BookingView> {
  return getBooking(createHotelDeps({ db: hotelDb(), settings: SITE_SETTINGS }), bookingId);
}

/**
 * One night's rate of a plan (a RateDay), as staff tools would set it; null leaves the plan's own rate. Answers the
 * night's rate day before (null for none, e.g. a shoulder-season night), so a test can put the seed's back.
 */
export async function setNightRate(
  ratePlanId: string,
  date: string,
  nightlyRate: number | null,
): Promise<number | null> {
  const days = hotelDb().orm.public.RateDay;
  const before = await days.where({ ratePlanId, date }).select("nightlyRate").first();
  await days.where({ ratePlanId, date }).deleteAndCount();
  if (nightlyRate !== null) await days.createAndCount([{ ratePlanId, date, nightlyRate }]);
  return before ? Number(before.nightlyRate) : null;
}

/** What TheHotel records as paid, for a state the mock provider never leaves: money out of step with its attempts. */
export async function setPaidAmount(bookingId: string, paidAmount: number): Promise<void> {
  await hotelDb().orm.public.Booking.where({ id: bookingId }).updateAndCount({ paidAmount });
}

/** The hold as the server has it now. */
export async function holdOf(holdId: string): Promise<HoldView> {
  return getHold(createHotelDeps({ db: hotelDb(), settings: SITE_SETTINGS }), holdId);
}

/**
 * Gives a test's booked room back afterwards (a staff cancellation, refunds through a stand-in port), so retries
 * and other areas' tests find the same night as the seed left it.
 */
export async function cancelBookingsOf(holdId: string): Promise<void> {
  const deps = { ...createHotelDeps({ db: hotelDb(), settings: SITE_SETTINGS }), payments: createFakePaymentPort() };
  const admin = await createTestAdmin();
  for (const booking of await bookingsOfHold(holdId)) {
    if (booking.status !== "confirmed") continue;
    // A capture may still be settling right after the confirmation.
    await expect
      .poll(
        async () => {
          try {
            await cancelBooking(deps, { bookingId: booking.id, admin, reason: "E2E clean-up" });
            return "cancelled";
          } catch (error) {
            if (isHotelError(error) && error.code === "PAYMENT_IN_PROGRESS") return error.code;
            throw error;
          }
        },
        { timeout: 15_000 },
      )
      .toBe("cancelled");
  }
}

export function succeeded(booking: BookingView, operation: "authorize" | "capture"): number {
  return booking.payment.attempts.filter((attempt) => attempt.operation === operation && attempt.status === "succeeded")
    .length;
}
