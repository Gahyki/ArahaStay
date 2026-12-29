import { describe, expect, it } from "vitest";
import { formatYen } from "./price";

describe("formatYen", () => {
  it("shows whole yen with each locale's symbol, never a bare ¥ where it could read as yuan or won", () => {
    expect(formatYen(12300, "en")).toBe("¥12,300");
    expect(formatYen(12300, "ja")).toBe("￥12,300");
    expect(formatYen(12300, "zh-CN")).toBe("JP¥12,300");
    expect(formatYen(12300, "zh-TW")).toBe("¥12,300");
    expect(formatYen(12300, "ko")).toBe("JP¥12,300");
    expect(formatYen(0, "en")).toBe("¥0");
  });

  it.each([12300.5, -1, Number.NaN, Number.MAX_SAFE_INTEGER + 1])("refuses %s", (amount) => {
    expect(() => formatYen(amount, "en")).toThrow(RangeError);
  });
});
