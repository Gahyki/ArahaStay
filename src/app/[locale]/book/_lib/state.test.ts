import { describe, expect, it } from "vitest";
import { holdPageState, isId, providerReturnOf, returnPageState } from "./state";

const now = new Date("2028-02-27T06:00:00.000Z");
const holdId = "0b6f3c3e-8e0b-4c39-9a8e-0a5b2f2c1d11";
const bookingId = "5d1f7a52-1c2b-4f1f-8a33-2f9d4e6b7c80";
const hold = (status: "active" | "converted" | "released", minutes = 10) => ({
  id: holdId,
  status,
  expiresAt: new Date(now.getTime() + minutes * 60_000),
});
const booking = (status: "pending" | "confirmed" | "cancelled" | "checked_in", other = false) => ({
  id: bookingId,
  holdId: other ? "11111111-1111-4111-8111-111111111111" : holdId,
  status,
  cancellation: status === "cancelled" ? ({ code: "attempts_exhausted" } as never) : null,
});

describe("the booking page", () => {
  it("opens step 3 for an active hold", () => {
    expect(holdPageState(hold("active"), null, now)).toEqual({ kind: "open", bookingId: null });
  });

  it("shows the expired panel for a missing, released or timed-out hold", () => {
    expect(holdPageState(null, null, now)).toEqual({ kind: "expired" });
    expect(holdPageState(hold("released"), null, now)).toEqual({ kind: "expired" });
    expect(holdPageState(hold("active", 0), null, now)).toEqual({ kind: "expired" });
    expect(holdPageState(hold("active", -1), null, now)).toEqual({ kind: "expired" });
  });

  it("tells the guest a used hold is already booked", () => {
    expect(holdPageState(hold("converted"), null, now)).toEqual({ kind: "used" });
  });

  it("goes on with a pending booking of this hold, payment only", () => {
    expect(holdPageState(hold("active"), booking("pending"), now)).toEqual({ kind: "open", bookingId });
  });

  it("opens the confirmation or the failure for a settled booking of this hold", () => {
    expect(holdPageState(hold("converted"), booking("confirmed"), now)).toEqual({ kind: "confirmed", bookingId });
    expect(holdPageState(hold("converted"), booking("checked_in"), now)).toEqual({ kind: "confirmed", bookingId });
    expect(holdPageState(hold("released"), booking("cancelled"), now)).toEqual({
      kind: "failed",
      reason: "attempts_exhausted",
    });
  });

  it("ignores a booking of another hold", () => {
    expect(holdPageState(hold("active"), booking("confirmed", true), now)).toEqual({ kind: "open", bookingId: null });
  });
});

describe("the wallet return page opened again", () => {
  it("shows a booking only to the browser that holds its hold", () => {
    expect(returnPageState(booking("confirmed"), [])).toEqual({ kind: "check_email" });
    expect(returnPageState(null, [holdId])).toEqual({ kind: "check_email" });
    expect(returnPageState(booking("confirmed"), [holdId])).toEqual({ kind: "confirmed", bookingId });
    expect(returnPageState(booking("pending"), [holdId])).toEqual({ kind: "pay", holdId, bookingId });
    expect(returnPageState(booking("cancelled"), [holdId])).toEqual({ kind: "failed", reason: "attempts_exhausted" });
  });
});

describe("the provider's query", () => {
  it("is forwarded as string pairs, unchanged", () => {
    expect(providerReturnOf({ pg_token: "abc 123", tid: "T1", partner_order_id: "SEED", empty: "" })).toEqual({
      pg_token: "abc 123",
      tid: "T1",
      partner_order_id: "SEED",
      empty: "",
    });
    expect(providerReturnOf({ a: ["1", "2"], skip: undefined })).toEqual({ a: "2" });
    expect(providerReturnOf({})).toEqual({});
  });

  it("ids are lower-case UUIDs only", () => {
    expect(isId(holdId)).toBe(true);
    expect(isId(holdId.toUpperCase())).toBe(false);
    expect(isId("return")).toBe(false);
    expect(isId(`${holdId}'`)).toBe(false);
    expect(isId(undefined)).toBe(false);
  });
});
