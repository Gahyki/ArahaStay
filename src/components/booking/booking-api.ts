import type { PlaceBookingResult, PublicBookingView } from "@gahyki/thehotel/booking";
import { ERROR_CODES, type ErrorCode, type HotelErrorDetails, type Locale } from "@gahyki/thehotel/client";
import { MOCK_PAYMENT_HEADER } from "./mock-payment";

/** A value as JSON carries it: dates become ISO strings. */
type Jsonified<T> = T extends string | number | boolean | null | undefined
  ? T
  : T extends Date
    ? string
    : T extends readonly (infer U)[]
      ? Jsonified<U>[]
      : T extends object
        ? { [K in keyof T]: Jsonified<T[K]> }
        : T;

type Wire = Jsonified<
  PlaceBookingResult<Omit<PublicBookingView, "guest" | "reference" | "holdId"> & { holdId?: string }>
>;
type WithoutAction<R> = R extends { outcome: "action_required"; action: infer A }
  ? Omit<R, "action"> & { action?: A }
  : R;

/**
 * The site's API answers name the guest and give the reference only to the hold's browser, and the hold's id only to
 * it or to the hold's page; an open payment's `action` goes only to them too (src/server/booking-answers.ts).
 */
export type WireResult = WithoutAction<Wire>;
export type WireBooking = WireResult["booking"];

/** A write the page may have to send again unchanged: after a network error it is resent as is. */
export interface BookingRequest {
  path: "/bookings" | `/bookings/${string}/payment`;
  body: Readonly<Record<string, unknown>>;
  /** The force switch for this request's authorize; null for re-checks. */
  mockPayment: string | null;
}

export type ApiAnswer =
  | { kind: "result"; result: WireResult }
  | { kind: "error"; code: ErrorCode; details: HotelErrorDetails }
  /** No usable answer (offline, timeout, a proxy's HTML page): the request may or may not have happened. */
  | { kind: "network" };

// Longer than any payment adapter may take (they answer `timeout` well before TheHotel's stale limit).
export const REQUEST_TIMEOUT_MS = 45_000;

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && (ERROR_CODES as readonly string[]).includes(value);
}

export function apiUrl(path: string, locale: Locale): string {
  return `/api/hotel${path}?locale=${encodeURIComponent(locale)}`;
}

export async function sendBookingRequest(
  request: BookingRequest,
  locale: Locale,
  fetcher: Fetch = fetch,
): Promise<ApiAnswer> {
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (request.mockPayment) headers[MOCK_PAYMENT_HEADER] = request.mockPayment;
  let json: unknown;
  let ok: boolean;
  try {
    const response = await fetcher(apiUrl(request.path, locale), {
      method: "POST",
      headers,
      body: JSON.stringify(request.body),
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    ok = response.ok;
    json = await response.json();
  } catch {
    return { kind: "network" };
  }
  if (ok && isObject(json) && isObject(json.data) && typeof json.data.outcome === "string") {
    return { kind: "result", result: json.data as WireResult };
  }
  if (!ok && isObject(json) && isObject(json.error) && isErrorCode(json.error.code)) {
    const details = isObject(json.error.details) ? (json.error.details as HotelErrorDetails) : {};
    return { kind: "error", code: json.error.code, details };
  }
  return { kind: "network" };
}

/**
 * Gives the rooms back before the guest picks another room: null once released (or when no such hold exists), else
 * why TheHotel kept it (PAYMENT_IN_PROGRESS, HOLD_NOT_ACTIVE once booked or released) or "network".
 */
export async function releaseHold(
  holdId: string,
  locale: Locale,
  fetcher: Fetch = fetch,
): Promise<ErrorCode | "network" | null> {
  try {
    const response = await fetcher(apiUrl(`/holds/${encodeURIComponent(holdId)}`, locale), {
      method: "DELETE",
      credentials: "same-origin",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return null;
    const json: unknown = await response.json();
    const code = isObject(json) && isObject(json.error) ? json.error.code : undefined;
    if (!isErrorCode(code)) return "network";
    return code === "HOLD_NOT_FOUND" ? null : code;
  } catch {
    return "network";
  }
}
