import { type BookingApi, type BookingApiEvent, createBookingApi, errorResponse } from "@gahyki/thehotel/http";
import { cookies } from "next/headers";
import { after } from "next/server";
import { adminGuard } from "@/lib/admin-access/guard";
import { isId } from "@/lib/ids";
import { paymentsFor } from "@/payments";
import { declinedAnswer, redactAnswer } from "@/server/booking-answers";
import { HOLD_COOKIE, holdCookieOptions, readHoldIds, withHoldId } from "@/server/hold-cookie";
import { releaseReplacedHolds } from "@/server/hold-replace";
import { isSameActiveHold } from "@/server/hold-reuse";
import { hotel } from "@/server/hotel";
import { settleBooking } from "@/server/jobs";
import { peekJsonObject } from "@/server/json-body";
import { findBooking, findHold } from "@/server/load";

export const dynamic = "force-dynamic";

const BASE = "/api/hotel";
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

let api: BookingApi | undefined;

// Built on the first request, so `next build` never runs it.
function bookingApi(): BookingApi {
  api ??= createBookingApi({ deps: hotel, payments: paymentsFor, adminGuard, basePath: BASE, onChange });
  return api;
}

// Runs after the write commits and before the response leaves; Next adds the cookie to the response.
async function onChange(event: BookingApiEvent, request: Request): Promise<void> {
  if (event.type === "hold_created") {
    const jar = await cookies();
    jar.set(HOLD_COOKIE, withHoldId(jar.get(HOLD_COOKIE)?.value, event.holdId), holdCookieOptions(request));
  }
  if (event.type === "booking_changed") after(() => settleBooking(event.bookingId));
}

type Route = { kind: "holds" } | { kind: "bookings" } | { kind: "payment"; bookingId: string } | { kind: "other" };

function routeOf(request: Request): Route {
  if (request.method !== "POST") return { kind: "other" };
  const path = new URL(request.url).pathname.slice(BASE.length).replace(/\/$/, "");
  if (path === "/holds") return { kind: "holds" };
  if (path === "/bookings") return { kind: "bookings" };
  const bookingId = path.match(/^\/bookings\/([^/]+)\/payment$/)?.[1];
  return bookingId && isId(bookingId) ? { kind: "payment", bookingId } : { kind: "other" };
}

const json = (data: unknown, status = 200) =>
  Response.json({ data }, { status, headers: { "cache-control": "no-store" } });

type Body = Readonly<Record<string, unknown>> | null;

/** Answers that must not reach TheHotel: a re-check after a decline, and a hold this browser already has. */
async function answeredHere(route: Route, body: Body, holdIds: readonly string[]): Promise<Response | null> {
  if (!body) return null;
  if (route.kind === "payment") {
    if ("payment" in body) return null;
    const booking = await findBooking(hotel, route.bookingId);
    const declined = booking && declinedAnswer(booking, hotel.settings.maxPaymentDeclines);
    return declined ? json(declined) : null;
  }
  if (route.kind === "holds") {
    const now = hotel.clock.now();
    // After Back from step 3, Book again would otherwise meet this browser's own hold and hear the room is gone.
    const holds = await Promise.all(holdIds.map((id) => findHold(hotel, id)));
    const own = holds.findLast((hold) => hold !== null && isSameActiveHold(hold, body, now));
    return own ? json(own) : null;
  }
  return null;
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
    return errorResponse(error);
  }
  const route = routeOf(request);
  const holdIds = route.kind === "other" ? [] : readHoldIds((await cookies()).get(HOLD_COOKIE)?.value);
  const failed = (error: unknown) =>
    console.error(
      `booking API ${request.method} ${route.kind} check failed: ${error instanceof Error ? error.name : "unknown"}`,
    );
  const reads = route.kind === "payment" || (route.kind === "holds" && holdIds.length > 0);
  const body = reads ? await peekJsonObject(request) : null;
  let early: Response | null;
  try {
    early = await answeredHere(route, body, holdIds);
  } catch (error) {
    failed(error);
    return errorResponse(error);
  }
  if (early) return early;
  // Another plan, party or dates of a room this browser holds (Back from step 3): the new hold replaces the old one.
  const again = route.kind === "holds" && body ? request.clone() : null;
  let response = await current.handle(request);
  if (again && body && (await refusedForRoom(response))) {
    try {
      if (await releaseReplacedHolds(hotel, holdIds, body)) response = await current.handle(again);
    } catch (error) {
      failed(error);
    }
  }
  if (response.status >= 500) {
    // TheHotel answers INTERNAL without a log line. The method and route say where; never a body, a guest or an id.
    const path = new URL(request.url).pathname.replace(ID, ":id");
    console.error(`booking API ${request.method} ${path} answered ${response.status}`);
  }
  if ((route.kind === "bookings" || route.kind === "payment") && response.ok) {
    const redacted = redactAnswer(await response.json(), holdIds) as { data: unknown };
    return json(redacted.data, response.status);
  }
  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
