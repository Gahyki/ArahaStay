import { readFileSync } from "node:fs";
import type { Locale } from "@gahyki/thehotel";
import { formatHotelDate, formatHotelTime } from "@gahyki/thehotel/client";
import type { BookingMessagePayload, MessageKind, OutboundMessageView } from "@gahyki/thehotel/outbox";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { escapeHtml } from "@/lib/html";
import { formatYen } from "@/lib/price";
import { renderHtml } from "./html";
import { type BookingEmailMessage, renderBookingEmail } from "./render";
import { BookingEmail } from "./template";
import { emailView } from "./view";

const LOCALES = ["en", "zh-CN", "zh-TW", "ja", "ko"] as const;
const copy = (locale: Locale) => JSON.parse(readFileSync(`messages/${locale}/email.json`, "utf8"));

// A name written to break out of HTML: the email must show it as text.
const NAME = `林<b onclick="x">怡君</b> & 'Co'`;
const POLICY = "Free cancellation until 48 hours before check-in (15:00 JST).\n50% <until> 24 hours & then 100%.";

function message(locale: Locale, kind: MessageKind = "booking_confirmation", rooms = 1): OutboundMessageView {
  const night = (date: string) => ({
    kind: "room_night" as const,
    code: "room",
    name: null,
    date: date as BookingMessagePayload["checkIn"],
    quantity: rooms,
    unitYen: 18_000,
    amountYen: 18_000 * rooms,
  });
  const payload: BookingMessagePayload = {
    version: 1,
    bookingId: "0b5c6a1e-3f7d-4c2a-9e1b-2d4f6a8c0e12",
    reference: "AB12CD34",
    status: kind === "booking_confirmation" ? "confirmed" : "cancelled",
    locale,
    guestName: NAME,
    propertyName: "Near Araha Beach",
    propertyAddress: "〒904-0000 沖縄県中頭郡北谷町0-0",
    roomTypeName: "Double King",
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
        unitYen: 6_000,
        amountYen: 6_000,
      },
      {
        kind: "consumption_tax",
        code: "consumption_tax",
        name: null,
        date: null,
        quantity: 1,
        unitYen: 4_200,
        amountYen: 4_200,
      },
    ],
    roomSubtotalYen: 36_000,
    feesYen: 6_000,
    taxYen: 4_200,
    totalYen: 46_200,
    policyText: POLICY,
    cancellationFeeYen: kind === "booking_cancellation" ? 13_860 : null,
    refundYen: kind === "booking_cancellation" ? 32_340 : null,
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
    const total = `${messages.price.total}: ${formatYen(46_200, locale)}`;
    expect(email.text).toContain(total);
    expect(email.html).toContain(escapeHtml(formatYen(46_200, locale)));
    expect(email.html).toContain(escapeHtml(messages.price.total));
    expect(email.text).toContain(formatHotelDate("2028-02-29" as never, locale));
    const stay = (template: string, date: string, time: string) =>
      template
        .replace("{date}", formatHotelDate(date as never, locale))
        .replace("{time}", formatHotelTime(time as never, locale));
    const checkIn = stay(messages.checkInAt, "2028-02-28", "15:00");
    const checkOut = stay(messages.checkOutAt, "2028-03-01", "11:00");
    expect(email.text).toContain(`\n${messages.checkIn}: ${checkIn}\n`);
    expect(email.text).toContain(`\n${messages.checkOut}: ${checkOut}\n`);
    expect(email.html).toMatch(htmlRow(messages.checkIn, checkIn));
    expect(email.html).toMatch(htmlRow(messages.checkOut, checkOut));
    expect(checkIn).toContain("15:00 JST");
    expect(email.text).toContain(messages.jst);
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
    expect(email.text).toContain(`\n${messages.cancellation.fee}: ${formatYen(13_860, locale)}\n`);
    expect(email.text).toContain(`\n${messages.cancellation.refund}: ${formatYen(32_340, locale)}\n`);
    expect(email.html).toMatch(htmlRow(messages.cancellation.fee, formatYen(13_860, locale)));
    expect(email.html).toMatch(htmlRow(messages.cancellation.refund, formatYen(32_340, locale)));
    expect(email.text).toContain(POLICY);
    expect(email.meta.kind).toBe("booking_cancellation");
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
    expect(text).toContain("Consumption tax: ¥4,200");
    expect(text).toContain("Total (tax incl.): ¥46,200");
    expect(text).toContain("2 adults, 1 child");
    expect(text).toContain("Double King · 2 rooms");
  });

  it("uses each locale's yen form, never a bare ¥ in Chinese or Korean", async () => {
    expect((await render(message("ja"))).text).toContain("合計（税込）: ￥46,200");
    expect((await render(message("zh-CN"))).text).toContain("JP¥46,200");
    expect((await render(message("ko"))).text).toContain("JP¥46,200");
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
