import { describe, expect, it } from "vitest";
import { apiUrl, type BookingRequest, releaseHold, sendBookingRequest } from "./booking-api";

type Call = { url: string; init: RequestInit };

function fake(respond: () => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetcher = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond();
  };
  return { calls, fetcher };
}

const request: BookingRequest = {
  path: "/bookings",
  body: {
    holdId: "h",
    guest: { givenName: "美玲" },
    payment: { method: "card", token: "tok_mock_1" },
    acceptTerms: true,
  },
  mockPayment: "decline",
};

describe("sendBookingRequest", () => {
  it("posts JSON with the page's locale and the force switch header", async () => {
    const { calls, fetcher } = fake(() => Response.json({ data: { outcome: "confirmed", booking: { id: "b" } } }));
    const answer = await sendBookingRequest(request, "zh-TW", fetcher);
    expect(answer).toEqual({ kind: "result", result: { outcome: "confirmed", booking: { id: "b" } } });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("/api/hotel/bookings?locale=zh-TW");
    expect(calls[0]?.init.method).toBe("POST");
    expect(calls[0]?.init.headers).toEqual({
      "content-type": "application/json",
      accept: "application/json",
      "x-mock-payment": "decline",
    });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(request.body);
  });

  it("sends no force switch header on re-checks", async () => {
    const { calls, fetcher } = fake(() => Response.json({ data: { outcome: "pending" } }));
    await sendBookingRequest({ path: "/bookings/b/payment", body: {}, mockPayment: null }, "en", fetcher);
    expect(calls[0]?.url).toBe("/api/hotel/bookings/b/payment?locale=en");
    expect(Object.keys(calls[0]?.init.headers ?? {})).not.toContain("x-mock-payment");
  });

  it("reads TheHotel's error envelope", async () => {
    const { fetcher } = fake(() =>
      Response.json(
        { error: { code: "PRICE_CHANGED", message: "…", details: { quotedTotal: 2, total: 1, currency: "JPY" } } },
        { status: 409 },
      ),
    );
    expect(await sendBookingRequest(request, "en", fetcher)).toEqual({
      kind: "error",
      code: "PRICE_CHANGED",
      details: { quotedTotal: 2, total: 1, currency: "JPY" },
    });
  });

  it.each([
    ["a dropped connection", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["a proxy's HTML page", () => new Response("<html>502</html>", { status: 502 })],
    ["an unknown error code", () => Response.json({ error: { code: "NOPE" } }, { status: 500 })],
    ["a 200 without a result", () => Response.json({ data: null })],
  ])("treats %s as no answer", async (_name, respond) => {
    const { fetcher } = fake(respond as () => Promise<Response>);
    expect(await sendBookingRequest(request, "en", fetcher)).toEqual({ kind: "network" });
  });

  it("builds API URLs under /api/hotel", () => {
    expect(apiUrl("/holds/x", "ko")).toBe("/api/hotel/holds/x?locale=ko");
  });

  it("releases a hold with DELETE", async () => {
    const { calls, fetcher } = fake(() => Response.json({ data: { holdId: "h-1", status: "released" } }));
    await expect(releaseHold("h-1", "ja", fetcher)).resolves.toBeNull();
    expect(calls[0]?.url).toBe("/api/hotel/holds/h-1?locale=ja");
    expect(calls[0]?.init.method).toBe("DELETE");
  });

  it.each([
    ["a payment in progress", 409, "PAYMENT_IN_PROGRESS", "PAYMENT_IN_PROGRESS"],
    ["a hold already booked or released", 409, "HOLD_NOT_ACTIVE", "HOLD_NOT_ACTIVE"],
    ["a hold that does not exist", 404, "HOLD_NOT_FOUND", null],
  ])("tells when TheHotel kept the hold: %s", async (_name, status, code, kept) => {
    const { fetcher } = fake(() => Response.json({ error: { code, message: "…" } }, { status }));
    expect(await releaseHold("h-1", "en", fetcher)).toBe(kept);
  });

  it.each([
    ["a dropped connection", () => Promise.reject(new TypeError("offline"))],
    ["a proxy's HTML page", () => new Response("<html>502</html>", { status: 502 })],
  ])("treats %s as not released, without throwing", async (_name, respond) => {
    const { fetcher } = fake(respond as () => Promise<Response>);
    expect(await releaseHold("h-1", "en", fetcher)).toBe("network");
  });
});
