import { SHIPPED_CATALOGS } from "@gahyki/thehotel/client";
import { describe, expect, it } from "vitest";
import { errorMessage, hotelI18n } from "./hotel";
import { type Locale, routing } from "./routing";

const CATALOG: Record<Locale, string> = { en: "en", ja: "ja", "zh-CN": "zh-Hans", "zh-TW": "zh-Hant", ko: "ko" };

describe("the site's TheHotel languages", () => {
  it("write times on the 24-hour clock in every language", () => {
    for (const locale of routing.locales) {
      expect([hotelI18n.formatTime("00:00", locale), hotelI18n.formatTime("15:00", locale)]).toEqual([
        "00:00",
        "15:00",
      ]);
      expect(hotelI18n.formatDateTime(new Date("2027-03-05T15:00:00Z"), "Asia/Tokyo", locale)).toMatch(/ 00:00$/);
    }
  });

  it("say that today is Japan's, as the site did before TheHotel spoke of any property", () => {
    expect(errorMessage("STAY_IN_PAST", "en")).toBe(
      "Check-in cannot be in the past. You can book from today (Japan time).",
    );
    expect(errorMessage("STAY_IN_PAST", "ja")).toContain("本日（日本時間）以降");
    expect(errorMessage("STAY_IN_PAST", "zh-CN")).toContain("今天（日本时间）");
    expect(errorMessage("STAY_IN_PAST", "zh-TW")).toContain("今天（日本時間）");
    expect(errorMessage("STAY_IN_PAST", "ko")).toContain("오늘(일본 시간)부터");
  });

  it("put the zone's label after every deadline and check-in in the policy sentences, and name Japan's zone", () => {
    for (const locale of routing.locales) {
      const copy = hotelI18n.policyCopy(locale);
      expect(copy.free).toContain("{until} {zone}");
      expect(copy.charge).toContain("{until} {zone}");
      expect(copy.between).toMatch(/\{from\} \{zone\}.*\{until\} \{zone\}/);
      expect(copy.after).toContain("{from} {zone}");
      expect(copy.footer).toContain("{checkIn} {zone}");
      // Japan's zone by name for guests, never its IANA id.
      expect(copy.footer).toContain("JST");
      expect(copy.footer).not.toContain("Asia/Tokyo");
      // The sentences without a time are TheHotel's own.
      expect(copy.always).toBe(SHIPPED_CATALOGS[CATALOG[locale]]?.policy.always);
      expect(copy.nonRefundable).toBe(SHIPPED_CATALOGS[CATALOG[locale]]?.policy.nonRefundable);
    }
  });
});
