import { DEFAULT_SETTINGS } from "@gahyki/thehotel";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readStayQuery } from "@/lib/stay-query";
import { stayShortText, stayValues } from "./stay-view";
import { staysT } from "./test-data";

const context = { now: new Date("2026-12-29T15:30:00Z"), settings: DEFAULT_SETTINGS };
function chosen(search: string) {
  const { query } = readStayQuery(new URLSearchParams(search), context);
  if (!query.stay) throw new Error(`no stay in ${search}`);
  return { ...query, stay: query.stay };
}

type Chosen = ReturnType<typeof chosen>;
const stayText = (stay: Chosen, locale: "en" | "ja") =>
  staysT(locale).markup("rooms.stay", {
    ...stayValues(stay, locale),
    date: (date) => `[${date}]`,
    part: (part) => `{${part}}`,
  });

describe("the stay in words", () => {
  it("gives both dates with TheHotel's formatter, then nights, guests and rooms", () => {
    // Each date and each count with its counter marked, so the page keeps each on one line.
    expect(stayText(chosen("checkIn=2026-12-31&checkOut=2027-01-02"), "en")).toBe(
      "[Thu, Dec 31, 2026] – [Sat, Jan 2, 2027] · {2 nights} · {2 guests} · {1 room}",
    );
    expect(stayText(chosen("checkIn=2028-02-28&checkOut=2028-03-01&guests=1"), "en")).toBe(
      "[Mon, Feb 28, 2028] – [Wed, Mar 1, 2028] · {2 nights} · {1 guest} · {1 room}",
    );
    expect(stayText(chosen("checkIn=2026-12-31&checkOut=2027-01-01&guests=4&rooms=2"), "ja")).toBe(
      "[2026年12月31日(木)]〜[2027年1月1日(金)]・{1泊}・{4名}・{2室}",
    );
  });

  describe("on a server far west of Japan", () => {
    // Noon in Tokyo is the day before in Honolulu, so only Japan's calendar gives these dates.
    const zone = process.env.TZ;
    beforeAll(() => {
      process.env.TZ = "Pacific/Honolulu";
    });
    afterAll(() => {
      if (zone === undefined) delete process.env.TZ;
      else process.env.TZ = zone;
    });

    it("shortens to month and day for the phone's bottom bar, on Japan's calendar", () => {
      expect(new Date(2026, 11, 31).getTimezoneOffset()).toBe(600);
      const stay = chosen("checkIn=2026-12-31&checkOut=2027-01-02");
      expect(stayShortText(stay, "en", staysT("en"))).toBe("Dec 31 – Jan 2");
      expect(stayShortText(stay, "ja", staysT("ja"))).toBe("12月31日〜1月2日");
      expect(stayShortText(stay, "ko", staysT("ko"))).toBe("12월 31일 ~ 1월 2일");
    });
  });
});
