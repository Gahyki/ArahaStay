import { describe, expect, it } from "vitest";
import { readMockPayment } from "./mock-payment";
import { isWallet, methodOrder, paymentToken } from "./payment-methods";

describe("the force switch query", () => {
  it.each(["success", "decline", "decline:insufficient_funds", "timeout", "charged_then_timeout", "fatal", "action"])(
    "passes %s on",
    (value) => {
      expect(readMockPayment(value)).toBe(value);
      expect(readMockPayment([value, "other"])).toBe(value);
    },
  );

  it.each([undefined, "", "a b", "x\r\nset-cookie: y", "é", "x".repeat(65)])("drops %j", (value) => {
    expect(readMockPayment(value)).toBeNull();
  });
});

describe("payment methods", () => {
  it("offers all four in every locale, the locale's favorites first", () => {
    for (const locale of ["en", "ja", "zh-CN", "zh-TW", "ko"] as const) {
      expect([...methodOrder(locale)].sort()).toEqual(["alipay", "card", "kakao_pay", "wechat_pay"]);
    }
    expect(methodOrder("zh-CN")[0]).toBe("alipay");
    expect(methodOrder("ko")[0]).toBe("kakao_pay");
    expect(methodOrder("en")[0]).toBe("card");
    expect(methodOrder("ja")[0]).toBe("card");
    expect(methodOrder("zh-TW")[0]).toBe("card");
  });

  it("sends only a mock token for cards and none for wallets", () => {
    const random = (bytes: Uint8Array) => bytes.fill(0xab);
    expect(paymentToken("card", random)).toBe(`tok_mock_${"ab".repeat(12)}`);
    for (const wallet of ["alipay", "wechat_pay", "kakao_pay"] as const) {
      expect(paymentToken(wallet, random)).toBeNull();
      expect(isWallet(wallet)).toBe(true);
    }
    expect(isWallet("card")).toBe(false);
  });
});
