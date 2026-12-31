import { describe, expect, it } from "vitest";
import { formatPrice } from "./price";

describe("formatPrice", () => {
  it("shows whole yen with each locale's symbol, never a bare ¥ where it could read as yuan or won", () => {
    expect(formatPrice(12300, "JPY", "en")).toBe("¥12,300");
    expect(formatPrice(12300, "JPY", "ja")).toBe("￥12,300");
    expect(formatPrice(12300, "JPY", "zh-CN")).toBe("JP¥12,300");
    expect(formatPrice(12300, "JPY", "zh-TW")).toBe("¥12,300");
    expect(formatPrice(12300, "JPY", "ko")).toBe("JP¥12,300");
    expect(formatPrice(0, "JPY", "en")).toBe("¥0");
  });

  it("reads the amount in the currency's own minor unit", () => {
    expect(formatPrice(12300, "USD", "en")).toBe("$123.00");
  });

  it.each([12300.5, -1, Number.NaN, Number.MAX_SAFE_INTEGER + 1])("refuses %s", (amount) => {
    expect(() => formatPrice(amount, "JPY", "en")).toThrow(RangeError);
  });
});
