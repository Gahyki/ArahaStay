import { describe, expect, it } from "vitest";
import { holdPageState, providerReturnOf, returnPageState } from "./state";

const now = new Date("2028-02-27T06:00:00.000Z");
const holdId = "0b6f3c3e-8e0b-4c39-9a8e-0a5b2f2c1d11";
const bookingId = "5d1f7a52-1c2b-4f1f-8a33-2f9d4e6b7c80";
type HoldOf = Parameters<typeof holdPageState>[0] & object;
const hold = (status: "active" | "converted" | "released", minutes = 10, more: Partial<HoldOf> = {}): HoldOf => ({
  id: holdId,
  status,
  expiresAt: new Date(now.getTime() + minutes * 60_000),
  priceChanged: false,
  releaseReason: status === "released" ? "guest_abandoned" : null,
  quote: { total: 33_000, currency: "JPY" } as HoldOf["quote"],
  ...more,
});
// This browser's signed cookie has the hold.
const state = (h: HoldOf | null, b: ReturnType<typeof booking> | null) => holdPageState(h, b, now, true);
const booking = (status: "pending" | "confirmed" | "cancelled" | "checked_in", other = false) => ({
  id: bookingId,
  holdId: other ? "11111111-1111-4111-8111-111111111111" : holdId,
  status,
  cancellation: status === "cancelled" ? ({ code: "attempts_exhausted" } as never) : null,
  confirmedAt: status === "pending" || status === "cancelled" ? null : now,
});
// Confirmed, then cancelled by staff.
const staffCancelled = () => ({
  ...booking("cancelled"),
  cancellation: { code: "staff_cancelled" } as never,
  confirmedAt: now,
});

describe("the booking page", () => {
  it("opens step 3 for an active hold", () => {
    expect(state(hold("active"), null)).toEqual({ kind: "open", bookingId: null });
  });

  it("shows the expired panel for a missing, released or timed-out hold", () => {
    expect(state(null, null)).toEqual({ kind: "expired" });
    expect(state(hold("released"), null)).toEqual({ kind: "expired" });
    expect(state(hold("active", 0), null)).toEqual({ kind: "expired" });
    expect(state(hold("active", -1), null)).toEqual({ kind: "expired" });
  });

  it("tells the guest a used hold is already booked", () => {
    expect(state(hold("converted"), null)).toEqual({ kind: "used" });
  });

  it("goes on with a pending booking of this hold, payment only", () => {
    expect(state(hold("active"), booking("pending"))).toEqual({ kind: "open", bookingId });
  });

  it("opens the confirmation or the failure for a settled booking of this hold", () => {
    expect(state(hold("converted"), booking("confirmed"))).toEqual({ kind: "confirmed", bookingId });
    expect(state(hold("converted"), booking("checked_in"))).toEqual({ kind: "confirmed", bookingId });
    expect(state(hold("released"), booking("cancelled"))).toEqual({
      kind: "failed",
      reason: "attempts_exhausted",
    });
    // It was made, so the confirmation page says it was cancelled since; staff can cancel a pending one too.
    expect(state(hold("converted"), staffCancelled())).toEqual({ kind: "confirmed", bookingId });
    expect(state(hold("released"), { ...staffCancelled(), confirmedAt: null })).toEqual({
      kind: "failed",
      reason: "staff_cancelled",
    });
  });

  it("ignores a booking of another hold", () => {
    expect(state(hold("active"), booking("confirmed", true))).toEqual({ kind: "open", bookingId: null });
  });

  it("sends the guest back to choose again once the price moved, before they type their details", () => {
    expect(state(hold("active", 10, { priceChanged: true }), null)).toEqual({
      kind: "price_changed",
      total: { amount: 33_000, currency: "JPY" },
      holdId,
    });
    // POST /bookings already gave it back.
    expect(state(hold("released", 10, { releaseReason: "price_changed" }), null)).toEqual({
      kind: "price_changed",
      total: { amount: 33_000, currency: "JPY" },
      holdId: null,
    });
    expect(state(hold("active", 0, { priceChanged: true }), null)).toEqual({ kind: "expired" });
  });

  it("opens nothing of the hold for a browser without it, as TheHotel's API refuses it there", () => {
    const stranger = (h: HoldOf, b: ReturnType<typeof booking> | null = null) => holdPageState(h, b, now, false);
    expect(stranger(hold("active"))).toEqual({ kind: "expired" });
    expect(stranger(hold("active"), booking("pending"))).toEqual({ kind: "expired" });
    expect(stranger(hold("active", 10, { priceChanged: true }))).toEqual({ kind: "expired" });
    expect(stranger(hold("released"), booking("cancelled"))).toEqual({ kind: "expired" });
    expect(stranger(hold("converted"), booking("confirmed"))).toEqual({ kind: "used" });
  });
});

describe("the wallet return page opened again", () => {
  it("shows a booking only to the browser that holds its hold", () => {
    expect(returnPageState(booking("confirmed"), [])).toEqual({ kind: "check_email" });
    expect(returnPageState(null, [holdId])).toEqual({ kind: "check_email" });
    expect(returnPageState(booking("confirmed"), [holdId])).toEqual({ kind: "confirmed", bookingId });
    expect(returnPageState(booking("pending"), [holdId])).toEqual({ kind: "pay", holdId, bookingId });
    expect(returnPageState(booking("cancelled"), [holdId])).toEqual({ kind: "failed", reason: "attempts_exhausted" });
    expect(returnPageState(staffCancelled(), [holdId])).toEqual({ kind: "confirmed", bookingId });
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
});
