import { readFileSync } from "node:fs";
import { formatDate } from "@gahyki/thehotel/client";
import type { BookingMessagePayload, MessageKind, OutboundMessageView } from "@gahyki/thehotel/outbox";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Locale } from "@/i18n/routing";
import { formatZonedDateTime, formatZonedTime } from "@/lib/hotel-time";
import { escapeHtml } from "@/lib/html";
import { formatPrice } from "@/lib/price";
import { renderHtml } from "./html";
import { type BookingEmailMessage, renderBookingEmail } from "./render";
import { BookingEmail } from "./template";
import { emailView } from "./view";

const LOCALES = ["en", "zh-CN", "zh-TW", "ja", "ko"] as const;
const copy = (locale: Locale) => JSON.parse(readFileSync(`messages/${locale}/email.json`, "utf8"));

// A name written to break out of HTML: the email must show it as text.
const NAME = `林<b onclick="x">怡君</b> & 'Co'`;
const POLICY = "Free cancellation until 48 hours before check-in (15:00 JST).\n50% <until> 24 hours & then 100%.";
// The building's tax as TheHotel names it in the guest's language on the queued line.
const TAX: Record<Locale, string> = {
  en: "Consumption tax",
  ja: "消費税",
  "zh-CN": "消费税",
  "zh-TW": "消費稅",
  ko: "소비세",
};
const yen = (amount: number, locale: Locale) => formatPrice(amount, "JPY", locale);
// 00:00 in Tokyo on 14 February 2028, the 14th day before check-in.
const DEADLINE = new Date("2028-02-13T15:00:00.000Z");

// Prices with the consumption tax in them, as the building enters them: the total is the lines' sum.
function message(
  locale: Locale,
  kind: MessageKind = "booking_confirmation",
  rooms = 1,
  taxIncluded = true,
): OutboundMessageView {
  const night = (date: string) => ({
    kind: "room_night" as const,
    code: "room",
    name: null,
    date: date as BookingMessagePayload["checkIn"],
    quantity: rooms,
    unitAmount: 18_000,
    amount: 18_000 * rooms,
  });
  const payload: BookingMessagePayload = {
    version: 2,
    bookingId: "0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12",
    reference: "AB12CD34",
    status: kind === "booking_confirmation" ? "confirmed" : "cancelled",
    locale,
    guestName: NAME,
    propertyName: "Near Araha Beach",
    propertyAddress: "〒904-0000 沖縄県中頭郡北谷町0-0",
    roomTypeName: "Large Family Suite",
    checkIn: "2028-02-28" as BookingMessagePayload["checkIn"],
    checkOut: "2028-03-01" as BookingMessagePayload["checkOut"],
    checkInTime: "15:00" as BookingMessagePayload["checkInTime"],
    checkOutTime: "11:00" as BookingMessagePayload["checkOutTime"],
    timezone: "Asia/Tokyo",
    nights: 2,
    rooms,
    adults: 2,
    children: 1,
    currency: "JPY",
    lines: [
      night("2028-02-28"),
      night("2028-02-29"),
      {
        kind: "fee",
        code: "cleaning",
        name: "Cleaning <fee>",
        date: null,
        quantity: 1,
        unitAmount: 6_000,
        amount: 6_000,
      },
      {
        kind: "tax",
        code: "tax",
        name: TAX[locale],
        date: null,
        quantity: 1,
        unitAmount: taxIncluded ? 3_818 : 4_200,
        amount: taxIncluded ? 3_818 : 4_200,
      },
    ],
    roomSubtotal: 36_000,
    feeTotal: 6_000,
    taxAmount: taxIncluded ? 3_818 : 4_200,
    taxIncluded,
    total: taxIncluded ? 42_000 : 46_200,
    policyText: POLICY,
    cancellationFee: kind === "booking_cancellation" ? 12_600 : null,
    refundAmount: kind === "booking_cancellation" ? 29_400 : null,
  };
  return {
    id: "m1",
    kind,
    status: "sending",
    locale,
    toEmail: "lin.yijun@example.com",
    bookingId: payload.bookingId,
    payload,
    attempts: 1,
    availableAt: new Date(),
    createdAt: new Date(),
  };
}

const render = async (input: OutboundMessageView) => (await renderBookingEmail(input)) as BookingEmailMessage;

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The HTML has this label and value as one table row. */
const htmlRow = (label: string, value: string) =>
  new RegExp(`>${escapeRegExp(escapeHtml(label))}</td><td[^>]*>${escapeRegExp(escapeHtml(value))}</td>`);

describe.each(LOCALES)("booking emails in %s", (locale) => {
  const messages = copy(locale);

  it("confirmation: reference in the subject, the guest's language, policy verbatim, tax-inclusive yen", async () => {
    const email = await render(message(locale));
    expect(email.to).toBe("lin.yijun@example.com");
    expect(email.subject).toBe(messages.confirmation.subject.replace("{reference}", "AB12CD34"));
    expect(email.html).toMatch(new RegExp(`^<!DOCTYPE html><html lang="${locale}">`));
    expect(email.text).toContain(messages.confirmation.heading);
    expect(email.text).toContain(POLICY);
    expect(email.html).toContain(escapeHtml(POLICY));
    const total = `${messages.price.total}${messages.colon}${yen(42_000, locale)}`;
    expect(email.text).toContain(total);
    expect(email.html).toContain(escapeHtml(yen(42_000, locale)));
    const tax = `${messages.price.taxIncluded.replace("{name}", TAX[locale])}${messages.colon}${yen(3_818, locale)}`;
    expect(email.text).toContain(tax);
    expect(email.html).toContain(escapeHtml(messages.price.total));
    expect(email.text).toContain(formatDate("2028-02-29" as never, locale));
    const stay = (template: string, date: string, time: string) =>
      template
        .replace("{date}", formatDate(date as never, locale))
        .replace("{time}", formatZonedTime(time, "Asia/Tokyo", locale));
    const checkIn = stay(messages.checkInAt, "2028-02-28", "15:00");
    const checkOut = stay(messages.checkOutAt, "2028-03-01", "11:00");
    expect(email.text).toContain(`\n${messages.checkIn}${messages.colon}${checkIn}\n`);
    expect(email.text).toContain(`\n${messages.checkOut}${messages.colon}${checkOut}\n`);
    expect(email.html).toMatch(htmlRow(messages.checkIn, checkIn));
    expect(email.html).toMatch(htmlRow(messages.checkOut, checkOut));
    expect(checkIn).toContain(
      { en: "JST", ja: "日本時間", "zh-CN": "日本时间", "zh-TW": "日本時間", ko: "일본 시간" }[locale],
    );
    // TheHotel's payload alone: its one-line address, and no word on when free cancellation ended.
    expect(email.text).toContain(`\n${messages.address}${messages.colon}〒904-0000 沖縄県中頭郡北谷町0-0\n`);
    expect(email.text).not.toContain(messages.policy.freeEnded.split("{deadline}")[0]);
    for (const output of [email.text, email.html]) {
      expect(output).not.toContain(escapeHtml(messages.cancellation.money));
      expect(output).not.toContain(escapeHtml(messages.cancellation.refundNote));
    }
    expect(email.meta).toEqual({
      kind: "booking_confirmation",
      locale,
      reference: "AB12CD34",
      bookingId: "0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12",
    });
  });

  it("cancellation: its own subject, the fee and the refund", async () => {
    const email = await render(message(locale, "booking_cancellation"));
    expect(email.subject).toBe(messages.cancellation.subject.replace("{reference}", "AB12CD34"));
    expect(email.text).toContain(messages.cancellation.heading);
    expect(email.text).toContain(`\n${messages.cancellation.fee}${messages.colon}${yen(12_600, locale)}\n`);
    expect(email.text).toContain(`\n${messages.cancellation.refund}${messages.colon}${yen(29_400, locale)}\n`);
    expect(email.html).toMatch(htmlRow(messages.cancellation.fee, yen(12_600, locale)));
    expect(email.html).toMatch(htmlRow(messages.cancellation.refund, yen(29_400, locale)));
    expect(email.text).toContain(POLICY);
    expect(email.meta.kind).toBe("booking_cancellation");
  });

  it("with the booking read: the address in both forms, and when free cancellation ended before the booking", async () => {
    const extras = {
      address: ["〒904-0000 沖縄県中頭郡北谷町0-0", "0-0 Chatan, Okinawa"],
      freeEndedBeforeBooking: DEADLINE,
    };
    const email = renderBookingEmail(message(locale), extras);
    expect(email.text).toContain(
      `\n${messages.address}${messages.colon}〒904-0000 沖縄県中頭郡北谷町0-0\n0-0 Chatan, Okinawa\n`,
    );
    expect(email.html).toMatch(htmlRow(messages.address, "〒904-0000 沖縄県中頭郡北谷町0-0\n0-0 Chatan, Okinawa"));
    const state = messages.policy.freeEnded.replace("{deadline}", formatZonedDateTime(DEADLINE, "Asia/Tokyo", locale));
    expect(email.text).toContain(`\n${messages.policy.heading}\n${state}\n${messages.policy.note}\n${POLICY}\n`);
    expect(email.html).toContain(escapeHtml(state));
    // A cancellation says what it cost instead.
    expect(renderBookingEmail(message(locale, "booking_cancellation"), extras).text).not.toContain(state);
  });

  it("escapes the guest's name and every other text in the HTML", async () => {
    const email = await render(message(locale));
    expect(email.text).toContain(NAME);
    expect(email.html).toContain(escapeHtml(NAME));
    expect(email.html).not.toContain("<b onclick");
    expect(email.html).not.toContain("<fee>");
    expect(email.html).not.toContain("<until>");
  });

  it("renders exactly what react-dom/server renders, for both kinds", () => {
    for (const kind of ["booking_confirmation", "booking_cancellation"] as const) {
      const view = emailView(message(locale, kind));
      expect(renderHtml(BookingEmail({ view }))).toBe(renderToStaticMarkup(createElement(BookingEmail, { view })));
    }
  });
});

describe("price lines", () => {
  it("names each night, the fee, the tax and the rooms", async () => {
    const text = (await render(message("en", "booking_confirmation", 2))).text;
    expect(text).toContain("Room × 2, Tue, Feb 29, 2028: ¥36,000");
    expect(text).toContain("Cleaning <fee>: ¥6,000");
    expect(text).toContain("Consumption tax included: ¥3,818");
    expect(text).toContain("Total (tax incl.): ¥42,000");
    expect(text).toContain("2 adults, 1 child");
    expect(text).toContain("Large Family Suite · 2 rooms");
  });

  it("adds the tax as a line of its own where the prices leave it out", async () => {
    const text = (await render(message("en", "booking_confirmation", 1, false))).text;
    expect(text).toContain("\nConsumption tax: ¥4,200\n");
    expect(text).toContain("Total (tax incl.): ¥46,200");
  });

  it("writes the check-in time in the building's zone, whatever the guest's language", async () => {
    expect((await render(message("en"))).text).toContain("Mon, Feb 28, 2028, from 15:00 JST");
    expect((await render(message("ja"))).text).toContain("15:00 日本時間");
    // The 24-hour clock in every language, never a day period.
    expect((await render(message("zh-TW"))).text).toContain("15:00 日本時間");
    expect((await render(message("ko"))).text).toContain("15:00 일본 시간");
    for (const locale of ["en", "zh-TW", "ko"] as const) {
      expect((await render(message(locale))).text).not.toMatch(/\b[AP]M\b|上午|下午|오전|오후/);
    }
  });

  it("uses each locale's yen form, never a bare ¥ in Chinese or Korean", async () => {
    expect((await render(message("ja"))).text).toContain("合計（税込）：￥42,000");
    expect((await render(message("zh-CN"))).text).toContain("JP¥42,000");
    expect((await render(message("ko"))).text).toContain("JP¥42,000");
    expect((await render(message("ja"))).text).toContain("大人2名、子ども1名");
  });
});

describe("renderHtml", () => {
  it("refuses raw markup and unsupported values instead of emitting them unescaped", () => {
    const raw = { [`dangerously${"SetInnerHTML"}`]: { __html: "<script>" } };
    expect(() => renderHtml(createElement("p", raw))).toThrow(/raw HTML/);
    expect(() => renderHtml(createElement("p", { style: { margin: 0 } }))).toThrow(TypeError);
    expect(() => renderHtml(createElement("p", { "on:click": "x" }))).toThrow(/unsupported attribute/);
  });

  it("escapes attribute values", () => {
    expect(renderHtml(createElement("a", { href: `x" onmouseover="y` }, "<z>"))).toBe(
      '<a href="x&quot; onmouseover=&quot;y">&lt;z&gt;</a>',
    );
  });
});
