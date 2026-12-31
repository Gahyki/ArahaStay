import { describe, expect, it } from "vitest";
import { redactAnswer } from "./booking-answers";

const holdId = "0190a6f2-7c1e-7000-8000-000000000001";
const answer = {
  data: {
    outcome: "confirmed",
    booking: {
      id: "b",
      holdId,
      reference: "K3KJDTZPY6",
      guest: { givenName: "Emily" },
      quote: { total: 45_600, currency: "JPY" },
    },
  },
};

describe("booking API answers", () => {
  it("name the guest, give the reference and the hold's id only to the browser that holds the booking's hold", () => {
    expect(redactAnswer(answer, [holdId])).toBe(answer);
    const other = redactAnswer(answer, ["0190a6f2-7c1e-7000-8000-000000000002"]);
    expect(other).toEqual({
      data: { outcome: "confirmed", booking: { id: "b", quote: { total: 45_600, currency: "JPY" } } },
    });
    expect(redactAnswer(answer, [])).toEqual(other);
  });

  it("give an open payment's provider page only to that browser too", () => {
    const action = { type: "redirect", url: "/mock-pay/kakao_pay?session=T1" };
    const open = {
      data: {
        ...answer.data,
        outcome: "action_required",
        action,
        holdExpiresAt: "2028-02-28T06:00:00Z",
        payBefore: "2028-02-28T06:00:00Z",
      },
    };
    expect(redactAnswer(open, [holdId])).toBe(open);
    expect(redactAnswer(open, [])).toEqual({
      data: {
        outcome: "action_required",
        booking: { id: "b", quote: { total: 45_600, currency: "JPY" } },
        holdExpiresAt: "2028-02-28T06:00:00Z",
        payBefore: "2028-02-28T06:00:00Z",
      },
    });
  });

  it("pass anything without a booking through", () => {
    const error = { error: { code: "HOLD_EXPIRED" } };
    expect(redactAnswer(error, [])).toBe(error);
    expect(redactAnswer(null, [])).toBeNull();
  });
});
