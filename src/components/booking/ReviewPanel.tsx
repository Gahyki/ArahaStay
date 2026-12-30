import { formatHotelDate, formatHotelDateTime, formatHotelTime, type Locale, localize } from "@gahyki/thehotel/client";
import type { HoldView } from "@gahyki/thehotel/inventory";
import { CalendarDays, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Price } from "@/components/ui/Price";
import { formatYen } from "@/lib/price";
import { type ReviewLine, reviewLines, taxPercent } from "./review-lines";

type Props = {
  hold: Pick<HoldView, "stay" | "quote" | "property">;
  locale: Locale;
  /** renderPolicyText(hold.policy, locale): the words TheHotel stores with the booking. */
  policyText: string;
  /** freeCancellationDeadline(hold.policy), or null when the rate has no free window. */
  freeUntil: Date | null;
};

function lineKey(line: ReviewLine): string {
  if (line.kind === "rooms") return `rooms-${line.unitYen}-${line.rooms}`;
  return line.kind === "fee" ? `fee-${line.code}` : "tax";
}

/** The review: check-in and check-out in JST, the quote's lines and total, and the cancellation policy. */
export function ReviewPanel({ hold, locale, policyText, freeUntil }: Props) {
  const t = useTranslations("booking.review");
  const label = (line: ReviewLine): string => {
    if (line.kind === "rooms") {
      const rate = formatYen(line.unitYen, locale);
      return line.rooms === 1
        ? t("roomLine", { nights: line.nights, rate })
        : t("roomsLine", { rooms: line.rooms, nights: line.nights, rate });
    }
    if (line.kind === "fee") {
      const name = line.name ? localize(line.name, locale) : t("fee");
      return line.quantity > 1 ? t("feeTimes", { name, quantity: line.quantity }) : name;
    }
    return t("tax", { percent: taxPercent(line.basisPoints) });
  };

  return (
    <section aria-labelledby="review-heading" className="space-y-5">
      <h2 id="review-heading" className="text-xl font-bold">
        {t("heading")}
      </h2>

      <dl className="grid grid-cols-2 gap-3">
        {(
          [
            ["checkIn", hold.stay.checkIn, t("from", { time: formatHotelTime(hold.property.checkInTime, locale) })],
            ["checkOut", hold.stay.checkOut, t("until", { time: formatHotelTime(hold.property.checkOutTime, locale) })],
          ] as const
        ).map(([key, date, time]) => (
          <div key={key} className="rounded-xl border border-sand-200 bg-white p-3">
            <dt className="flex items-center gap-1.5 text-sm text-ink-600">
              <CalendarDays aria-hidden="true" className="size-4 text-lagoon-700" strokeWidth={1.75} />
              {t(key)}
            </dt>
            <dd className="mt-1 font-semibold text-ink-900">{formatHotelDate(date, locale)}</dd>
            <dd className="text-sm text-ink-600">{time}</dd>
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
                <td className="py-1.5 text-right tabular-nums text-ink-900">{formatYen(line.amountYen, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 border-t border-sand-200 pt-3">
          <span className="font-semibold">{t("total")}</span>
          <span data-testid="review-total">
            <Price amount={hold.quote.totalYen} size="lg" />
          </span>
        </div>
      </div>

      <div>
        <h3 className="font-semibold">{t("policy")}</h3>
        <p className="mt-2 flex items-start gap-2 font-semibold text-lagoon-800">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
          <span data-testid="free-until">
            {freeUntil ? t("freeUntil", { deadline: formatHotelDateTime(freeUntil, locale) }) : t("noFree")}
          </span>
        </p>
        <p className="mt-2 text-sm text-ink-600" data-testid="policy-text">
          {policyText}
        </p>
      </div>
    </section>
  );
}
