import type { BookingCancellationCode } from "@gahyki/thehotel";
import type { DeclineCode, ErrorCode, HotelErrorDetails } from "@gahyki/thehotel/client";
import type { Amount } from "@/lib/price";
import { sameSiteUrl } from "./action-url";
import type { ApiAnswer, BookingRequest, WireBooking } from "./booking-api";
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
  /** The guest finishes at the provider's (same-site) page; `follow` false when the page opens on it (Back, reload). */
  | { kind: "redirect"; bookingId: string; url: string; follow: boolean }
  /** A code to scan, re-checked every 3 s; `openUrl` when the code is a same-site page the guest may open. */
  | { kind: "qr"; bookingId: string; data: string; openUrl: string | null }
  /** The provider asked to go somewhere off-site: never followed. */
  | { kind: "action_blocked"; bookingId: string }
  /** Still open at the provider, whose page only the hold's browser is given (a wallet's return elsewhere). */
  | { kind: "unfinished"; bookingId: string }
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
  | { kind: "price_changed"; total: Amount | null }
  | { kind: "sold_out" }
  | { kind: "fields"; errors: FieldErrors }
  /** The booking was settled meanwhile (BOOKING_STATE_INVALID): open its confirmation page. */
  | { kind: "settled"; bookingId: string | null }
  /** Anything else: the code's message; `retry` when sending the same request again is safe and may work. */
  | { kind: "error"; code: ErrorCode; retry: boolean };

export interface Answered {
  screen: Screen;
  /** The booking a result was about, for the next request. */
  booking: WireBooking | null;
  /** Where the countdown ends: TheHotel's payBefore, the last moment paying is sure to work (by the hold's expiry). */
  payBefore: string | null;
}

const terminal = new Set<Screen["kind"]>(["failed", "expired", "price_changed", "sold_out"]);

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
    total:
      Number.isSafeInteger(details.total) && typeof details.currency === "string"
        ? { amount: details.total as number, currency: details.currency }
        : null,
  }),
  CONFLICT: (_, code) => again(code),
  PAYMENT_DECLINED: (_, code) => again(code),
  PAYMENT_TIMEOUT: (_, code) => again(code),
  PAYMENT_ERROR: (_, code) => again(code),
  // Only POST /holds answers it; the property page shows it.
  HOLD_LIMIT_REACHED: (_, code) => stop(code),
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

/**
 * What the page shows for an answer of POST /bookings or POST /bookings/:id/payment. `follow` false: a redirect is
 * offered as a link, not opened, as when the page opens on an action the guest already left (Back from a wallet).
 */
export function screenFor(answer: ApiAnswer, origin: string, follow = true): Answered {
  if (answer.kind === "network") return { screen: { kind: "network" }, booking: null, payBefore: null };
  if (answer.kind === "error") {
    return { screen: ERROR_SCREENS[answer.code](answer.details, answer.code), booking: null, payBefore: null };
  }
  const { result } = answer;
  const { booking } = result;
  const bookingId = booking.id;
  switch (result.outcome) {
    case "confirmed":
      return { screen: { kind: "confirmed", bookingId }, booking, payBefore: null };
    case "action_required": {
      const { action } = result;
      const screen: Screen = !action
        ? { kind: "unfinished", bookingId }
        : action.type === "qr"
          ? { kind: "qr", bookingId, data: action.data, openUrl: sameSiteUrl(action.data, origin) }
          : sameSiteRedirect(bookingId, action.url, origin, follow);
      return { screen, booking, payBefore: result.payBefore };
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
        payBefore: result.payBefore,
      };
    case "pending":
      return {
        screen: { kind: "pending", bookingId, reason: result.reason === "timeout" ? "timeout" : "provider_error" },
        booking,
        payBefore: result.payBefore,
      };
    case "failed":
      return { screen: { kind: "failed", reason: failedReason(result.reason) }, booking, payBefore: null };
  }
}

function sameSiteRedirect(bookingId: string, url: string, origin: string, follow: boolean): Screen {
  const checked = sameSiteUrl(url, origin);
  return checked ? { kind: "redirect", bookingId, url: checked, follow } : { kind: "action_blocked", bookingId };
}

/**
 * Asks where a booking's payment stands: TheHotel resends an unsettled attempt with its own key and answers a
 * declined one from the booking, without a new attempt. `handover`: a browser without the booking's hold (a wallet
 * sent the guest back to another one) may only hand the provider's return over, so that is sent again instead.
 */
export function recheckRequest(bookingId: string, handover: BookingRequest | null = null): BookingRequest {
  return handover ?? { path: `/bookings/${bookingId}/payment`, body: {}, mockPayment: null };
}

/**
 * What Check again (or Try again) sends: after no answer or a retryable error, the very same request, since the
 * server may or may not have run it; otherwise a re-check of the booking, or the last request while none is known.
 */
export function checkAgainRequest(
  screen: Screen,
  last: BookingRequest | null,
  bookingId: string | null,
  handover: BookingRequest | null = null,
): BookingRequest | null {
  if ((screen.kind === "network" || screen.kind === "error") && last) return last;
  const id = bookingId ?? ("bookingId" in screen ? screen.bookingId : null);
  return id ? recheckRequest(id, handover) : last;
}

/**
 * Where the countdown ends as the page opens: the payBefore of the booking the server read (`initialAnswer`), which may
 * come before the hold's expiry, else the hold's `expiresAt`.
 */
export function openingCountdownEnd(expiresAt: string | null, answer?: ApiAnswer): number | null {
  const payBefore = answer?.kind === "result" && "payBefore" in answer.result ? answer.result.payBefore : null;
  const end = payBefore ?? expiresAt;
  return end ? Date.parse(end) : null;
}

export interface HoldEnd {
  /** A booking request went out. */
  sent: boolean;
  /** A request is in flight: the page waits for its answer. */
  inFlight: boolean;
  /** This end already sent its re-check. */
  rechecked: boolean;
}

/**
 * What the page does once the hold countdown has run out. The countdown is the page's own estimate: once a payment
 * was sent, TheHotel may have extended the hold and may still confirm a late success, so the page asks it (`recheck`,
 * once per end) or keeps the screen whose Check again asks it (`keep`) rather than declare the hold over (`expire`).
 * It is asked again after every render from then on, so the answer to a request in flight at the end gets the same
 * choice when it lands. A decline leaves nothing in flight: TheHotel ends that hold at payBefore, where the countdown
 * ends, and its rooms are on sale from then.
 */
export function atHoldEnd(screen: Screen | null, end: HoldEnd): "expire" | "keep" | "recheck" {
  if (end.inFlight) return "keep";
  if (!end.sent || screen === null) return "expire";
  const recheck = end.rechecked ? "keep" : "recheck";
  switch (screen.kind) {
    case "pending":
    case "in_progress":
    case "action_blocked":
    case "unfinished":
      return recheck;
    case "redirect":
      return screen.follow ? "keep" : recheck;
    case "network":
    case "qr":
      return "keep";
    case "error":
      return screen.retry ? "keep" : "expire";
    case "declined":
    case "fields":
      return "expire";
    default:
      return "keep";
  }
}
