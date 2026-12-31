import type { Locale } from "@gahyki/thehotel";
import type { ReviewView } from "@gahyki/thehotel/search";
import { describe, expect, it } from "vitest";
import { excerpt, pickQuotes, readableIn, reviewText } from "./quotes";
import { ratingView } from "./rating";

describe("rating label", () => {
  it("says sample reviews while any counted review is sample content", () => {
    expect(ratingView({ average: 9.6, count: 15, includesSamples: true })).toEqual({
      score: "9.6",
      word: "exceptional",
      count: 15,
      kind: "sample",
    });
  });

  it("says verified reviews only when none is a sample", () => {
    expect(ratingView({ average: 8.4, count: 160, includesSamples: false })).toMatchObject({
      kind: "verified",
      word: "excellent",
    });
  });

  it("always shows one decimal", () => {
    expect(ratingView({ average: 10, count: 1, includesSamples: false }).score).toBe("10.0");
    expect(ratingView({ average: 9, count: 2, includesSamples: false }).score).toBe("9.0");
  });

  it.each([
    [9.0, "exceptional"],
    [8.9, "excellent"],
    [8.0, "excellent"],
    [7.9, "veryGood"],
    [7.0, "veryGood"],
    [6.0, "good"],
    [5.9, null],
  ])("%s is %s", (average, word) => {
    expect(ratingView({ average, count: 3, includesSamples: false }).word).toBe(word);
  });
});

const translations = (prefix: string) => ({
  en: `${prefix} in English`,
  ja: `${prefix} in Japanese`,
  "zh-CN": `${prefix} in Simplified Chinese`,
  "zh-TW": `${prefix} in Traditional Chinese`,
  ko: `${prefix} in Korean`,
});

let next = 0;
function review(overrides: Partial<ReviewView> & { locale: Locale }): ReviewView {
  next += 1;
  return {
    id: `r${String(next).padStart(3, "0")}`,
    source: "sample",
    rating: 10,
    title: null,
    body: `own words ${next}`,
    bodyTranslations: translations(`review ${next}`),
    authorDisplayName: `Guest ${next}`,
    authorCountry: "JP",
    stayedOn: null,
    publishedAt: new Date("2026-12-01T03:00:00Z"),
    ...overrides,
  };
}

describe("quote text", () => {
  it("uses the guest's own words when they wrote in the page's language", () => {
    const own = review({ locale: "ko", body: "정말 넓어요" });
    expect(reviewText(own, "ko")).toEqual({ text: "정말 넓어요", lang: "ko", original: null });
  });

  it("uses the stored translation otherwise, keeping the original", () => {
    const own = review({ locale: "zh-TW", body: "房間很大", bodyTranslations: translations("spacious") });
    expect(reviewText(own, "en")).toEqual({
      text: "spacious in English",
      lang: "en",
      original: { text: "房間很大", lang: "zh-TW" },
    });
    expect(reviewText(own, "zh-CN").text).toBe("spacious in Simplified Chinese");
  });

  it("falls back to the original, in its own language, without a translation", () => {
    const own = review({ locale: "ja", body: "広い", bodyTranslations: null });
    expect(reviewText(own, "en")).toEqual({ text: "広い", lang: "ja", original: null });
    expect(readableIn(own, "en")).toBe(false);
    const blank = review({ locale: "ja", body: "広い", bodyTranslations: { ...translations("x"), en: "  " } });
    expect(reviewText(blank, "en").lang).toBe("ja");
  });
});

describe("quote selection", () => {
  it("picks the highest rated, preferring guests from Taiwan, China and Korea among equals", () => {
    const reviews = [
      review({ locale: "en", rating: 10, authorCountry: "AU" }),
      review({ locale: "zh-TW", rating: 10, authorCountry: "TW" }),
      review({ locale: "ko", rating: 10, authorCountry: "KR" }),
      review({ locale: "zh-CN", rating: 9, authorCountry: "CN" }),
      review({ locale: "ja", rating: 8, authorCountry: "JP" }),
    ];
    expect(pickQuotes(reviews, "en", 3).map((r) => r.authorCountry)).toEqual(["TW", "KR", "AU"]);
  });

  it("takes one guest per country while there are other countries", () => {
    const reviews = [
      review({ locale: "zh-TW", rating: 10, authorCountry: "TW" }),
      review({ locale: "zh-TW", rating: 10, authorCountry: "TW" }),
      review({ locale: "ko", rating: 9, authorCountry: "KR" }),
      review({ locale: "ja", rating: 8, authorCountry: "JP" }),
    ];
    expect(pickQuotes(reviews, "ja", 3).map((r) => r.authorCountry)).toEqual(["TW", "KR", "JP"]);
    // With fewer countries than quotes, the next best fill the rest.
    expect(pickQuotes(reviews.slice(0, 3), "ja", 3).map((r) => r.authorCountry)).toEqual(["TW", "KR", "TW"]);
  });

  it("never shows the same review or the same guest twice", () => {
    const same = { authorDisplayName: "Mei-ling L.", authorCountry: "TW" };
    const reviews = [
      review({ locale: "zh-TW", ...same }),
      review({ locale: "zh-TW", ...same }),
      review({ locale: "ko", authorCountry: "KR" }),
    ];
    const picked = pickQuotes(reviews, "en", 3);
    expect(picked).toHaveLength(2);
    expect(new Set(picked.map((r) => r.authorDisplayName)).size).toBe(2);
  });

  it("skips reviews that cannot be read in the page's language", () => {
    const reviews = [
      review({ locale: "ja", rating: 10, bodyTranslations: null, authorCountry: "JP" }),
      review({ locale: "ko", rating: 9, authorCountry: "KR" }),
    ];
    expect(pickQuotes(reviews, "en", 3).map((r) => r.authorCountry)).toEqual(["KR"]);
    expect(pickQuotes(reviews, "ja", 3).map((r) => r.authorCountry)).toEqual(["JP", "KR"]);
  });

  it("prefers newer reviews among equals, and never returns more than asked", () => {
    const older = review({ locale: "en", authorCountry: "US", publishedAt: new Date("2026-10-01T00:00:00Z") });
    const newer = review({ locale: "en", authorCountry: "AU", publishedAt: new Date("2026-12-20T00:00:00Z") });
    expect(pickQuotes([older, newer], "en", 1)).toEqual([newer]);
    expect(pickQuotes([older, newer], "en", 2)).toEqual([newer, older]);
  });
});

describe("short quotes", () => {
  it("end on a whole sentence that fits, never mid-word", () => {
    const text = "The room was spacious. The beds were great and the kitchen had everything. We would come back.";
    expect(excerpt(text, 60)).toBe("The room was spacious.");
    expect(excerpt(text, 80)).toBe("The room was spacious. The beds were great and the kitchen had everything.");
    expect(excerpt(text, 1000)).toBe(text);
  });

  it("count CJK characters as wide, and keep at least the first sentence", () => {
    const text = "房间很大。厨房用品齐全，我们每天都自己做饭。走路到海滩只要几分钟。";
    expect(excerpt(text, 20)).toBe("房间很大。");
    expect(excerpt(text, 60)).toBe("房间很大。厨房用品齐全，我们每天都自己做饭。");
    expect(excerpt("One long sentence without an end", 5)).toBe("One long sentence without an end");
  });
});
