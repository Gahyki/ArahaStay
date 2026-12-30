import { type BookingView, toPublicBookingView } from "@gahyki/thehotel/booking";
import { DECLINE_CODES, type DeclineCode } from "@gahyki/thehotel/payments";
import type { ApiAnswer, WireBooking, WireResult } from "@/components/booking/booking-api";

// Anyone with a booking id (it is in the confirmation URL and the WeChat Pay QR code) can call the booking API, so
// its answers name the guest and the reference, and give the hold's id, only to the browser that holds the hold.

/** The public view without the guest's names and the reference, as JSON carries it. */
export function wireBooking(view: BookingView): WireBooking {
  const { guest: _guest, reference: _reference, ...rest } = toPublicBookingView(view);
  return JSON.parse(JSON.stringify(rest)) as WireBooking;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A /bookings or /bookings/:id/payment answer as TheHotel gave it, without the guest's names, the reference and the
 * hold's id unless `holdIds` (this browser's holds, from its signed cookie) has the booking's hold.
 */
export function redactAnswer(json: unknown, holdIds: readonly string[]): unknown {
  if (!isObject(json) || !isObject(json.data) || !isObject(json.data.booking)) return json;
  const { booking } = json.data;
  if (typeof booking.holdId === "string" && holdIds.includes(booking.holdId)) return json;
  const { guest: _guest, reference: _reference, holdId: _holdId, ...rest } = booking;
  return { ...json, data: { ...json.data, booking: rest } };
}

/**
 * Where a pending booking's payment stands, as POST /bookings/:id/payment would answer it (TheHotel's answer for
 * the booking's state), read from its attempts without calling the provider.
 */
export function pendingAnswer(view: BookingView, maxPaymentDeclines: number): ApiAnswer {
  const booking = wireBooking(view);
  const holdExpiresAt = view.holdExpiresAt?.toISOString() ?? new Date(0).toISOString();
  const result = (data: Record<string, unknown>): ApiAnswer => ({
    kind: "result",
    result: { booking, holdExpiresAt, ...data } as WireResult,
  });
  const last = lastAuthorize(view);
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

/**
 * The answer to a POST /bookings/:id/payment without `payment` (a re-check, or a provider's return) when the last
 * attempt was declined. TheHotel would start a new attempt with the last method; only the guest's Pay may do that.
 */
export function declinedAnswer(view: BookingView, maxPaymentDeclines: number): WireResult | null {
  if (view.status !== "pending" || lastAuthorize(view)?.status !== "declined") return null;
  const answer = pendingAnswer(view, maxPaymentDeclines);
  return answer.kind === "result" ? answer.result : null;
}

function lastAuthorize(view: BookingView) {
  return view.payment.attempts.filter((attempt) => attempt.operation === "authorize").at(-1);
}
