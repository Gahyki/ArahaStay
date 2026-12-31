import { HotelError } from "@gahyki/thehotel";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorCodeOf, logApiError } from "./error-log";

afterEach(() => vi.restoreAllMocks());

describe("API error log", () => {
  it("names the method, the route with ids as :id and the error, never its text", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const id = "0190a6f2-7c1e-7000-8000-00000000000A";
    const request = new Request(`http://127.0.0.1/api/hotel/bookings/${id}/payment?locale=ja`, { method: "POST" });
    logApiError(new TypeError("guest Emily Carter, emily@example.com"), request);
    expect(log.mock.calls.map((call) => call.join(" "))).toEqual([
      "booking API POST /api/hotel/bookings/:id/payment failed: TypeError",
    ]);
  });

  it("gives TheHotel's code, an error's name, or unknown", () => {
    expect(errorCodeOf(new HotelError("INTERNAL", "relation Booking: guest Emily"))).toBe("INTERNAL");
    expect(errorCodeOf(new RangeError("Emily"))).toBe("RangeError");
    expect(errorCodeOf("Emily")).toBe("unknown");
  });
});
