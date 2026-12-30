import type { BookingCancellationCode } from "@gahyki/thehotel";
import { type BookingView, toPublicBookingView } from "@gahyki/thehotel/booking";
import type { HoldView } from "@gahyki/thehotel/inventory";
import { DECLINE_CODES, type DeclineCode } from "@gahyki/thehotel/payments";
import type { ApiAnswer, WireBooking, WireResult } from "@/components/booking/booking-api";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** TheHotel's ids are lower-case UUIDs; anything else is never looked up. */
export function isId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

type Booking = Pick<BookingView, "id" | "holdId" | "status" | "cancellation">;

export type HoldPageState =
  /** Step 3: the form, or only the payment step when a pending booking already has the guest's details. */
  | { kind: "open"; bookingId: string | null }
  | { kind: "confirmed"; bookingId: string }
  | { kind: "failed"; reason: BookingCancellationCode }
  /** Booked through a booking this browser was not told about. */
  | { kind: "used" }
  | { kind: "expired" };

/**
 * What /book/[holdId] shows. `booking` is the one named by ?booking= (from the wallet return page), used only
 * when it belongs to this hold.
 */
export function holdPageState(
  hold: Pick<HoldView, "id" | "status" | "expiresAt"> | null,
  booking: Booking | null,
  now: Date,
): HoldPageState {
  if (!hold) return { kind: "expired" };
  const own = booking && booking.holdId === hold.id ? booking : null;
  if (own) {
    if (own.status === "cancelled") return { kind: "failed", reason: own.cancellation?.code ?? "hold_released" };
    if (own.status !== "pending") return { kind: "confirmed", bookingId: own.id };
  }
  if (hold.status === "converted") return { kind: "used" };
  if (hold.status !== "active" || hold.expiresAt.getTime() <= now.getTime()) return { kind: "expired" };
  return { kind: "open", bookingId: own?.id ?? null };
}

/**
 * Where a pending booking's payment stands, as POST /bookings/:id/payment would answer it (TheHotel's answer for
 * the booking's state), read from its attempts without calling the provider. The API cannot be asked instead:
 * for a declined booking, that request starts a new payment attempt.
 */
export function pendingAnswer(view: BookingView, maxPaymentDeclines: number): ApiAnswer {
  const booking = JSON.parse(JSON.stringify(toPublicBookingView(view))) as WireBooking;
  const holdExpiresAt = view.holdExpiresAt?.toISOString() ?? new Date(0).toISOString();
  const result = (data: Record<string, unknown>): ApiAnswer => ({
    kind: "result",
    result: { booking, holdExpiresAt, ...data } as WireResult,
  });
  const last = view.payment.attempts.filter((attempt) => attempt.operation === "authorize").at(-1);
  if (last?.status === "requires_action" && last.action)
    return result({ outcome: "action_required", action: last.action });
  if (last?.status === "declined") {
    const known = (DECLINE_CODES as readonly string[]).includes(last.declineCode ?? "");
    return result({
      outcome: "declined",
      declineCode: (known ? last.declineCode : "other") as DeclineCode,
      attemptsLeft: Math.max(0, maxPaymentDeclines - view.payment.declines),
    });
  }
  if (last?.status === "timed_out") return result({ outcome: "pending", reason: "timeout" });
  if (last?.status === "failed" && last.retryable) return result({ outcome: "pending", reason: "provider_error" });
  return { kind: "error", code: "PAYMENT_IN_PROGRESS", details: { bookingId: view.id } };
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
  if (booking.status === "cancelled") return { kind: "failed", reason: booking.cancellation?.code ?? "hold_released" };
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
