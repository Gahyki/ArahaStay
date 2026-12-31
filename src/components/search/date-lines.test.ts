import type { IsoDate } from "@gahyki/thehotel";
import { formatDate } from "@gahyki/thehotel/client";
import { describe, expect, it } from "vitest";
import { routing } from "@/i18n/routing";
import { dateLines, dateWithoutYear } from "./date-lines";

const date = "2027-03-10" as IsoDate;

describe("dateLines", () => {
  it("cuts a date before a weekday that comes last, bracket and space with the weekday", () => {
    expect(dateLines(date, "zh-CN")).toEqual(["2027年3月10日", "周三"]);
    expect(dateLines(date, "zh-TW")).toEqual(["2027年3月10日", "週三"]);
    expect(dateLines(date, "ja")).toEqual(["2027年3月10日", "(水)"]);
    expect(dateLines(date, "ko")).toEqual(["2027년 3월 10일", " (수)"]);
  });

  it("keeps a date whole when its weekday comes first", () => {
    expect(dateLines(date, "en")).toEqual(["Wed, Mar 10, 2027"]);
  });

  it("gives back exactly formatDate's text in every locale", () => {
    for (const locale of routing.locales) {
      expect(dateLines(date, locale).join("")).toBe(formatDate(date, locale));
      expect(dateLines("2028-02-29" as IsoDate, locale).join("")).toBe(formatDate("2028-02-29" as IsoDate, locale));
    }
  });
});

describe("dateWithoutYear", () => {
  it("is formatDate's weekday, month and day, without the year", () => {
    expect(dateWithoutYear(date, "en")).toBe("Wed, Mar 10");
    expect(dateWithoutYear(date, "ja")).toBe("3月10日(水)");
    expect(dateWithoutYear(date, "zh-CN")).toBe("3月10日周三");
    expect(dateWithoutYear(date, "zh-TW")).toBe("3月10日週三");
    expect(dateWithoutYear(date, "ko")).toBe("3월 10일 (수)");
  });
});
