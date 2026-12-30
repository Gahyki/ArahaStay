import { BOOKING_STATUSES, type Locale } from "@gahyki/thehotel";
import type { AdminPropertyRow } from "@gahyki/thehotel/admin";
import { localize } from "@gahyki/thehotel/i18n";
import { getTranslations } from "next-intl/server";
import { fieldClass, labelClass, linkClass } from "./fields";

export interface BookingFilterValues {
  property: string;
  status: string;
  from: string;
  to: string;
  q: string;
}

type Props = { locale: Locale; properties: AdminPropertyRow[]; values: BookingFilterValues };

// A plain GET form: filters live in the URL, so a filtered list can be bookmarked and needs no JavaScript.
export async function BookingFilters({ locale, properties, values }: Props) {
  const t = await getTranslations("admin");
  return (
    <form
      method="get"
      className="grid grid-cols-2 gap-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft sm:gap-4 lg:grid-cols-5"
    >
      <h2 className="sr-only">{t("bookings.filters")}</h2>
      <label className={labelClass}>
        {t("bookings.property")}
        <select name="property" defaultValue={values.property} className={fieldClass}>
          <option value="">{t("bookings.allProperties")}</option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>
              {localize(property.name, locale)}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        {t("bookings.status")}
        <select name="status" defaultValue={values.status} className={fieldClass}>
          <option value="">{t("bookings.allStatuses")}</option>
          {BOOKING_STATUSES.map((status) => (
            <option key={status} value={status}>
              {t(`status.${status}`)}
            </option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        {t("bookings.checkInFrom")}
        <input type="date" name="from" defaultValue={values.from} className={fieldClass} />
      </label>
      <label className={labelClass}>
        {t("bookings.checkInTo")}
        <input type="date" name="to" defaultValue={values.to} className={fieldClass} />
      </label>
      <label className={`${labelClass} col-span-2 lg:col-span-1`}>
        {t("bookings.search")}
        <input type="search" name="q" defaultValue={values.q} autoComplete="off" className={fieldClass} />
      </label>
      <div className="col-span-2 flex flex-wrap items-center gap-4 lg:col-span-5">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-lagoon-700 px-5 font-semibold text-white shadow-soft hover:bg-lagoon-800"
        >
          {t("bookings.apply")}
        </button>
        <a href="?" className={linkClass}>
          {t("bookings.reset")}
        </a>
      </div>
    </form>
  );
}
