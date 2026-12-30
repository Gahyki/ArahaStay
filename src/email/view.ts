import { formatHotelDate, formatHotelTime, type IsoDate, type Locale } from "@gahyki/thehotel/client";
import type { BookingMessageLine, MessageKind, OutboundMessageView } from "@gahyki/thehotel/outbox";
import { createTranslator } from "next-intl";
import { formatYen } from "@/lib/price";
import en from "../../messages/en/email.json";
import ja from "../../messages/ja/email.json";
import ko from "../../messages/ko/email.json";
import zhCN from "../../messages/zh-CN/email.json";
import zhTW from "../../messages/zh-TW/email.json";

// Read only here (server code), never sent to browsers.
const messages: Record<Locale, typeof en> = { en, ja, ko, "zh-CN": zhCN, "zh-TW": zhTW };

export interface Row {
  label: string;
  value: string;
}

/** One email, in the guest's language, as plain strings: the HTML and the text version both render it. */
export interface EmailView {
  kind: MessageKind;
  locale: Locale;
  reference: string;
  subject: string;
  brand: string;
  heading: string;
  greeting: string;
  intro: string;
  details: Row[];
  price: { heading: string; lines: Row[]; total: Row };
  money: { heading: string; rows: Row[]; note: string } | null;
  policy: { heading: string; note: string; text: string };
  closing: string[];
}

export function emailView(message: OutboundMessageView): EmailView {
  const { payload, kind } = message;
  const locale = payload.locale;
  const t = createTranslator({ locale, messages: { email: messages[locale] }, namespace: "email" });
  const yen = (amount: number) => formatYen(amount, locale);
  const date = (value: IsoDate) => formatHotelDate(value, locale);
  const lead = kind === "booking_confirmation" ? "confirmation" : "cancellation";

  const line = (item: BookingMessageLine): Row => {
    if (item.kind === "room_night") {
      const night = item.date ? date(item.date) : "";
      return {
        label:
          item.quantity > 1
            ? t("price.roomNightRooms", { rooms: item.quantity, date: night })
            : t("price.roomNight", { date: night }),
        value: yen(item.amountYen),
      };
    }
    if (item.kind === "consumption_tax") return { label: t("price.tax"), value: yen(item.amountYen) };
    const name = item.name ?? item.code;
    return {
      label: item.quantity > 1 ? t("price.feeQuantity", { name, quantity: item.quantity }) : name,
      value: yen(item.amountYen),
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
    heading: t(`${lead}.heading`),
    greeting: t("greeting", { name: payload.guestName }),
    intro: t(`${lead}.intro`),
    details: [
      { label: t("reference"), value: payload.reference },
      { label: t("property"), value: payload.propertyName },
      { label: t("address"), value: payload.propertyAddress },
      { label: t("room"), value: `${payload.roomTypeName} · ${t("rooms", { count: payload.rooms })}` },
      { label: t("guests"), value: guests.join(locale === "en" || locale === "ko" ? ", " : "、") },
      {
        label: t("checkIn"),
        value: t("checkInAt", { date: date(payload.checkIn), time: formatHotelTime(payload.checkInTime, locale) }),
      },
      {
        label: t("checkOut"),
        value: t("checkOutAt", { date: date(payload.checkOut), time: formatHotelTime(payload.checkOutTime, locale) }),
      },
      { label: t("length"), value: t("nights", { count: payload.nights }) },
    ],
    price: {
      heading: t("price.heading"),
      lines: payload.lines.map(line),
      total: { label: t("price.total"), value: yen(payload.totalYen) },
    },
    money:
      kind === "booking_cancellation"
        ? {
            heading: t("cancellation.money"),
            rows: [
              { label: t("cancellation.fee"), value: yen(payload.cancellationFeeYen ?? 0) },
              { label: t("cancellation.refund"), value: yen(payload.refundYen ?? 0) },
            ],
            note: t("cancellation.refundNote"),
          }
        : null,
    policy: { heading: t("policy.heading"), note: t("policy.note"), text: payload.policyText },
    closing: [t("jst"), t("help"), t("signoff")],
  };
}
