import type { Locale } from "@gahyki/thehotel";
import type { AdminBookingRow, AdminPropertyRow } from "@gahyki/thehotel/admin";
import { formatDate } from "@gahyki/thehotel/i18n";
import { CircleAlert } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/Badge";
import { Price } from "@/components/ui/Price";
import { localize } from "@/i18n/hotel";
import { Link } from "@/i18n/navigation";
import { StatusBadge } from "./StatusBadge";

type Props = { locale: Locale; rows: AdminBookingRow[]; properties: AdminPropertyRow[] };

export async function BookingList({ locale, rows, properties }: Props) {
  const t = await getTranslations("admin");
  const property = new Map(properties.map((p) => [p.id, p]));
  const names = (row: AdminBookingRow) => {
    const found = property.get(row.propertyId);
    const room = found?.roomTypes.find((type) => type.code === row.roomTypeCode);
    return {
      property: found ? localize(found.name, locale) : row.propertySlug,
      room: room ? localize(room.name, locale) : row.roomTypeCode,
    };
  };
  const stay = (row: AdminBookingRow) => `${formatDate(row.checkIn, locale)} – ${formatDate(row.checkOut, locale)}`;
  const guest = (row: AdminBookingRow) => row.guestName ?? t("booking.erased");
  // TheHotel's flag: money the provider may still owe or hold, which staff settle there (the booking's attempts).
  const attention = (row: AdminBookingRow) =>
    row.paymentAttention && (
      <Badge tone="sand">
        <CircleAlert aria-hidden="true" className="size-4" />
        {t("bookings.paymentAttention")}
      </Badge>
    );

  if (rows.length === 0)
    return <p className="rounded-2xl bg-white p-6 text-ink-600 shadow-soft">{t("bookings.empty")}</p>;

  return (
    <>
      <ul className="space-y-3 md:hidden">
        {rows.map((row) => {
          const { property: propertyName, room } = names(row);
          return (
            <li key={row.id}>
              {/* No aria-label: the card's text (reference, status, guest, stay, total) is the link's name. */}
              <Link
                href={`/admin/bookings/${row.id}`}
                className="block rounded-2xl border border-sand-200 bg-white p-4 shadow-soft hover:border-lagoon-700"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="font-mono font-semibold">{row.reference}</span>
                  <span className="flex flex-wrap justify-end gap-2">
                    {attention(row)}
                    <StatusBadge status={row.status} />
                  </span>
                </span>
                <span className="mt-2 block font-semibold">{guest(row)}</span>
                <span className="block text-sm text-ink-600">
                  {propertyName} · {room}
                </span>
                <span className="block text-sm text-ink-600">
                  {stay(row)} · {t("nights", { count: row.nights })}
                </span>
                <span className="mt-2 block">
                  <Price amount={row.total} currency={row.currency} unit="total" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto rounded-2xl border border-sand-200 bg-white shadow-soft md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-sand-100 text-ink-600">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">
                {t("bookings.reference")}
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                {t("bookings.guest")}
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                {t("bookings.stay")}
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                {t("bookings.room")}
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                {t("booking.total")}
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                {t("bookings.status")}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand-200">
            {rows.map((row) => {
              const { property: propertyName, room } = names(row);
              return (
                <tr key={row.id} className="align-top hover:bg-sand-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/bookings/${row.id}`}
                      aria-label={t("bookings.open", { reference: row.reference })}
                      className="inline-flex min-h-11 items-center font-mono font-semibold text-lagoon-800 underline underline-offset-2"
                    >
                      {row.reference}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className="block font-semibold text-ink-900">{guest(row)}</span>
                    {row.guestEmail && (
                      <span title={row.guestEmail} className="block max-w-56 truncate text-ink-600">
                        {row.guestEmail}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-ink-900">
                    {formatDate(row.checkIn, locale)}
                    <span className="block">– {formatDate(row.checkOut, locale)}</span>
                    <span className="block text-ink-600">{t("nights", { count: row.nights })}</span>
                  </td>
                  <td className="px-4 py-3 text-ink-900">
                    {propertyName}
                    <span className="block text-ink-600">
                      {room} · {t("rooms", { count: row.rooms })}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Price amount={row.total} currency={row.currency} />
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="flex flex-col items-start gap-2">
                      <StatusBadge status={row.status} />
                      {attention(row)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
