import type { Locale } from "@gahyki/thehotel";
import type { InventoryCalendarDay } from "@gahyki/thehotel/admin";
import { formatHotelDate } from "@gahyki/thehotel/i18n";
import { getTranslations } from "next-intl/server";

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

// Weekday of a calendar date, computed on the date itself (no time zone involved).
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export async function InventoryCalendar({ locale, days }: { locale: Locale; days: InventoryCalendarDay[] }) {
  const t = await getTranslations("admin.inventory");
  const lead = days[0] ? weekday(days[0].date) : 0;
  return (
    <div>
      <ol
        className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-ink-600 sm:gap-2 sm:text-sm"
        aria-hidden="true"
      >
        {WEEKDAYS.map((day) => (
          <li key={day}>{t(`weekday.${day}`)}</li>
        ))}
      </ol>
      <ol className="mt-2 grid grid-cols-7 gap-1 sm:gap-2">
        {WEEKDAYS.slice(0, lead).map((day) => (
          <li key={`before-${day}`} aria-hidden="true" />
        ))}
        {days.map((day) => {
          const closed = !day.exists;
          const label = closed
            ? `${formatHotelDate(day.date, locale)}: ${t("closed")}`
            : `${t("dayLabel", {
                date: formatHotelDate(day.date, locale),
                available: day.available,
                total: day.total,
                booked: day.bookedRooms,
                held: day.heldRooms,
              })}${day.stopSell ? ` · ${t("stopSell")}` : ""}`;
          const muted = closed || day.stopSell || day.available === 0;
          return (
            <li
              key={day.date}
              data-date={day.date}
              data-stop-sell={day.stopSell ? "true" : undefined}
              className={`flex min-h-16 flex-col justify-between rounded-xl border p-1.5 text-left sm:min-h-20 sm:p-2 ${
                muted ? "border-sand-200 bg-sand-100" : "border-sand-200 bg-white"
              }`}
            >
              <span className="sr-only">{label}</span>
              <span aria-hidden="true" className="text-sm font-bold text-ink-900">
                {Number(day.date.slice(8))}
              </span>
              {closed ? (
                <span aria-hidden="true" className="text-xs leading-tight text-ink-600">
                  <span className="sm:hidden">–</span>
                  <span className="hidden sm:inline">{t("closed")}</span>
                </span>
              ) : (
                <span aria-hidden="true" className="leading-tight">
                  <span className="block text-xs font-semibold text-ink-900 tabular-nums sm:text-sm">
                    {t("available", { available: day.available, total: day.total })}
                  </span>
                  {day.stopSell && (
                    <span className="block text-[11px] font-semibold text-sand-700 sm:text-xs">{t("stopSell")}</span>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-sm text-ink-600">{t("legend")}</p>
    </div>
  );
}
