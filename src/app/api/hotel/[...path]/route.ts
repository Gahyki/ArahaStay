import { clientKeyFor } from "@gahyki/thehotel";
import {
  type BookingApi,
  type BookingApiEvent,
  createBookingApi,
  errorResponse,
  type GuestAccess,
} from "@gahyki/thehotel/http";
import { isLocale, type Locale, negotiateLocale } from "@gahyki/thehotel/i18n";
import { cookies } from "next/headers";
import { after } from "next/server";
import { adminGuard } from "@/lib/admin-access/guard";
import { paymentsFor } from "@/payments";
import { bookingRouteOf } from "@/server/api-paths";
import { redactAnswer } from "@/server/booking-answers";
import { allowsGuest } from "@/server/guest-access";
import { HOLD_COOKIE, holdCookieOptions, readHoldIds, withHoldId } from "@/server/hold-cookie";
import { releaseReplacedHolds } from "@/server/hold-replace";
import { isSameActiveHold } from "@/server/hold-reuse";
import { hotel } from "@/server/hotel";
import { settleBooking } from "@/server/jobs";
import { peekJsonObject } from "@/server/json-body";
import { findHold, findHoldIdOfBooking } from "@/server/load";

export const dynamic = "force-dynamic";

const BASE = "/api/hotel";
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

let api: BookingApi | undefined;

// Built on the first request, so `next build` never runs it.
function bookingApi(): BookingApi {
  api ??= createBookingApi({ deps: hotel, payments: paymentsFor, adminGuard, guestAccess, basePath: BASE, onChange });
  return api;
}

const ownHoldIds = async () => readHoldIds((await cookies()).get(HOLD_COOKIE)?.value);

// TheHotel asks before it loads a hold or booking a public route names.
async function guestAccess(access: GuestAccess): Promise<boolean> {
  return allowsGuest(access, await ownHoldIds(), (bookingId) => findHoldIdOfBooking(hotel, bookingId));
}

// Runs after the write commits and before the response leaves; Next adds the cookie to the response.
async function onChange(event: BookingApiEvent, request: Request): Promise<void> {
  if (event.type === "hold_created") {
    const jar = await cookies();
    jar.set(HOLD_COOKIE, withHoldId(jar.get(HOLD_COOKIE)?.value, event.holdId), holdCookieOptions(request));
  }
  if (event.type === "booking_changed") after(() => settleBooking(event.bookingId));
}

// TheHotel's own choice: ?locale=, else Accept-Language.
function localeOf(request: Request): Locale {
  const asked = new URL(request.url).searchParams.get("locale");
  return isLocale(asked) ? asked : negotiateLocale(request.headers.get("accept-language"));
}

const json = (data: unknown, status = 200) =>
  Response.json({ data }, { status, headers: { "cache-control": "no-store" } });

/** After Back from step 3, Book again would otherwise meet this browser's own hold and hear the room is gone. */
async function ownSameHold(
  body: Readonly<Record<string, unknown>>,
  holdIds: readonly string[],
): Promise<Response | null> {
  const now = hotel.clock.now();
  const holds = await Promise.all(holdIds.map((id) => findHold(hotel, id)));
  const own = holds.findLast((hold) => hold !== null && isSameActiveHold(hold, body, now));
  return own ? json(own) : null;
}

const REPLACEABLE = new Set(["INVENTORY_UNAVAILABLE", "HOLD_LIMIT_REACHED"]);

/** TheHotel refused a new hold for want of rooms or of the client's hold cap, which this browser's own holds may use. */
async function refusedForRoom(response: Response): Promise<boolean> {
  if (response.status !== 409 && response.status !== 429) return false;
  const answer: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  const code = (answer as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === "string" && REPLACEABLE.has(code);
}

async function handle(request: Request): Promise<Response> {
  let current: BookingApi;
  try {
    current = bookingApi();
  } catch (error) {
    console.error("The booking API could not start:", error instanceof Error ? error.message : error);
    return errorResponse(error, localeOf(request));
  }
  const route = bookingRouteOf(request.method, new URL(request.url).pathname, BASE);
  const holdIds = route === "other" ? [] : await ownHoldIds();
  const body = route === "holds" && holdIds.length > 0 ? await peekJsonObject(request) : null;
  if (body) {
    try {
      const own = await ownSameHold(body, holdIds);
      if (own) return own;
    } catch (error) {
      console.error(`booking API POST holds check failed: ${error instanceof Error ? error.name : "unknown"}`);
      return errorResponse(error, localeOf(request));
    }
  }
  // Another plan, party or dates of a room this browser holds (Back from step 3): the new hold replaces the old one.
  const again = body ? request.clone() : null;
  let response = await current.handle(request);
  if (again && body && (await refusedForRoom(response))) {
    try {
      const clientKey = clientKeyFor(request.headers, hotel.settings);
      if (await releaseReplacedHolds(hotel, holdIds, body, clientKey)) response = await current.handle(again);
    } catch (error) {
      console.error(`booking API POST holds check failed: ${error instanceof Error ? error.name : "unknown"}`);
    }
  }
  if (response.status >= 500) {
    // TheHotel answers INTERNAL without a log line. The method and route say where; never a body, a guest or an id.
    const path = new URL(request.url).pathname.replace(ID, ":id");
    console.error(`booking API ${request.method} ${path} answered ${response.status}`);
  }
  // A wallet's return may come from another browser (guestAccess lets only it in there): see redactAnswer.
  if (route === "payment" && response.ok) {
    const redacted = redactAnswer(await response.json(), holdIds) as { data: unknown };
    return json(redacted.data, response.status);
  }
  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
