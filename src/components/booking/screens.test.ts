import { BOOKING_CANCELLATION_CODES, ERROR_CODES, type ErrorCode } from "@gahyki/thehotel";
import { DECLINE_CODES } from "@gahyki/thehotel/payments";
import { describe, expect, it } from "vitest";
import type { ApiAnswer, BookingRequest, WireResult } from "./booking-api";
import {
  atHoldEnd,
  checkAgainRequest,
  DECLINE_REASONS,
  ERROR_SCREENS,
  FAILED_REASONS,
  type HoldEnd,
  isTerminal,
  openingCountdownEnd,
  recheckRequest,
  type Screen,
  screenFor,
} from "./screens";

const origin = "https://stay.example";
const booking = {
  id: "b-1",
  holdId: "h-1",
  quote: { total: 45_600, currency: "JPY" },
} as unknown as WireResult["booking"];
const result = (data: Record<string, unknown>): ApiAnswer => ({
  kind: "result",
  result: { booking, ...data } as unknown as WireResult,
});
const error = (code: ErrorCode, details: Record<string, unknown> = {}): ApiAnswer => ({ kind: "error", code, details });
const screen = (answer: ApiAnswer) => screenFor(answer, origin).screen;
const expires = "2028-02-27T06:15:00.000Z";
// TheHotel's open answers carry the hold's expiry and payBefore, which may come first: the countdown ends there.
const payBy = "2028-02-27T06:13:00.000Z";
const open = { holdExpiresAt: expires, payBefore: payBy };

describe("results of POST /bookings and POST /bookings/:id/payment", () => {
  it("confirmed opens the confirmation", () => {
    expect(screenFor(result({ outcome: "confirmed" }), origin)).toEqual({
      screen: { kind: "confirmed", bookingId: "b-1" },
      booking,
      payBefore: null,
    });
  });

  it("action_required follows a same-site redirect", () => {
    const answered = screenFor(
      result({
        outcome: "action_required",
        action: { type: "redirect", url: "/ja/mock-pay/alipay?b=1" },
        ...open,
      }),
      origin,
    );
    expect(answered).toEqual({
      screen: { kind: "redirect", bookingId: "b-1", url: `${origin}/ja/mock-pay/alipay?b=1`, follow: true },
      booking,
      payBefore: payBy,
    });
    expect(
      screen(
        result({
          outcome: "action_required",
          action: { type: "redirect", url: `${origin}/ko/mock-pay/kakao_pay` },
          ...open,
        }),
      ),
    ).toEqual({ kind: "redirect", bookingId: "b-1", url: `${origin}/ko/mock-pay/kakao_pay`, follow: true });
  });

  it("action_required read when the page opens offers the redirect without following it", () => {
    const answer = result({
      outcome: "action_required",
      action: { type: "redirect", url: "/ja/mock-pay/alipay?b=1" },
      ...open,
    });
    expect(screenFor(answer, origin, false).screen).toEqual({
      kind: "redirect",
      bookingId: "b-1",
      url: `${origin}/ja/mock-pay/alipay?b=1`,
      follow: false,
    });
  });

  it.each(["https://evil.example/pay", "//evil.example/pay", "javascript:alert(1)", "/\\evil.example"])(
    "action_required never follows an off-site redirect (%s)",
    (url) => {
      expect(screen(result({ outcome: "action_required", action: { type: "redirect", url }, ...open }))).toEqual({
        kind: "action_blocked",
        bookingId: "b-1",
      });
    },
  );

  it("action_required with a QR code shows it, with a link only to a same-site page", () => {
    expect(
      screen(
        result({
          outcome: "action_required",
          action: { type: "qr", data: "/zh-CN/mock-pay/wechat_pay?b=1" },
          ...open,
        }),
      ),
    ).toEqual({
      kind: "qr",
      bookingId: "b-1",
      data: "/zh-CN/mock-pay/wechat_pay?b=1",
      openUrl: `${origin}/zh-CN/mock-pay/wechat_pay?b=1`,
    });
    expect(
      screen(
        result({
          outcome: "action_required",
          action: { type: "qr", data: "weixin://wxpay/bizpayurl?pr=abc" },
          ...open,
        }),
      ),
    ).toEqual({ kind: "qr", bookingId: "b-1", data: "weixin://wxpay/bizpayurl?pr=abc", openUrl: null });
  });

  it("action_required without the provider's page (a browser without the hold) says the payment is still open", () => {
    expect(screenFor(result({ outcome: "action_required", ...open }), origin)).toEqual({
      screen: { kind: "unfinished", bookingId: "b-1" },
      booking,
      payBefore: payBy,
    });
  });

  it.each(DECLINE_CODES)("declined (%s) shows its reason and the attempts left", (declineCode) => {
    const answered = screenFor(result({ outcome: "declined", declineCode, attemptsLeft: 2, ...open }), origin);
    expect(answered.screen).toEqual({ kind: "declined", bookingId: "b-1", declineCode, attemptsLeft: 2 });
    expect(answered.payBefore).toBe(payBy);
  });

  it("declined with a code the site does not know reads as other", () => {
    expect(screen(result({ outcome: "declined", declineCode: "new_code", attemptsLeft: 1, ...open }))).toMatchObject({
      declineCode: "other",
    });
  });

  it.each(["timeout", "provider_error"])("pending (%s) is re-checked with the same attempt", (reason) => {
    expect(screenFor(result({ outcome: "pending", reason, ...open }), origin)).toEqual({
      screen: { kind: "pending", bookingId: "b-1", reason },
      booking,
      payBefore: payBy,
    });
  });

  it.each(BOOKING_CANCELLATION_CODES)("failed (%s) ends the flow with its reason", (reason) => {
    const failed = screen(result({ outcome: "failed", reason }));
    expect(failed).toEqual({ kind: "failed", reason });
    expect(isTerminal(failed)).toBe(true);
  });

  it("no answer is a network error: Check again resends the same request", () => {
    expect(screenFor({ kind: "network" }, origin)).toEqual({
      screen: { kind: "network" },
      booking: null,
      payBefore: null,
    });
  });

  it("knows every decline and cancellation code TheHotel has", () => {
    expect([...DECLINE_REASONS]).toEqual([...DECLINE_CODES]);
    expect([...FAILED_REASONS]).toEqual([...BOOKING_CANCELLATION_CODES]);
  });
});

describe("API errors", () => {
  const expected: Record<ErrorCode, Screen> = {
    VALIDATION_FAILED: { kind: "error", code: "VALIDATION_FAILED", retry: false },
    DATE_INVALID: { kind: "error", code: "DATE_INVALID", retry: false },
    TIME_INVALID: { kind: "error", code: "TIME_INVALID", retry: false },
    STAY_CHECKOUT_NOT_AFTER_CHECKIN: { kind: "error", code: "STAY_CHECKOUT_NOT_AFTER_CHECKIN", retry: false },
    STAY_IN_PAST: { kind: "error", code: "STAY_IN_PAST", retry: false },
    STAY_TOO_LONG: { kind: "error", code: "STAY_TOO_LONG", retry: false },
    STAY_TOO_FAR_AHEAD: { kind: "error", code: "STAY_TOO_FAR_AHEAD", retry: false },
    OCCUPANCY_INVALID: { kind: "error", code: "OCCUPANCY_INVALID", retry: false },
    NAME_INVALID: { kind: "error", code: "NAME_INVALID", retry: false },
    NAME_ROMANIZATION_REQUIRED: { kind: "error", code: "NAME_ROMANIZATION_REQUIRED", retry: false },
    EMAIL_INVALID: { kind: "error", code: "EMAIL_INVALID", retry: false },
    PHONE_INVALID: { kind: "error", code: "PHONE_INVALID", retry: false },
    CANCELLATION_RULES_INVALID: { kind: "error", code: "CANCELLATION_RULES_INVALID", retry: false },
    TIER_LADDER_INVALID: { kind: "error", code: "TIER_LADDER_INVALID", retry: false },
    PROPERTY_NOT_FOUND: { kind: "sold_out" },
    ROOM_TYPE_NOT_FOUND: { kind: "sold_out" },
    RATE_PLAN_NOT_FOUND: { kind: "sold_out" },
    HOLD_NOT_FOUND: { kind: "expired" },
    BOOKING_NOT_FOUND: { kind: "error", code: "BOOKING_NOT_FOUND", retry: false },
    PROFILE_NOT_FOUND: { kind: "error", code: "PROFILE_NOT_FOUND", retry: false },
    RATE_NOT_AVAILABLE: { kind: "sold_out" },
    INVENTORY_UNAVAILABLE: { kind: "sold_out" },
    INVENTORY_BELOW_ALLOCATED: { kind: "error", code: "INVENTORY_BELOW_ALLOCATED", retry: false },
    HOLD_EXPIRED: { kind: "expired" },
    HOLD_NOT_ACTIVE: { kind: "expired" },
    BOOKING_STATE_INVALID: { kind: "settled", bookingId: null },
    CANCELLATION_NOT_ALLOWED: { kind: "error", code: "CANCELLATION_NOT_ALLOWED", retry: false },
    PAYMENT_IN_PROGRESS: { kind: "in_progress", bookingId: null },
    PAYMENT_ATTEMPTS_EXHAUSTED: { kind: "failed", reason: "attempts_exhausted" },
    PRICE_CHANGED: { kind: "price_changed", total: null },
    CONFLICT: { kind: "error", code: "CONFLICT", retry: true },
    PAYMENT_DECLINED: { kind: "error", code: "PAYMENT_DECLINED", retry: true },
    PAYMENT_TIMEOUT: { kind: "error", code: "PAYMENT_TIMEOUT", retry: true },
    PAYMENT_ERROR: { kind: "error", code: "PAYMENT_ERROR", retry: true },
    HOLD_LIMIT_REACHED: { kind: "error", code: "HOLD_LIMIT_REACHED", retry: false },
    UNSUPPORTED_MEDIA_TYPE: { kind: "error", code: "UNSUPPORTED_MEDIA_TYPE", retry: false },
    ADMIN_ACCESS_DENIED: { kind: "error", code: "ADMIN_ACCESS_DENIED", retry: false },
    INTERNAL: { kind: "error", code: "INTERNAL", retry: true },
  };

  it("cover every TheHotel error code", () => {
    expect(Object.keys(ERROR_SCREENS).sort()).toEqual([...ERROR_CODES].sort());
    expect(Object.keys(expected).sort()).toEqual([...ERROR_CODES].sort());
  });

  it.each(ERROR_CODES)("%s without details", (code) => {
    expect(screen(error(code))).toEqual(expected[code]);
  });

  it("validation issues go back to the form fields", () => {
    for (const code of [
      "VALIDATION_FAILED",
      "NAME_INVALID",
      "EMAIL_INVALID",
      "PHONE_INVALID",
      "NAME_ROMANIZATION_REQUIRED",
    ] as const) {
      expect(screen(error(code, { issues: [{ path: "guest.email", code: "EMAIL_INVALID" }] }))).toEqual({
        kind: "fields",
        errors: { email: "EMAIL_INVALID" },
      });
    }
    expect(screen(error("VALIDATION_FAILED", { issues: [{ path: "holdId", code: "VALIDATION_FAILED" }] }))).toEqual(
      expected.VALIDATION_FAILED,
    );
  });

  it("carry the booking id and the new total when TheHotel gives them", () => {
    expect(screen(error("PAYMENT_IN_PROGRESS", { bookingId: "b-2" }))).toEqual({
      kind: "in_progress",
      bookingId: "b-2",
    });
    expect(screen(error("BOOKING_STATE_INVALID", { bookingId: "b-3" }))).toEqual({ kind: "settled", bookingId: "b-3" });
    expect(screen(error("PRICE_CHANGED", { quotedTotal: 30_000, total: 33_000, currency: "JPY" }))).toEqual({
      kind: "price_changed",
      total: { amount: 33_000, currency: "JPY" },
    });
    expect(screen(error("PRICE_CHANGED", { total: 1.5, currency: "JPY" }))).toEqual({
      kind: "price_changed",
      total: null,
    });
    expect(screen(error("PRICE_CHANGED", { total: 33_000 }))).toEqual({ kind: "price_changed", total: null });
  });

  it("only failed, expired, price changed and sold out end the page", () => {
    const ends = Object.values(expected)
      .filter(isTerminal)
      .map((s) => s.kind);
    expect(new Set(ends)).toEqual(new Set(["failed", "expired", "price_changed", "sold_out"]));
    for (const kind of [
      "network",
      "pending",
      "declined",
      "qr",
      "redirect",
      "in_progress",
      "error",
      "fields",
    ] as const) {
      expect(isTerminal({ kind } as Screen)).toBe(false);
    }
  });
});

describe("Check again", () => {
  const place: BookingRequest = {
    path: "/bookings",
    body: { holdId: "h-1", payment: { method: "card", token: "tok_mock_1" } },
    mockPayment: null,
  };
  const retry: BookingRequest = {
    path: "/bookings/b-1/payment",
    body: { payment: { method: "kakao_pay", token: null } },
    mockPayment: null,
  };
  const recheck: BookingRequest = { path: "/bookings/b-1/payment", body: {}, mockPayment: null };

  it("after no answer resends the very request, also a retry after a decline", () => {
    expect(checkAgainRequest({ kind: "network" }, place, null)).toBe(place);
    expect(checkAgainRequest({ kind: "network" }, retry, "b-1")).toBe(retry);
    expect(checkAgainRequest({ kind: "error", code: "INTERNAL", retry: true }, retry, "b-1")).toBe(retry);
  });

  it("re-checks the booking on the other screens", () => {
    expect(checkAgainRequest({ kind: "pending", bookingId: "b-1", reason: "timeout" }, retry, "b-1")).toEqual(recheck);
    expect(checkAgainRequest({ kind: "in_progress", bookingId: "b-1" }, place, null)).toEqual(recheck);
    expect(checkAgainRequest({ kind: "action_blocked", bookingId: "b-1" }, null, null)).toEqual(recheck);
    expect(checkAgainRequest({ kind: "in_progress", bookingId: null }, place, null)).toBe(place);
    expect(checkAgainRequest({ kind: "network" }, null, null)).toBeNull();
  });

  it("hands the provider's return over again in a browser without the booking's hold", () => {
    const handover: BookingRequest = {
      path: "/bookings/b-1/payment",
      body: { providerReturn: { pg_token: "abc" } },
      mockPayment: null,
    };
    const pending = { kind: "pending", bookingId: "b-1", reason: "timeout" } as const;
    expect(checkAgainRequest(pending, handover, "b-1", handover)).toBe(handover);
    expect(checkAgainRequest({ kind: "action_blocked", bookingId: "b-1" }, handover, "b-1", handover)).toBe(handover);
    expect(checkAgainRequest({ kind: "network" }, handover, "b-1", handover)).toBe(handover);
    expect(recheckRequest("b-1", handover)).toBe(handover);
    expect(recheckRequest("b-1")).toEqual(recheck);
  });
});

describe("where the hold countdown ends as the page opens", () => {
  it("at a booking's payBefore when the server read one, which may come before the hold's expiry", () => {
    const end = (answer: ApiAnswer) => openingCountdownEnd(expires, answer);
    expect(end(result({ outcome: "pending", reason: "timeout", ...open }))).toBe(Date.parse(payBy));
    // TheHotel ends a declined booking's hold at its payBefore.
    const declined = { outcome: "declined", declineCode: "card_declined", attemptsLeft: 2 };
    expect(end(result({ ...declined, holdExpiresAt: payBy, payBefore: payBy }))).toBe(Date.parse(payBy));
  });

  it("at the hold's expiry without one: no booking yet, or a payment still in flight", () => {
    expect(openingCountdownEnd(expires)).toBe(Date.parse(expires));
    expect(openingCountdownEnd(expires, error("PAYMENT_IN_PROGRESS", { bookingId: "b-1" }))).toBe(Date.parse(expires));
    expect(openingCountdownEnd(expires, result({ outcome: "confirmed" }))).toBe(Date.parse(expires));
    expect(openingCountdownEnd(null)).toBeNull();
  });
});

describe("the hold countdown reaching zero", () => {
  const ends = (screen: Screen | null, sent = true, end: Partial<HoldEnd> = {}) =>
    atHoldEnd(screen, { sent, inFlight: false, rechecked: false, ...end });
  const declined: Screen = { kind: "declined", bookingId: "b-1", declineCode: "card_declined", attemptsLeft: 1 };
  const rechecks: Screen[] = [
    { kind: "pending", bookingId: "b-1", reason: "timeout" },
    { kind: "in_progress", bookingId: "b-1" },
    { kind: "action_blocked", bookingId: "b-1" },
    { kind: "unfinished", bookingId: "b-1" },
    { kind: "redirect", bookingId: "b-1", url: `${origin}/x`, follow: false },
  ];

  it("ends the hold on the page when nothing was sent, or the server's answer already carried the hold's end", () => {
    expect(ends(null, false)).toBe("expire");
    expect(ends({ kind: "fields", errors: { email: "EMAIL_INVALID" } }, false)).toBe("expire");
    expect(ends({ kind: "declined", bookingId: "b-1", declineCode: "card_declined", attemptsLeft: 2 })).toBe("expire");
    expect(ends({ kind: "error", code: "BOOKING_NOT_FOUND", retry: false })).toBe("expire");
  });

  it("asks the server about a payment it may still confirm", () => {
    expect(ends({ kind: "pending", bookingId: "b-1", reason: "timeout" })).toBe("recheck");
    expect(ends({ kind: "in_progress", bookingId: "b-1" })).toBe("recheck");
    expect(ends({ kind: "action_blocked", bookingId: "b-1" })).toBe("recheck");
    expect(ends({ kind: "unfinished", bookingId: "b-1" })).toBe("recheck");
    expect(ends({ kind: "redirect", bookingId: "b-1", url: `${origin}/x`, follow: false })).toBe("recheck");
  });

  it("keeps a screen whose answer may still be a booking: no answer, a retryable error, a QR code being polled", () => {
    expect(ends({ kind: "network" })).toBe("keep");
    expect(ends({ kind: "error", code: "INTERNAL", retry: true })).toBe("keep");
    expect(ends({ kind: "qr", bookingId: "b-1", data: "x", openUrl: null })).toBe("keep");
    expect(ends({ kind: "redirect", bookingId: "b-1", url: `${origin}/x`, follow: true })).toBe("keep");
    expect(ends({ kind: "confirmed", bookingId: "b-1" })).toBe("keep");
    expect(ends({ kind: "failed", reason: "hold_expired" })).toBe("keep");
    expect(ends({ kind: "price_changed", total: { amount: 1, currency: "JPY" } })).toBe("keep");
  });

  it("waits for a request in flight: its answer gets the choice when it lands, a decline ending the hold", () => {
    for (const screen of [null, declined, ...rechecks]) expect(ends(screen, true, { inFlight: true })).toBe("keep");
    expect(ends(declined)).toBe("expire");
  });

  it("re-checks once per end: the answer to that re-check keeps its screen, and a decline still ends the hold", () => {
    for (const screen of rechecks) expect(ends(screen, true, { rechecked: true })).toBe("keep");
    expect(ends(declined, true, { rechecked: true })).toBe("expire");
    expect(ends(null, false, { rechecked: true })).toBe("expire");
  });
});
