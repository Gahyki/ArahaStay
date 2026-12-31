import { type HotelDeps, isHotelError } from "@gahyki/thehotel";
import { type BookingView, getBooking } from "@gahyki/thehotel/booking";
import { getHold, type HoldView } from "@gahyki/thehotel/inventory";
import { isId } from "@/lib/ids";

const MISSING = new Set(["HOLD_NOT_FOUND", "BOOKING_NOT_FOUND", "RATE_PLAN_NOT_FOUND"]);

async function orNull<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    if (isHotelError(error) && MISSING.has(error.code)) return null;
    throw error;
  }
}

/** The hold, or null when the id is not one or nothing has it. */
export function findHold(deps: HotelDeps, holdId: string): Promise<HoldView | null> {
  return isId(holdId) ? orNull(() => getHold(deps, holdId)) : Promise.resolve(null);
}

/** Server use only: the full view has the guest's contact details. Pages show toPublicBookingView of it. */
export function findBooking(deps: HotelDeps, bookingId: string | null | undefined): Promise<BookingView | null> {
  return isId(bookingId) ? orNull(() => getBooking(deps, bookingId)) : Promise.resolve(null);
}

/** The booking made from a hold, if any (a hold has at most one). */
export async function findBookingOfHold(deps: HotelDeps, holdId: string): Promise<BookingView | null> {
  if (!isId(holdId)) return null;
  const row = await deps.db.orm.public.Booking.where({ holdId }).select("id").first();
  return row ? findBooking(deps, row.id) : null;
}

/** When a booking's payment must be done by (TheHotel's paymentDeadline, which its view leaves out), or null. */
export async function findPaymentDeadline(deps: HotelDeps, bookingId: string): Promise<Date | null> {
  if (!isId(bookingId)) return null;
  const row = await deps.db.orm.public.Booking.where({ id: bookingId }).select("paymentDeadline").first();
  return row ? row.paymentDeadline : null;
}

/** The hold a booking was made from, or null when the id is not one or nothing has it. */
export async function findHoldIdOfBooking(deps: HotelDeps, bookingId: string): Promise<string | null> {
  if (!isId(bookingId)) return null;
  const row = await deps.db.orm.public.Booking.where({ id: bookingId }).select("holdId").first();
  return row ? String(row.holdId) : null;
}

/** The room type of a rate plan, or null when the id is not one or nothing has it. */
export async function findRoomTypeOfPlan(deps: HotelDeps, ratePlanId: unknown): Promise<string | null> {
  if (!isId(ratePlanId)) return null;
  const row = await deps.db.orm.public.RatePlan.where({ id: ratePlanId }).select("roomTypeId").first();
  return row ? String(row.roomTypeId) : null;
}
