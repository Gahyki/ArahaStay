import type { IsoDate } from "@gahyki/thehotel";
import { getInventoryCalendar, listPropertiesForAdmin } from "@gahyki/thehotel/admin";
import { addDays, compareIsoDates, daysInMonth, todayInHotelZone } from "@gahyki/thehotel/dates";
import { localize } from "@gahyki/thehotel/i18n";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { fieldClass, labelClass, linkClass } from "@/components/admin/fields";
import { InventoryCalendar } from "@/components/admin/InventoryCalendar";
import { InventoryForm } from "@/components/admin/InventoryForm";
import { Notice } from "@/components/admin/Notice";
import { Section } from "@/components/admin/Section";
import { Button } from "@/components/ui/Button";
import { requireAdminOrNotFound } from "@/lib/admin-access/require";
import { hotel } from "@/server/hotel";
import { setInventoryAction } from "../actions";
import { errorText, one, pageLocale } from "../params";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.inventory");
  return { title: t("title") };
}

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The month to show (YYYY-MM): from the URL when valid, else the current month in Asia/Tokyo. */
function monthOf(value: string, today: IsoDate): { month: string; from: IsoDate; to: IsoDate } {
  const month = MONTH.test(value) ? value : today.slice(0, 7);
  const from = `${month}-01` as IsoDate;
  const [year, number] = month.split("-").map(Number) as [number, number];
  return { month, from, to: addDays(from, daysInMonth(year, number)) };
}

// A calendar month, not an instant: formatted at UTC midnight so no time zone can shift it.
const monthTitle = (month: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

export default async function AdminInventoryPage({ params, searchParams }: PageProps<"/[locale]/admin/inventory">) {
  const admin = await requireAdminOrNotFound();
  const locale = pageLocale((await params).locale);
  const query = await searchParams;
  const t = await getTranslations("admin.inventory");
  const properties = await listPropertiesForAdmin(hotel, admin);
  const roomTypes = properties.flatMap((property) => property.roomTypes.map((room) => ({ property, room })));
  const chosen = roomTypes.find(({ room }) => room.id === one(query, "roomType")) ?? roomTypes[0];
  const today = todayInHotelZone(hotel.clock.now());
  const { month, from, to } = monthOf(one(query, "month"), today);
  const shift = (months: number) => {
    const [year, number] = month.split("-").map(Number) as [number, number];
    const index = year * 12 + number - 1 + months;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  };
  const link = (target: string) =>
    `?${new URLSearchParams({ ...(chosen ? { roomType: chosen.room.id } : {}), month: target })}`;
  const days = chosen ? await getInventoryCalendar(hotel, admin, { roomTypeId: chosen.room.id, from, to }) : [];
  const saved = one(query, "saved");
  const code = one(query, "error");
  const error = code === "nothing" ? t("nothing") : errorText(code, locale);
  const firstNight = compareIsoDates(from, today) < 0 && compareIsoDates(today, to) < 0 ? today : from;

  return (
    <AdminFrame section="inventory" title={t("title")}>
      {/^\d+$/.test(saved) && <Notice tone="done">{t("saved", { count: Number(saved) })}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft"
      >
        <input type="hidden" name="month" value={month} />
        <label className={`${labelClass} min-w-64 flex-1`}>
          {t("choose")}
          <select name="roomType" defaultValue={chosen?.room.id} className={fieldClass}>
            {properties.map((property) => (
              <optgroup key={property.id} label={localize(property.name, locale)}>
                {property.roomTypes.map((room) => (
                  <option key={room.id} value={room.id}>
                    {localize(room.name, locale)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <Button type="submit" variant="secondary">
          {t("show")}
        </Button>
      </form>
      {chosen && (
        <Section title={`${localize(chosen.property.name, locale)} · ${localize(chosen.room.name, locale)}`}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <a href={link(shift(-1))} className={`inline-flex min-h-11 items-center ${linkClass}`}>
              {t("previous")}
            </a>
            <h3 className="text-lg font-bold">{monthTitle(month, locale)}</h3>
            <a href={link(shift(1))} className={`inline-flex min-h-11 items-center ${linkClass}`}>
              {t("next")}
            </a>
          </div>
          <InventoryCalendar locale={locale} days={days} />
        </Section>
      )}
      {chosen && (
        <Section title={t("set.title")}>
          <InventoryForm
            locale={locale}
            action={setInventoryAction}
            propertyId={chosen.property.id}
            roomTypeId={chosen.room.id}
            month={month}
            from={firstNight}
            last={firstNight}
          />
        </Section>
      )}
    </AdminFrame>
  );
}
