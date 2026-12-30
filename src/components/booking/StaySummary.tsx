import { formatHotelDate, type Locale, localize, tierKindLabel } from "@gahyki/thehotel/client";
import type { HoldView } from "@gahyki/thehotel/inventory";
import { BedDouble, CalendarDays, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/Badge";
import type { FreeCancellation } from "./cancellation";

type Props = {
  hold: Pick<HoldView, "stay" | "occupancy" | "quote" | "property" | "roomType" | "ratePlan">;
  locale: Locale;
  free: FreeCancellation;
};

export function StaySummary({ hold, locale, free }: Props) {
  const t = useTranslations("booking.summary");
  const bar = useTranslations("stays.bar");
  const { stay, occupancy, roomType, ratePlan } = hold;
  const guests = occupancy.adults + occupancy.children;
  const tier = tierKindLabel(roomType.tier.kind, locale);
  const room = localize(roomType.name, locale);
  return (
    <section aria-labelledby="summary-heading" className="space-y-3">
      <h2 id="summary-heading" className="sr-only">
        {t("heading")}
      </h2>
      <p className="text-lg font-bold text-ink-900">{localize(hold.property.name, locale)}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="lagoon">{tier}</Badge>
        {room !== tier && <span className="font-semibold text-ink-900">{room}</span>}
      </div>
      <ul className="space-y-1.5 text-ink-900">
        <li className="flex items-start gap-2">
          <CalendarDays aria-hidden="true" className="mt-1 size-4 shrink-0 text-lagoon-700" strokeWidth={1.75} />
          <span>
            {bar("dates", {
              checkIn: formatHotelDate(stay.checkIn, locale),
              checkOut: formatHotelDate(stay.checkOut, locale),
            })}
            <span className="whitespace-nowrap text-ink-600"> · {t("nights", { count: hold.quote.nights })}</span>
          </span>
        </li>
        <li className="flex items-start gap-2">
          <Users aria-hidden="true" className="mt-1 size-4 shrink-0 text-lagoon-700" strokeWidth={1.75} />
          <span>
            {t("guests", { count: guests })} · {t("rooms", { count: occupancy.rooms })}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <BedDouble aria-hidden="true" className="mt-1 size-4 shrink-0 text-lagoon-700" strokeWidth={1.75} />
          <span>
            {localize(ratePlan.name, locale)}
            <span className="text-ink-600">
              {" · "}
              <span data-testid="summary-cancellation">
                {!ratePlan.refundable
                  ? t("nonRefundable")
                  : free.kind === "until"
                    ? t("refundable")
                    : t("cancellationFee")}
              </span>
            </span>
          </span>
        </li>
      </ul>
    </section>
  );
}
