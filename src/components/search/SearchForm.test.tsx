import { readFileSync } from "node:fs";
import { DEFAULT_SETTINGS, type IsoDate } from "@gahyki/thehotel";
import { formatDate } from "@gahyki/thehotel/client";
import { assertBookableStay } from "@gahyki/thehotel/dates";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SITE_TIME_ZONE } from "@/i18n/hotel";
import type { Locale } from "@/i18n/routing";
import { DEFAULT_STAY_QUERY } from "@/lib/stay-query";
import type { SearchIssue } from "./query";
import { SearchForm, type SearchFormProps } from "./SearchForm";

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push() {} }), Link: () => null }));

// 00:30 on 30 December 2026 in Tokyo.
const now = new Date("2026-12-29T15:30:00Z");
const today = "2026-12-30" as IsoDate;
const search = (locale: Locale) => JSON.parse(readFileSync(`messages/${locale}/search.json`, "utf8"));
const decode = (html: string) => html.replaceAll("&#x27;", "'").replaceAll("&amp;", "&");

function render(locale: Locale, props: Partial<SearchFormProps> = {}) {
  return decode(
    renderToStaticMarkup(
      <NextIntlClientProvider locale={locale} messages={{ search: search(locale) }} timeZone="Asia/Tokyo">
        <SearchForm
          id="t"
          action="/search"
          defaults={DEFAULT_STAY_QUERY}
          today={today}
          horizonDays={DEFAULT_SETTINGS.bookingHorizonDays}
          maxNights={DEFAULT_SETTINGS.maxStayNights}
          maxRooms={DEFAULT_SETTINGS.maxRoomsPerHold}
          {...props}
        />
      </NextIntlClientProvider>,
    ),
  );
}

const t = (locale: Locale) => createTranslator({ locale, messages: { search: search(locale) }, namespace: "search" });

function roomOptions(html: string) {
  const select = html.match(/<select id="t-rooms"[^>]*>(.*?)<\/select>/)?.[1] ?? "";
  return [...select.matchAll(/<option value="(\d+)"([^>]*)>/g)].map(([, value, attributes]) => ({
    value: Number(value),
    disabled: attributes?.includes("disabled") ?? false,
    selected: attributes?.includes("selected") ?? false,
  }));
}

describe("SearchForm", () => {
  const tiers = [
    { id: "019a0000-0000-7000-8000-000000001000", name: "Royal Family Suite" },
    { id: "019a0000-0000-7000-8000-000000001001", name: "Large Family Suite" },
    { id: "019a0000-0000-7000-8000-000000001002", name: "Family Suite" },
  ];
  const tierOptions = (html: string) => {
    const select = html.match(/<select id="t-tier"[^>]*>(.*?)<\/select>/)?.[1] ?? "";
    return [...select.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map(([, value, label]) => [
      value,
      label,
    ]);
  };

  it("leaves the tier field out without a ladder (the home page), passing the URL's tier on", () => {
    const html = render("en", {
      action: "/stays/araha-stay",
      defaults: { ...DEFAULT_STAY_QUERY, tier: tiers[1]?.id ?? null },
    });
    expect(html).not.toContain('id="t-tier"');
    expect(html).toContain(`<input type="hidden" name="tier" value="${tiers[1]?.id}"/>`);
    expect(html).toContain('action="/en/stays/araha-stay"');
    expect(render("en", { tiers: tiers.slice(0, 1) })).not.toContain('id="t-tier"');
  });

  it("posts to its page's part named by hash, also without JavaScript", () => {
    expect(render("en", { action: "/stays/araha-stay", hash: "rooms" })).toContain(
      'action="/en/stays/araha-stay#rooms"',
    );
    // Until a streamed target resolves (and without JavaScript), the form posts to its action.
    const target = new Promise<never>(() => {});
    expect(render("ja", { action: "/search", target })).toContain('action="/ja/search"');
  });

  it("gives each field shown its own column on one row, and the button its own", () => {
    const columns = (html: string) => html.match(/--search-columns:([^;"]*)/)?.[1];
    expect(columns(render("en"))).toBe("minmax(0,2.8fr) minmax(0,0.7fr) minmax(0,0.7fr) minmax(0,1.3fr)");
    // The hero's bar: the button as wide as its words.
    expect(columns(render("en", { look: "bar" }))).toBe("minmax(0,2.8fr) minmax(0,0.7fr) minmax(0,0.7fr) auto");
    expect(columns(render("en", { tiers }))).toBe(
      "minmax(0,2.8fr) minmax(0,0.7fr) minmax(0,0.7fr) minmax(0,1.3fr) auto",
    );
    const regions = [
      { code: "okinawa", name: "Okinawa Island" },
      { code: "miyako", name: "Miyako Islands" },
    ];
    expect(columns(render("en", { tiers, regions }))).toBe(
      "minmax(0,1.4fr) minmax(0,2.8fr) minmax(0,0.7fr) minmax(0,0.7fr) minmax(0,1.3fr) auto",
    );
  });

  it("offers the building's tiers by their own names, top first, each with its id", () => {
    expect(tierOptions(render("en", { tiers }))).toEqual([
      ["", "Any room"],
      [tiers[0]?.id, "Royal Family Suite"],
      [tiers[1]?.id, "Large Family Suite or better"],
    ]);
    // The bottom tier or better is every room: listed only when the URL chose it.
    const chosen = render("ja", { tiers, defaults: { ...DEFAULT_STAY_QUERY, tier: tiers[2]?.id ?? null } });
    expect(tierOptions(chosen).at(-1)).toEqual([tiers[2]?.id, t("ja")("form.tierAtLeast", { tier: "Family Suite" })]);
  });

  it("names the last check-in TheHotel accepts when the stay is too far ahead", () => {
    const context = { now, timeZone: SITE_TIME_ZONE, settings: DEFAULT_SETTINGS };
    const last = "2028-06-22" as IsoDate;
    expect(() => assertBookableStay({ checkIn: last, checkOut: "2028-06-23" as IsoDate }, context)).not.toThrow();
    expect(() =>
      assertBookableStay({ checkIn: "2028-06-23" as IsoDate, checkOut: "2028-06-24" as IsoDate }, context),
    ).toThrow(expect.objectContaining({ code: "STAY_TOO_FAR_AHEAD" }));
    const issues: SearchIssue[] = [{ path: "checkIn", code: "STAY_TOO_FAR_AHEAD" }];
    for (const locale of ["en", "ja"] as const) {
      expect(render(locale, { issues })).toContain(t(locale)("errors.tooFar", { last: formatDate(last, locale) }));
    }
  });

  it("puts today in Japan, the night limit and the room limit into their messages", () => {
    const issues: SearchIssue[] = [
      { path: "checkIn", code: "STAY_IN_PAST" },
      { path: "checkOut", code: "STAY_TOO_LONG" },
      { path: "rooms", code: "OCCUPANCY_INVALID" },
    ];
    const html = render("en", { issues, maxNights: 14, maxRooms: 6 });
    expect(html).toContain(t("en")("errors.inPast", { today: formatDate(today, "en") }));
    expect(html).toContain(t("en")("errors.tooLong", { max: 14 }));
    expect(html).toContain(t("en")("errors.roomsInvalid", { max: 6 }));
  });

  it("offers 1 to maxRooms rooms and greys out more rooms than guests", () => {
    const options = roomOptions(render("en", { defaults: { ...DEFAULT_STAY_QUERY, guests: 2 }, maxRooms: 6 }));
    expect(options.map((option) => option.value)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(options.filter((option) => option.disabled).map((option) => option.value)).toEqual([3, 4, 5, 6]);
    const one = roomOptions(render("en", { defaults: { ...DEFAULT_STAY_QUERY, guests: 1 } }));
    expect(one.filter((option) => !option.disabled).map((option) => option.value)).toEqual([1]);
    expect(one.find((option) => option.selected)?.value).toBe(1);
  });

  it("starts the calendar's weeks on Monday in zh-CN and on Sunday in ja", () => {
    const headers = (html: string) => [...html.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map(([, day]) => day);
    expect(headers(render("zh-CN")).slice(0, 7)).toEqual(["一", "二", "三", "四", "五", "六", "日"]);
    expect(headers(render("ja")).slice(0, 7)).toEqual(["日", "月", "火", "水", "木", "金", "土"]);
  });

  it("lets the chosen dates wrap only before the weekday, and an English date at its spaces", () => {
    const stay = { checkIn: "2027-03-10" as IsoDate, checkOut: "2027-03-13" as IsoDate };
    const dates = (locale: Locale) => render(locale, { defaults: { ...DEFAULT_STAY_QUERY, stay } });
    const nowrap = (text: string) => `<span class="whitespace-nowrap">${text}</span>`;
    expect(dates("zh-CN")).toContain(`${nowrap("2027年3月10日")}<wbr/>${nowrap("周三")}`);
    expect(dates("zh-TW")).toContain(`${nowrap("2027年3月13日")}<wbr/>${nowrap("週六")}`);
    expect(dates("ko")).toContain(`${nowrap("2027년 3월 10일")}<wbr/>${nowrap(" (수)")}`);
    const en = dates("en");
    expect(en).toContain(">Wed, Mar 10, 2027<");
    expect(en).not.toContain("<wbr/>");
  });
});
