import type { BookingCancellationCode } from "@gahyki/thehotel";
import type { DeclineCode, ErrorCode, HotelErrorDetails } from "@gahyki/thehotel/client";
import { sameSiteUrl } from "./action-url";
import type { ApiAnswer, WireBooking } from "./booking-api";
import { errorsFromIssues, type FieldErrors } from "./guest-form";

export const DECLINE_REASONS = [
  "insufficient_funds",
  "card_declined",
  "expired_card",
  "incorrect_cvc",
  "authentication_required",
  "fraud_suspected",
  "limit_exceeded",
  "wallet_cancelled",
  "other",
] as const satisfies readonly DeclineCode[];

export const FAILED_REASONS = [
  "attempts_exhausted",
  "hold_expired",
  "hold_released",
  "inventory_lost",
  "provider_error",
  "staff_cancelled",
] as const satisfies readonly BookingCancellationCode[];

/** One screen per answer, as in docs/architecture.md (the booking flow's result table). */
export type Screen =
  /** Booked: the confirmation page opens. */
  | { kind: "confirmed"; bookingId: string }
  /** The guest finishes at the provider's (same-site) page. */
  | { kind: "redirect"; bookingId: string; url: string }
  /** A code to scan, re-checked every 3 s; `openUrl` when the code is a same-site page the guest may open. */
  | { kind: "qr"; bookingId: string; data: string; openUrl: string | null }
  /** The provider asked to go somewhere off-site: never followed. */
  | { kind: "action_blocked"; bookingId: string }
  | { kind: "declined"; bookingId: string; declineCode: DeclineCode; attemptsLeft: number }
  /** Unsettled (timeout, retryable provider error): re-checks resend the same attempt. */
  | { kind: "pending"; bookingId: string; reason: "timeout" | "provider_error" }
  /** PAYMENT_IN_PROGRESS: an attempt is in flight; re-check in a moment. */
  | { kind: "in_progress"; bookingId: string | null }
  /** Terminal: the booking is cancelled and its rooms released. */
  | { kind: "failed"; reason: BookingCancellationCode }
  /** No answer: Check again sends the very same request. */
  | { kind: "network" }
  | { kind: "expired" }
  | { kind: "price_changed"; totalYen: number | null }
  | { kind: "sold_out" }
  | { kind: "hold_limit" }
  | { kind: "fields"; errors: FieldErrors }
  /** The booking was settled meanwhile (BOOKING_STATE_INVALID): open its confirmation page. */
  | { kind: "settled"; bookingId: string | null }
  /** Anything else: the code's message; `retry` when sending the same request again is safe and may work. */
  | { kind: "error"; code: ErrorCode; retry: boolean };

export interface Answered {
  screen: Screen;
  /** The booking a result was about, for the next request and the countdown. */
  booking: WireBooking | null;
  holdExpiresAt: string | null;
}

const terminal = new Set<Screen["kind"]>(["failed", "expired", "price_changed", "sold_out", "hold_limit"]);

/** Screens that end the flow on this page: the form and payment step give way to them. */
export function isTerminal(screen: Screen): boolean {
  return terminal.has(screen.kind);
}

const id = (details: HotelErrorDetails): string | null =>
  typeof details.bookingId === "string" ? details.bookingId : null;

const fieldsOrError = (code: ErrorCode, details: HotelErrorDetails): Screen => {
  const errors = errorsFromIssues(details.issues ?? []);
  return Object.keys(errors).length > 0 ? { kind: "fields", errors } : { kind: "error", code, retry: false };
};

const stop = (code: ErrorCode): Screen => ({ kind: "error", code, retry: false });
const again = (code: ErrorCode): Screen => ({ kind: "error", code, retry: true });

/** Every TheHotel error code the booking API can answer, mapped to what the guest sees. */
export const ERROR_SCREENS: Record<ErrorCode, (details: HotelErrorDetails, code: ErrorCode) => Screen> = {
  VALIDATION_FAILED: (details, code) => fieldsOrError(code, details),
  NAME_INVALID: (details, code) => fieldsOrError(code, details),
  NAME_ROMANIZATION_REQUIRED: (details, code) => fieldsOrError(code, details),
  EMAIL_INVALID: (details, code) => fieldsOrError(code, details),
  PHONE_INVALID: (details, code) => fieldsOrError(code, details),
  DATE_INVALID: (_, code) => stop(code),
  TIME_INVALID: (_, code) => stop(code),
  STAY_CHECKOUT_NOT_AFTER_CHECKIN: (_, code) => stop(code),
  STAY_IN_PAST: (_, code) => stop(code),
  STAY_TOO_LONG: (_, code) => stop(code),
  STAY_TOO_FAR_AHEAD: (_, code) => stop(code),
  OCCUPANCY_INVALID: (_, code) => stop(code),
  CANCELLATION_RULES_INVALID: (_, code) => stop(code),
  TIER_LADDER_INVALID: (_, code) => stop(code),
  PROPERTY_NOT_FOUND: () => ({ kind: "sold_out" }),
  ROOM_TYPE_NOT_FOUND: () => ({ kind: "sold_out" }),
  RATE_PLAN_NOT_FOUND: () => ({ kind: "sold_out" }),
  HOLD_NOT_FOUND: () => ({ kind: "expired" }),
  HOLD_EXPIRED: () => ({ kind: "expired" }),
  HOLD_NOT_ACTIVE: () => ({ kind: "expired" }),
  BOOKING_NOT_FOUND: (_, code) => stop(code),
  PROFILE_NOT_FOUND: (_, code) => stop(code),
  RATE_NOT_AVAILABLE: () => ({ kind: "sold_out" }),
  INVENTORY_UNAVAILABLE: () => ({ kind: "sold_out" }),
  INVENTORY_BELOW_ALLOCATED: (_, code) => stop(code),
  BOOKING_STATE_INVALID: (details) => ({ kind: "settled", bookingId: id(details) }),
  CANCELLATION_NOT_ALLOWED: (_, code) => stop(code),
  PAYMENT_IN_PROGRESS: (details) => ({ kind: "in_progress", bookingId: id(details) }),
  PAYMENT_ATTEMPTS_EXHAUSTED: () => ({ kind: "failed", reason: "attempts_exhausted" }),
  PRICE_CHANGED: (details) => ({
    kind: "price_changed",
    totalYen: Number.isSafeInteger(details.totalYen) ? (details.totalYen as number) : null,
  }),
  CONFLICT: (_, code) => again(code),
  PAYMENT_DECLINED: (_, code) => again(code),
  PAYMENT_TIMEOUT: (_, code) => again(code),
  PAYMENT_ERROR: (_, code) => again(code),
  HOLD_LIMIT_REACHED: () => ({ kind: "hold_limit" }),
  UNSUPPORTED_MEDIA_TYPE: (_, code) => stop(code),
  ADMIN_ACCESS_DENIED: (_, code) => stop(code),
  INTERNAL: (_, code) => again(code),
};

function declineCode(value: string): DeclineCode {
  return (DECLINE_REASONS as readonly string[]).includes(value) ? (value as DeclineCode) : "other";
}

function failedReason(value: string): BookingCancellationCode {
  return (FAILED_REASONS as readonly string[]).includes(value) ? (value as BookingCancellationCode) : "provider_error";
}

/** What the page shows for an answer of POST /bookings or POST /bookings/:id/payment. */
export function screenFor(answer: ApiAnswer, origin: string): Answered {
  if (answer.kind === "network") return { screen: { kind: "network" }, booking: null, holdExpiresAt: null };
  if (answer.kind === "error") {
    return { screen: ERROR_SCREENS[answer.code](answer.details, answer.code), booking: null, holdExpiresAt: null };
  }
  const { result } = answer;
  const { booking } = result;
  const bookingId = booking.id;
  switch (result.outcome) {
    case "confirmed":
      return { screen: { kind: "confirmed", bookingId }, booking, holdExpiresAt: null };
    case "action_required": {
      const { action } = result;
      const screen: Screen =
        action.type === "qr"
          ? { kind: "qr", bookingId, data: action.data, openUrl: sameSiteUrl(action.data, origin) }
          : sameSiteRedirect(bookingId, action.url, origin);
      return { screen, booking, holdExpiresAt: result.holdExpiresAt };
    }
    case "declined":
      return {
        screen: {
          kind: "declined",
          bookingId,
          declineCode: declineCode(result.declineCode),
          attemptsLeft: Math.max(0, result.attemptsLeft),
        },
        booking,
        holdExpiresAt: result.holdExpiresAt,
      };
    case "pending":
      return {
        screen: { kind: "pending", bookingId, reason: result.reason === "timeout" ? "timeout" : "provider_error" },
        booking,
        holdExpiresAt: result.holdExpiresAt,
      };
    case "failed":
      return { screen: { kind: "failed", reason: failedReason(result.reason) }, booking, holdExpiresAt: null };
  }
}

function sameSiteRedirect(bookingId: string, url: string, origin: string): Screen {
  const path = sameSiteUrl(url, origin);
  return path ? { kind: "redirect", bookingId, url: path } : { kind: "action_blocked", bookingId };
}
