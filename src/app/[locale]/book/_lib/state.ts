import type { BookingCancellationCode } from "@gahyki/thehotel";
import type { BookingView } from "@gahyki/thehotel/booking";
import type { HoldView } from "@gahyki/thehotel/inventory";
import { type Amount, totalOf } from "@/lib/price";

type Booking = Pick<BookingView, "id" | "holdId" | "status" | "cancellation" | "confirmedAt">;

/** Never confirmed and then cancelled: the booking failed. One cancelled after it was confirmed was made. */
const failed = (booking: Booking) => booking.status === "cancelled" && booking.confirmedAt === null;

export type HoldPageState =
  /** Step 3: the form, or only the payment step when a pending booking already has the guest's details. */
  | { kind: "open"; bookingId: string | null }
  | { kind: "confirmed"; bookingId: string }
  | { kind: "failed"; reason: BookingCancellationCode }
  /** Booked through a booking this browser was not told about. */
  | { kind: "used" }
  /**
   * The price moved after the hold was made, so TheHotel never books it: choose again. `holdId` while the hold is
   * still on, so it is given back first.
   */
  | { kind: "price_changed"; total: Amount; holdId: string | null }
  | { kind: "expired" };

type Hold = Pick<HoldView, "id" | "status" | "expiresAt" | "priceChanged" | "releaseReason" | "quote">;

/**
 * What /book/[holdId] shows. `owned`: this browser's signed cookie has the hold; TheHotel refuses it to any other
 * browser, as if it did not exist. `booking` is the one named by ?booking= (from the wallet return page), or the
 * hold's own; used only when it belongs to this hold.
 */
export function holdPageState(hold: Hold | null, booking: Booking | null, now: Date, owned: boolean): HoldPageState {
  if (!hold) return { kind: "expired" };
  if (!owned) return hold.status === "converted" ? { kind: "used" } : { kind: "expired" };
  const own = booking && booking.holdId === hold.id ? booking : null;
  if (own) {
    if (failed(own)) return { kind: "failed", reason: own.cancellation?.code ?? "hold_released" };
    // The confirmation page says when it was cancelled since.
    if (own.status !== "pending") return { kind: "confirmed", bookingId: own.id };
  }
  if (hold.status === "converted") return { kind: "used" };
  const total = totalOf(hold.quote);
  if (hold.status === "released" && hold.releaseReason === "price_changed") {
    return { kind: "price_changed", total, holdId: null };
  }
  if (hold.status !== "active" || hold.expiresAt.getTime() <= now.getTime()) return { kind: "expired" };
  if (hold.priceChanged && !own) return { kind: "price_changed", total, holdId: hold.id };
  return { kind: "open", bookingId: own?.id ?? null };
}

export type ReturnPageState =
  | { kind: "confirmed"; bookingId: string }
  | { kind: "pay"; holdId: string; bookingId: string }
  | { kind: "failed"; reason: BookingCancellationCode }
  | { kind: "check_email" };

/** /book/return/[bookingId] opened again without the provider's query: where the booking stands now. */
export function returnPageState(booking: Booking | null, holdIds: readonly string[]): ReturnPageState {
  if (!booking || !holdIds.includes(booking.holdId)) return { kind: "check_email" };
  if (booking.status === "pending") return { kind: "pay", holdId: booking.holdId, bookingId: booking.id };
  if (failed(booking)) return { kind: "failed", reason: booking.cancellation?.code ?? "hold_released" };
  return { kind: "confirmed", bookingId: booking.id };
}

/** The provider's query as TheHotel's providerReturn: string pairs, the last value of a repeated name. */
export function providerReturnOf(
  query: Readonly<Record<string, string | string[] | undefined>>,
): Record<string, string> {
  const entries: [string, string][] = [];
  for (const [name, value] of Object.entries(query)) {
    if (value === undefined) continue;
    entries.push([name, Array.isArray(value) ? (value.at(-1) ?? "") : value]);
  }
  return Object.fromEntries(entries);
}
