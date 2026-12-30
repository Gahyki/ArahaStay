import { describe, expect, it } from "vitest";
import { joinSentences } from "./sentences";

describe("joinSentences", () => {
  it("spaces sentences in English and Korean, not in Chinese or Japanese", () => {
    expect(joinSentences("en", "One.", "Two.")).toBe("One. Two.");
    expect(joinSentences("ko", "하나.", "둘.")).toBe("하나. 둘.");
    for (const locale of ["ja", "zh-CN", "zh-TW"]) expect(joinSentences(locale, "一。", "二。")).toBe("一。二。");
  });
});
