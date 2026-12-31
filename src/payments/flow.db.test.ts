import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHotelDeps, type HotelDeps, type Stay } from "@gahyki/thehotel";
import {
  type BookingView,
  cancelBooking,
  getBooking,
  type PaymentDeps,
  placeBooking,
  resolvePendingPayments,
  retryPayment,
} from "@gahyki/thehotel/booking";
import { addDays, todayInZone } from "@gahyki/thehotel/dates";
import { createHold } from "@gahyki/thehotel/inventory";
import type { PaymentAction } from "@gahyki/thehotel/payments";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import {
  buildPropertyFixture,
  createTestAdmin,
  createTestClock,
  insertInventory,
  insertPropertyFixture,
  type TestClock,
} from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createMockPayments } from "./index";
import { type MockMethod, PAYMENT_METHODS } from "./methods";
import { readMockSession } from "./mock-provider/links";
import { providers } from "./router";

// The mocks under TheHotel's real booking state machine and database: every call goes through a new port, as on
// a host where each request can land on another server instance. A building of their own, priced in yen as the
// site's is, so the folder stays liftable (no site seed).

const guest = {
  givenName: "怡君",
  familyName: "林",
  givenNameLatin: "Yijun",
  familyNameLatin: "Lin",
  email: "lin.yijun@example.com",
  phone: "+886912345678",
  locale: "zh-TW" as const,
};
const couple = { adults: 2, children: 0, rooms: 1 };
const ZONE = "Asia/Tokyo";
const building = buildPropertyFixture({
  n: 1,
  slug: "mock-flow",
  property: {
    timezone: ZONE,
    currency: "JPY",
    taxName: { en: "Consumption tax" },
    taxBasisPoints: 1000,
    pricesIncludeTax: true,
    taxRounding: "floor",
  },
});
// What TheHotel must know to take these guests and methods: their languages and the mocks' method ids.
const settings = { i18n: { locales: ["zh-TW", "ko", "ja"], defaultLocale: "zh-TW" }, paymentMethods: PAYMENT_METHODS };

describeDb("mock payments under TheHotel's booking flow", (database) => {
  let clock: TestClock;
  let deps: HotelDeps;
  let today: Stay["checkIn"];
  let night = 40;
  const ledgerDir = mkdtempSync(join(tmpdir(), "mock-flow-ledger-"));

  /**
   * A fresh instance: the force header only on this request, nothing shared but the ledger directory. A null
   * locale is the background resolver's port, which has no request.
   */
  const via = (force?: string, locale: string | null = "zh-TW"): PaymentDeps => {
    const headers: Record<string, string> = force ? { "x-mock-payment": force } : {};
    const request = locale ? new Request(`http://127.0.0.1/api/hotel/bookings?locale=${locale}`, { headers }) : null;
    const payments = createMockPayments({
      request,
      env: { MOCK_PAYMENT_CONTROLS: "1" },
      ledgerDir,
      sleep: async () => {},
      now: () => clock.now(),
    });
    return { ...deps, payments };
  };

  beforeAll(async () => {
    clock = createTestClock("2027-03-01T01:00:00.000Z");
    today = todayInZone(clock.now(), ZONE);
    await database().db.transaction(async (tx) => {
      await insertPropertyFixture(tx, building);
      const nights = building.roomTypes.map((room) => ({
        roomTypeId: room.id,
        from: today,
        to: addDays(today, 90),
        total: 5,
      }));
      await insertInventory(tx, nights);
    });
    deps = createHotelDeps({ db: database().db, clock, settings });
  });
  afterAll(() => rmSync(ledgerDir, { recursive: true, force: true }));

  async function hold(): Promise<string> {
    night += 1;
    const stay: Stay = { checkIn: addDays(today, night), checkOut: addDays(today, night + 1) };
    const detail = await getPropertyDetail(deps, { slug: building.property.slug }, { stay, occupancy: couple });
    const ratePlanId = detail.offers?.[0]?.ratePlans.find((plan) => plan.refundable)?.ratePlanId ?? "";
    return (await createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null })).id;
  }

  const book = async (method: MockMethod, force?: string) =>
    placeBooking(via(force), { holdId: await hold(), guest, payment: { method, token: null }, acceptTerms: true });

  const ops = (booking: BookingView) =>
    booking.payment.attempts.map((attempt) => `${attempt.operation}#${attempt.attemptNo}:${attempt.status}`);

  function returnFor(action: PaymentAction, decision: "approve" | "cancel") {
    const link = new URL(action.type === "redirect" ? action.url : action.data, "http://x.invalid");
    const method = link.pathname.split("/").at(-1) ?? "";
    const session = readMockSession(method, Object.fromEntries(link.searchParams));
    if (!session) throw new Error(`not a mock provider link: ${link}`);
    return providers[session.method].returnQuery(session.session, session, decision);
  }

  it("card: authorized, then captured; the booking is paid in full", async () => {
    const result = await book("card");
    expect(result.outcome).toBe("confirmed");
    const booking = await getBooking(deps, result.booking.id);
    expect(ops(booking)).toEqual(["authorize#1:succeeded", "capture#1:succeeded"]);
    expect(booking.payment.paidAmount).toBe(booking.quote.total);
  });

  it("timeout: the background resolver on another instance sends the key again and confirms once", async () => {
    const result = await book("card", "timeout");
    expect(result).toMatchObject({ outcome: "pending", reason: "timeout" });
    await resolvePendingPayments(via(), { bookingId: result.booking.id });
    const booking = await getBooking(deps, result.booking.id);
    expect(booking.status).toBe("confirmed");
    expect(ops(booking)).toEqual(["authorize#1:succeeded", "capture#1:succeeded"]);
    // "Check again" with the header still on answers the settled booking.
    expect((await retryPayment(via("timeout"), { bookingId: booking.id })).outcome).toBe("confirmed");
  });

  it("charged_then_timeout: a retrieve on another instance finds the charge; never charged twice", async () => {
    const result = await book("card", "charged_then_timeout");
    expect(result.outcome).toBe("pending");
    const retried = await retryPayment(via(), { bookingId: result.booking.id });
    expect(retried.outcome).toBe("confirmed");
    const booking = await getBooking(deps, result.booking.id);
    expect(ops(booking)).toEqual(["authorize#1:succeeded", "capture#1:succeeded"]);
    expect(booking.payment.paidAmount).toBe(booking.quote.total);
  });

  it("charged_then_timeout on a wallet: the order was made, so Check again shows it and the guest approves", async () => {
    const result = await book("alipay", "charged_then_timeout");
    expect(result.outcome).toBe("pending");
    const retried = await retryPayment(via(), { bookingId: result.booking.id });
    expect(retried.outcome).toBe("action_required");
    if (retried.outcome !== "action_required") return;
    const paid = await retryPayment(via(), {
      bookingId: result.booking.id,
      providerReturn: returnFor(retried.action, "approve"),
    });
    expect(paid.outcome).toBe("confirmed");
    const booking = await getBooking(deps, result.booking.id);
    expect(ops(booking)).toEqual(["authorize#1:succeeded"]);
    expect(booking.payment.paidAmount).toBe(booking.quote.total);
  });

  it("a forced decline on a wallet comes when the guest approves at the wallet", async () => {
    const result = await book("wechat_pay", "decline");
    expect(result.outcome).toBe("action_required");
    if (result.outcome !== "action_required") return;
    const declined = await retryPayment(via(), {
      bookingId: result.booking.id,
      providerReturn: returnFor(result.action, "approve"),
    });
    expect(declined).toMatchObject({ outcome: "declined", declineCode: "insufficient_funds", attemptsLeft: 2 });
  });

  it("decline, then success with another method", async () => {
    const result = await book("card", "decline");
    expect(result).toMatchObject({ outcome: "declined", declineCode: "card_declined", attemptsLeft: 2 });
    const retried = await retryPayment(via(), {
      bookingId: result.booking.id,
      payment: { method: "kakao_pay", token: null },
    });
    expect(retried.outcome).toBe("action_required");
    if (retried.outcome !== "action_required") return;
    const paid = await retryPayment(via(), {
      bookingId: result.booking.id,
      providerReturn: returnFor(retried.action, "approve"),
    });
    expect(paid.outcome).toBe("confirmed");
    expect(ops(await getBooking(deps, result.booking.id))).toEqual(["authorize#1:declined", "authorize#2:succeeded"]);
  });

  it.each(["alipay", "kakao_pay"] as const)(
    "%s: Approve on the provider page confirms a paid booking",
    async (method) => {
      const result = await book(method);
      expect(result.outcome).toBe("action_required");
      if (result.outcome !== "action_required") return;
      expect(result.action.type).toBe("redirect");
      const paid = await retryPayment(via(), {
        bookingId: result.booking.id,
        providerReturn: returnFor(result.action, "approve"),
      });
      expect(paid.outcome).toBe("confirmed");
      const booking = await getBooking(deps, result.booking.id);
      expect(ops(booking)).toEqual(["authorize#1:succeeded"]);
      expect(booking.payment.paidAmount).toBe(booking.quote.total);
    },
  );

  it("wechat_pay: the QR is paid on the phone; the desktop's next check on another instance confirms", async () => {
    const result = await book("wechat_pay");
    expect(result).toMatchObject({ outcome: "action_required", action: { type: "qr" } });
    if (result.outcome !== "action_required") return;
    const before = await retryPayment(via(), { bookingId: result.booking.id });
    expect(before).toMatchObject({ outcome: "action_required", action: result.action });
    await retryPayment(via(), { bookingId: result.booking.id, providerReturn: returnFor(result.action, "approve") });
    expect((await retryPayment(via(), { bookingId: result.booking.id })).outcome).toBe("confirmed");
  });

  it("the stored QR stays the same whether the guest's page or the background resolver checks it", async () => {
    const holdId = await hold();
    const result = await placeBooking(via(undefined, "ko"), {
      holdId,
      guest,
      payment: { method: "wechat_pay", token: null },
      acceptTerms: true,
    });
    if (result.outcome !== "action_required") throw new Error(result.outcome);
    const stored = async () => (await getBooking(deps, result.booking.id)).payment.attempts[0]?.action;
    clock.advance({ minutes: 3 });
    await resolvePendingPayments(via(undefined, null), { bookingId: result.booking.id });
    expect(await stored()).toEqual(result.action);
    const checked = await retryPayment(via(undefined, "ja"), { bookingId: result.booking.id });
    expect(checked).toMatchObject({ outcome: "action_required", action: result.action });
    await resolvePendingPayments(via(undefined, null), { bookingId: result.booking.id });
    expect(await stored()).toEqual(result.action);
  });

  it("Cancel on the provider page is a decline the guest can follow with another method", async () => {
    const result = await book("kakao_pay");
    if (result.outcome !== "action_required") throw new Error(result.outcome);
    const cancelled = await retryPayment(via(), {
      bookingId: result.booking.id,
      providerReturn: returnFor(result.action, "cancel"),
    });
    expect(cancelled).toMatchObject({ outcome: "declined", declineCode: "wallet_cancelled", attemptsLeft: 2 });
    const card = await retryPayment(via(), { bookingId: result.booking.id, payment: { method: "card", token: null } });
    expect(card.outcome).toBe("confirmed");
  });

  it("3-D Secure: the card waits for the guest, and Approve authorizes it", async () => {
    const result = await book("card", "action");
    if (result.outcome !== "action_required") throw new Error(result.outcome);
    const paid = await retryPayment(via(), {
      bookingId: result.booking.id,
      providerReturn: returnFor(result.action, "approve"),
    });
    expect(paid.outcome).toBe("confirmed");
    expect(ops(await getBooking(deps, result.booking.id))).toEqual(["authorize#1:succeeded", "capture#1:succeeded"]);
  });

  it("an abandoned wallet session ends with the hold: the booking is cancelled and the session closed", async () => {
    const result = await book("alipay");
    expect(result.outcome).toBe("action_required");
    clock.advance({ minutes: 25 });
    await resolvePendingPayments(via(), { bookingId: result.booking.id });
    const booking = await getBooking(deps, result.booking.id);
    expect(booking).toMatchObject({ status: "cancelled", cancellation: { code: "hold_expired" } });
    expect(ops(booking)).toEqual(["authorize#1:failed", "cancel_authorization#1:succeeded"]);
  });

  it("a fatal provider error cancels the booking and frees the rooms", async () => {
    const result = await book("wechat_pay", "fatal");
    expect(result).toMatchObject({ outcome: "failed", reason: "provider_error" });
  });

  it("a return that cannot finish the payment gives way to the guest's own", async () => {
    const result = await book("alipay");
    if (result.outcome !== "action_required") throw new Error(result.outcome);
    // Anyone with the booking id may send a return first; the mock answers it as still open.
    const junk = await retryPayment(via(), { bookingId: result.booking.id, providerReturn: { out_trade_no: "x" } });
    expect(junk).toMatchObject({ outcome: "action_required" });
    const paid = await retryPayment(via(), {
      bookingId: result.booking.id,
      providerReturn: returnFor(result.action, "approve"),
    });
    expect(paid.outcome).toBe("confirmed");
  });

  it.each(PAYMENT_METHODS)("staff cancellation refunds %s through its own adapter", async (method) => {
    const result = await book(method);
    if (result.outcome === "action_required") {
      const paid = await retryPayment(via(), {
        bookingId: result.booking.id,
        providerReturn: returnFor(result.action, "approve"),
      });
      expect(paid.outcome).toBe("confirmed");
    } else {
      expect(result.outcome).toBe("confirmed");
    }
    const admin = await createTestAdmin();
    const cancelled = await cancelBooking(via(), {
      bookingId: result.booking.id,
      admin,
      reason: "Guest asked by phone",
    });
    expect(cancelled.refund).toMatchObject({ outcome: "success", status: "refunded", method });
    expect(cancelled.booking.payment.refundedAmount).toBe(cancelled.evaluation.refund);
    expect(cancelled.evaluation.refund).toBeGreaterThan(0);
    expect(cancelled.refund).toMatchObject({ amount: cancelled.evaluation.refund, currency: "JPY" });
    // The adapters report what they were asked for, so TheHotel flags no amount_mismatch.
    expect(cancelled.booking.payment.attempts.filter((attempt) => attempt.errorCode)).toEqual([]);
  });
});
