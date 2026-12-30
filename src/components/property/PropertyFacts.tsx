import { Clock, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";

type Props = {
  /** Japanese order, for taxis and car navigation. */
  address: string;
  romanized: string;
  /** Formatted with TheHotel's formatHotelTime: "15:00 JST". */
  checkIn: string;
  checkOut: string;
};

export function PropertyFacts({ address, romanized, checkIn, checkOut }: Props) {
  const t = useTranslations("stays.facts");
  // The postal code on its own line, as Japanese addresses are written.
  const split = address.indexOf(" ");
  return (
    <dl className="grid gap-5 sm:grid-cols-2">
      <div className="flex gap-3 sm:col-span-2">
        <MapPin aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-lagoon-700" strokeWidth={1.75} />
        <div className="min-w-0">
          <dt className="font-semibold">{t("address")}</dt>
          <dd lang="ja" className="mt-1 text-ink-900">
            <span className="block">{address.slice(0, split)}</span>
            <span className="block">{address.slice(split + 1)}</span>
          </dd>
          <dd lang="en" className="text-ink-600">
            {romanized}
          </dd>
          <dd className="mt-1 text-sm text-ink-600">{t("addressNote")}</dd>
        </div>
      </div>
      <div className="flex gap-3">
        <Clock aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-lagoon-700" strokeWidth={1.75} />
        <div>
          <dt className="font-semibold">{t("checkIn")}</dt>
          <dd data-check-in="">{t("checkInFrom", { time: checkIn })}</dd>
        </div>
      </div>
      <div className="flex gap-3">
        <Clock aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-lagoon-700" strokeWidth={1.75} />
        <div>
          <dt className="font-semibold">{t("checkOut")}</dt>
          <dd data-check-out="">{t("checkOutBy", { time: checkOut })}</dd>
        </div>
      </div>
    </dl>
  );
}
