import { formatDate, type Locale } from "@gahyki/thehotel/client";
import type { HoldView } from "@gahyki/thehotel/inventory";
import { CalendarDays, CircleAlert, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Price } from "@/components/ui/Price";
import { localize } from "@/i18n/hotel";
import { formatZonedDateTime, formatZonedTime } from "@/lib/hotel-time";
import { formatPrice, totalOf } from "@/lib/price";
import type { FreeCancellation } from "./cancellation";
import { type ReviewLine, reviewLines, taxPercent } from "./review-lines";

type Props = {
  hold: Pick<HoldView, "stay" | "quote" | "property">;
  locale: Locale;
  /** renderPolicyText(hold.policy, locale): the words TheHotel stores with the booking. */
  policyText: string;
  /** freeCancellation(freeCancellationDeadline(hold.policy), the server's now). */
  free: FreeCancellation;
};

function lineKey(line: ReviewLine): string {
  if (line.kind === "rooms") return `rooms-${line.unitAmount}-${line.rooms}`;
  return line.kind === "fee" ? `fee-${line.code}` : "tax";
}

/** The review: check-in and check-out in the building's zone, the quote's lines and total, and the cancellation policy. */
export function ReviewPanel({ hold, locale, policyText, free }: Props) {
  const t = useTranslations("booking.review");
  const { currency } = hold.quote;
  const zone = hold.property.timezone;
  const money = (amount: number) => formatPrice(amount, currency, locale);
  const label = (line: ReviewLine): string => {
    if (line.kind === "rooms") {
      const rate = money(line.unitAmount);
      return line.rooms === 1
        ? t("roomLine", { nights: line.nights, rate })
        : t("roomsLine", { rooms: line.rooms, nights: line.nights, rate });
    }
    if (line.kind === "fee") {
      const name = line.name ? localize(line.name, locale) : t("fee");
      return line.quantity > 1 ? t("feeTimes", { name, quantity: line.quantity }) : name;
    }
    const tax = { name: localize(line.name, locale), percent: taxPercent(line.basisPoints) };
    return line.included ? t("taxIncluded", tax) : t("tax", tax);
  };

  return (
    <section aria-labelledby="review-heading" className="space-y-5">
      <h2 id="review-heading" className="text-xl font-bold">
        {t("heading")}
      </h2>

      <dl className="divide-y divide-sand-200 rounded-xl border border-sand-200">
        {(
          [
            [
              "checkIn",
              hold.stay.checkIn,
              t("from", { time: formatZonedTime(hold.property.checkInTime, zone, locale) }),
            ],
            [
              "checkOut",
              hold.stay.checkOut,
              t("until", { time: formatZonedTime(hold.property.checkOutTime, zone, locale) }),
            ],
          ] as const
        ).map(([key, date, time]) => (
          <div key={key} className="flex items-start justify-between gap-3 px-3 py-2.5">
            <dt className="flex min-w-0 items-center gap-1.5 text-sm text-ink-600">
              <CalendarDays aria-hidden="true" className="size-4 text-lagoon-700" strokeWidth={1.75} />
              {t(key)}
            </dt>
            <dd className="text-right" data-testid={`review-${key}`}>
              <span className="block font-semibold whitespace-nowrap text-ink-900">{formatDate(date, locale)}</span>
              <span className="block text-sm text-ink-600">{time}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div>
        <h3 className="font-semibold">{t("breakdown")}</h3>
        <table className="mt-2 w-full text-sm" data-testid="review-lines">
          <tbody>
            {reviewLines(hold.quote).map((line) => (
              <tr key={lineKey(line)}>
                <th scope="row" className="py-1.5 pr-3 text-left font-normal text-ink-600">
                  {label(line)}
                </th>
                <td className="py-1.5 text-right tabular-nums text-ink-900">{money(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 border-t border-sand-200 pt-3">
          <span className="font-semibold">{t("total")}</span>
          <span data-testid="review-total">
            <Price {...totalOf(hold.quote)} size="lg" />
          </span>
        </div>
      </div>

      <div>
        <h3 className="font-semibold">{t("policy")}</h3>
        <p
          className={`mt-2 flex items-start gap-2 font-semibold ${free.kind === "until" ? "text-lagoon-800" : "text-ink-900"}`}
        >
          {free.kind === "until" ? (
            <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
          ) : (
            <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
          )}
          <span data-testid="free-until">
            {free.kind === "none"
              ? t("noFree")
              : t(free.kind === "until" ? "freeUntil" : "freeEnded", {
                  deadline: formatZonedDateTime(free.deadline, zone, locale),
                })}
          </span>
        </p>
        <p className="mt-2 text-sm whitespace-pre-line text-ink-600" data-testid="policy-text">
          {policyText}
        </p>
      </div>
    </section>
  );
}
