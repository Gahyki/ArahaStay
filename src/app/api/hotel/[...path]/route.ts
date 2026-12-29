import { type BookingApi, type BookingApiEvent, createBookingApi, errorResponse } from "@gahyki/thehotel/http";
import { cookies } from "next/headers";
import { after } from "next/server";
import { adminGuard } from "@/lib/admin-access/guard";
import { paymentsFor } from "@/payments";
import { HOLD_COOKIE, holdCookieOptions, withHoldId } from "@/server/hold-cookie";
import { hotel } from "@/server/hotel";
import { settleBooking } from "@/server/jobs";

export const dynamic = "force-dynamic";

let api: BookingApi | undefined;

// Built on the first request, so `next build` never runs it.
function bookingApi(): BookingApi {
  api ??= createBookingApi({ deps: hotel, payments: paymentsFor, adminGuard, basePath: "/api/hotel", onChange });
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

async function handle(request: Request): Promise<Response> {
  let current: BookingApi;
  try {
    current = bookingApi();
  } catch (error) {
    console.error("The booking API could not start:", error instanceof Error ? error.message : error);
    return errorResponse(error);
  }
  return current.handle(request);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
