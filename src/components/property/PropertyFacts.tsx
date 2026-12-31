import { Clock, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

type Props = {
  /** Japanese order, for taxis and car navigation. */
  address: { postalCode: string | null; place: string };
  /** The building's address in Latin letters, when it has one. */
  romanized: string | null;
  /** At the building, its zone apart (zonedTimeParts): "15:00" and "JST". */
  checkIn: { time: string; zone: string };
  checkOut: { time: string; zone: string };
};

const ICON = "mt-0.5 size-6 shrink-0 text-lagoon-700";

export function PropertyFacts({ address, romanized, checkIn, checkOut }: Props) {
  const t = useTranslations("stays.facts");
  return (
    <dl className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Term icon={<MapPin aria-hidden="true" className={ICON} strokeWidth={1.75} />}>{t("address")}</Term>
        <dd lang="ja" className="mt-1 pl-9 text-ink-900">
          {address.postalCode && <span className="block">{address.postalCode}</span>}
          <span className="block">{address.place}</span>
        </dd>
        {romanized && (
          <dd lang="en" className="pl-9 text-ink-600">
            {romanized}
          </dd>
        )}
        <dd className="mt-1 pl-9 text-sm text-ink-600">{t("addressNote")}</dd>
      </div>
      <div>
        <Term icon={<Clock aria-hidden="true" className={ICON} strokeWidth={1.75} />}>{t("checkIn")}</Term>
        <dd data-check-in="" className="pl-9">
          {t("checkInFrom", checkIn)}
        </dd>
      </div>
      <div>
        <Term icon={<Clock aria-hidden="true" className={ICON} strokeWidth={1.75} />}>{t("checkOut")}</Term>
        <dd data-check-out="" className="pl-9">
          {t("checkOutBy", checkOut)}
        </dd>
      </div>
    </dl>
  );
}

// The icon sits inside the term, so the list stays dl > div > (dt, dd).
function Term({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <dt className="flex items-start gap-3 font-semibold">
      {icon}
      {children}
    </dt>
  );
}
