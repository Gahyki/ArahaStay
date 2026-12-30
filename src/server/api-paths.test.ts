import { describe, expect, it } from "vitest";
import { bookingRouteOf } from "./api-paths";

const BASE = "/api/hotel";
const id = "0190a6f2-7c1e-7000-8000-000000000001";
const route = (pathname: string, method = "POST") => bookingRouteOf(method, pathname, BASE);

describe("the booking API routes the site handles", () => {
  it("are POST /holds, POST /bookings and POST /bookings/:id/payment", () => {
    expect(route(`${BASE}/holds`)).toBe("holds");
    expect(route(`${BASE}/bookings`)).toBe("bookings");
    expect(route(`${BASE}/bookings/${id}/payment`)).toBe("payment");
    expect(route(`${BASE}/holds`, "GET")).toBe("other");
    expect(route(`${BASE}/bookings/${id}/payment`, "PUT")).toBe("other");
    expect(route(`${BASE}/holds/${id}`)).toBe("other");
    expect(route(`${BASE}/admin/bookings/${id}/cancel`)).toBe("other");
    expect(route("/api/hotelx/holds")).toBe("other");
  });

  it("follow TheHotel's one spelling: no empty segment, fixed segments as written", () => {
    expect(route(`${BASE}/holds/`)).toBe("other");
    expect(route(`${BASE}//holds`)).toBe("other");
    expect(route(`${BASE}/bookings/`)).toBe("other");
    expect(route(`${BASE}/bookings//payment`)).toBe("other");
    expect(route(`${BASE}/bookings/${id}/payment/`)).toBe("other");
    expect(route(`${BASE}/%68olds`)).toBe("other");
    expect(route(`${BASE}/bookings/${id}/%70ayment`)).toBe("other");
  });

  it("take the id as TheHotel decodes it, so an encoded or upper-case id is still the payment route", () => {
    expect(route(`${BASE}/bookings/%30${id.slice(1)}/payment`)).toBe("payment");
    expect(route(`${BASE}/bookings/${id.toUpperCase()}/payment`)).toBe("payment");
    expect(route(`${BASE}/bookings/%E0%A4%A/payment`)).toBe("other");
  });
});
