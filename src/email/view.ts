import { formatDate, type IsoDate } from "@gahyki/thehotel/client";
import type { BookingMessageLine, MessageKind, OutboundMessageView } from "@gahyki/thehotel/outbox";
import { createTranslator, hasLocale } from "next-intl";
import { type Locale, routing } from "@/i18n/routing";
import { formatZonedDateTime, formatZonedTime } from "@/lib/hotel-time";
import { formatPrice } from "@/lib/price";
import en from "../../messages/en/email.json";
import ja from "../../messages/ja/email.json";
import ko from "../../messages/ko/email.json";
import zhCN from "../../messages/zh-CN/email.json";
import zhTW from "../../messages/zh-TW/email.json";
import type { EmailExtras } from "./extras";

// Read only here (server code), never sent to browsers.
const messages: Record<Locale, typeof en> = { en, ja, ko, "zh-CN": zhCN, "zh-TW": zhTW };

export interface Row {
  label: string;
  /** One line, or several (an address in two forms). */
  value: string;
}

/** One email, in the guest's language, as plain strings: the HTML and the text version both render it. */
export interface EmailView {
  kind: MessageKind;
  locale: Locale;
  reference: string;
  subject: string;
  brand: string;
  /** Between a label and its value in the text version: ": ", or the full-width "：" in Chinese and Japanese. */
  colon: string;
  heading: string;
  greeting: string;
  intro: string;
  details: Row[];
  price: { heading: string; lines: Row[]; total: Row };
  money: { heading: string; rows: Row[]; note: string } | null;
  /** `state`: free cancellation had ended before the guest booked, said above the stored policy. */
  policy: { heading: string; note: string; state: string | null; text: string };
  closing: string[];
}

/** `extras` (emailExtras) when the booking was read; without them, TheHotel's payload alone. */
export function emailView(message: OutboundMessageView, extras: EmailExtras | null = null): EmailView {
  const { payload, kind } = message;
  // TheHotel books guests only in the site's locales; anything else would read in the default.
  const locale = hasLocale(routing.locales, payload.locale) ? payload.locale : routing.defaultLocale;
  const t = createTranslator({ locale, messages: { email: messages[locale] }, namespace: "email" });
  const money = (amount: number) => formatPrice(amount, payload.currency, locale);
  const time = (value: string) => formatZonedTime(value, payload.timezone, locale);
  const date = (value: IsoDate) => formatDate(value, locale);
  const lead = kind === "booking_confirmation" ? "confirmation" : "cancellation";

  const line = (item: BookingMessageLine): Row => {
    if (item.kind === "room_night") {
      const night = item.date ? date(item.date) : "";
      return {
        label:
          item.quantity > 1
            ? t("price.roomNightRooms", { rooms: item.quantity, date: night })
            : t("price.roomNight", { date: night }),
        value: money(item.amount),
      };
    }
    if (item.kind === "tax") {
      const name = item.name ?? t("price.tax");
      return { label: payload.taxIncluded ? t("price.taxIncluded", { name }) : name, value: money(item.amount) };
    }
    const name = item.name ?? item.code;
    return {
      label: item.quantity > 1 ? t("price.feeQuantity", { name, quantity: item.quantity }) : name,
      value: money(item.amount),
    };
  };

  const guests = [t("adults", { count: payload.adults })];
  if (payload.children > 0) guests.push(t("children", { count: payload.children }));

  return {
    kind,
    locale,
    reference: payload.reference,
    subject: t(`${lead}.subject`, { reference: payload.reference }),
    brand: t("brand"),
    colon: t("colon"),
    heading: t(`${lead}.heading`),
    greeting: t("greeting", { name: payload.guestName }),
    intro: t(`${lead}.intro`),
    details: [
      { label: t("reference"), value: payload.reference },
      { label: t("property"), value: payload.propertyName },
      { label: t("address"), value: extras?.address.join("\n") || payload.propertyAddress },
      { label: t("room"), value: `${payload.roomTypeName} · ${t("rooms", { count: payload.rooms })}` },
      { label: t("guests"), value: guests.join(locale === "en" || locale === "ko" ? ", " : "、") },
      {
        label: t("checkIn"),
        value: t("checkInAt", { date: date(payload.checkIn), time: time(payload.checkInTime) }),
      },
      {
        label: t("checkOut"),
        value: t("checkOutAt", { date: date(payload.checkOut), time: time(payload.checkOutTime) }),
      },
      { label: t("length"), value: t("nights", { count: payload.nights }) },
    ],
    price: {
      heading: t("price.heading"),
      lines: payload.lines.map(line),
      total: { label: t("price.total"), value: money(payload.total) },
    },
    money:
      kind === "booking_cancellation"
        ? {
            heading: t("cancellation.money"),
            rows: [
              { label: t("cancellation.fee"), value: money(payload.cancellationFee ?? 0) },
              { label: t("cancellation.refund"), value: money(payload.refundAmount ?? 0) },
            ],
            note: t("cancellation.refundNote"),
          }
        : null,
    policy: {
      heading: t("policy.heading"),
      note: t("policy.note"),
      state:
        kind === "booking_confirmation" && extras?.freeEndedBeforeBooking
          ? t("policy.freeEnded", {
              deadline: formatZonedDateTime(extras.freeEndedBeforeBooking, payload.timezone, locale),
            })
          : null,
      text: payload.policyText,
    },
    closing: [t("help"), t("signoff")],
  };
}
