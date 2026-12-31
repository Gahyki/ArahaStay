import type { HotelSettings } from "@gahyki/thehotel";
import { type BookingView, toPublicBookingView } from "@gahyki/thehotel/booking";
import { DECLINE_CODES, type DeclineCode } from "@gahyki/thehotel/payments";
import type { ApiAnswer, WireBooking, WireResult } from "@/components/booking/booking-api";

// A booking id is in the confirmation URL and the WeChat Pay QR code, and a wallet's return may come back in another
// browser, so answers name the guest and the reference, and give the hold's id and the provider's page, only to the
// browser that holds the hold.

/** The public view without the guest's names and the reference, as JSON carries it. */
export function wireBooking(view: BookingView): WireBooking {
  const { guest: _guest, reference: _reference, ...rest } = toPublicBookingView(view);
  return JSON.parse(JSON.stringify(rest)) as WireBooking;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A /bookings/:id/payment answer as TheHotel gave it, without the guest's names, the reference, the hold's id and an
 * open payment's `action` (the provider's page, where anyone could cancel it) unless `holdIds` (this browser's holds,
 * from its signed cookie) has the booking's hold.
 */
export function redactAnswer(json: unknown, holdIds: readonly string[]): unknown {
  if (!isObject(json) || !isObject(json.data) || !isObject(json.data.booking)) return json;
  const { booking, action: _action, ...data } = json.data;
  if (typeof booking.holdId === "string" && holdIds.includes(booking.holdId)) return json;
  const { guest: _guest, reference: _reference, holdId: _holdId, ...rest } = booking;
  return { ...json, data: { ...data, booking: rest } };
}

/**
 * Where a pending booking's payment stands, as POST /bookings/:id/payment would answer it (a copy of TheHotel's
 * answerFor, which it does not export), read from its attempts without calling the provider. `paymentDeadline` is the
 * booking's (findPaymentDeadline): payBefore is the hold's expiry, or paymentAttemptStaleSeconds before the deadline
 * when that is sooner (an open action keeps the hold's expiry).
 */
export function pendingAnswer(
  view: BookingView,
  paymentDeadline: Date,
  settings: Pick<HotelSettings, "maxPaymentDeclines" | "paymentAttemptStaleSeconds">,
): ApiAnswer {
  const booking = wireBooking(view);
  const expiry = view.holdExpiresAt ?? new Date(0);
  const lastSend = paymentDeadline.getTime() - settings.paymentAttemptStaleSeconds * 1000;
  const result = (data: Record<string, unknown>, payBefore = Math.min(expiry.getTime(), lastSend)): ApiAnswer => ({
    kind: "result",
    result: {
      booking,
      holdExpiresAt: expiry.toISOString(),
      payBefore: new Date(payBefore).toISOString(),
      ...data,
    } as WireResult,
  });
  const last = lastAuthorize(view);
  if (last?.status === "requires_action" && last.action)
    return result({ outcome: "action_required", action: last.action }, expiry.getTime());
  if (last?.status === "declined") {
    const known = (DECLINE_CODES as readonly string[]).includes(last.declineCode ?? "");
    return result({
      outcome: "declined",
      declineCode: (known ? last.declineCode : "other") as DeclineCode,
      attemptsLeft: Math.max(0, settings.maxPaymentDeclines - view.payment.declines),
    });
  }
  if (last?.status === "timed_out") return result({ outcome: "pending", reason: "timeout" });
  if (last?.status === "failed" && last.retryable) return result({ outcome: "pending", reason: "provider_error" });
  return { kind: "error", code: "PAYMENT_IN_PROGRESS", details: { bookingId: view.id } };
}

function lastAuthorize(view: BookingView) {
  return view.payment.attempts.filter((attempt) => attempt.operation === "authorize").at(-1);
}
