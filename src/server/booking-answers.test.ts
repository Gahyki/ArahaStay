import { describe, expect, it } from "vitest";
import { redactAnswer } from "./booking-answers";

const holdId = "0190a6f2-7c1e-7000-8000-000000000001";
const answer = {
  data: {
    outcome: "confirmed",
    booking: { id: "b", holdId, reference: "K3KJDTZPY6", guest: { givenName: "Emily" }, quote: { totalYen: 45_600 } },
  },
};

describe("booking API answers", () => {
  it("name the guest and the reference only to the browser that holds the booking's hold", () => {
    expect(redactAnswer(answer, [holdId])).toBe(answer);
    const other = redactAnswer(answer, ["0190a6f2-7c1e-7000-8000-000000000002"]);
    expect(other).toEqual({
      data: { outcome: "confirmed", booking: { id: "b", holdId, quote: { totalYen: 45_600 } } },
    });
    expect(redactAnswer(answer, [])).toEqual(other);
  });

  it("pass anything without a booking through", () => {
    const error = { error: { code: "HOLD_EXPIRED" } };
    expect(redactAnswer(error, [])).toBe(error);
    expect(redactAnswer(null, [])).toBeNull();
  });
});
