import { BOOKING_STATUSES, type BookingStatus, type IsoDate, isHotelError } from "@gahyki/thehotel";
import { type AdminBookingFilter, listBookingsForAdmin, listPropertiesForAdmin } from "@gahyki/thehotel/admin";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { BookingFilters, type BookingFilterValues } from "@/components/admin/BookingFilters";
import { BookingList } from "@/components/admin/BookingList";
import { linkClass } from "@/components/admin/fields";
import { Notice } from "@/components/admin/Notice";
import { requireAdminOrNotFound } from "@/lib/admin-access/require";
import { hotel } from "@/server/hotel";
import { errorText, one, pageLocale } from "./params";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.bookings");
  return { title: t("title") };
}

export default async function AdminBookingsPage({ params, searchParams }: PageProps<"/[locale]/admin">) {
  const admin = await requireAdminOrNotFound();
  const locale = pageLocale((await params).locale);
  const query = await searchParams;
  const t = await getTranslations("admin");
  const values: BookingFilterValues = {
    property: one(query, "property"),
    status: one(query, "status"),
    from: one(query, "from"),
    to: one(query, "to"),
    q: one(query, "q").trim(),
  };
  const cursor = one(query, "cursor");
  const filter: AdminBookingFilter = {
    limit: 25,
    cursor: cursor || null,
    ...(values.property ? { propertyId: values.property } : {}),
    ...((BOOKING_STATUSES as readonly string[]).includes(values.status)
      ? { statuses: [values.status as BookingStatus] }
      : {}),
    ...(values.from ? { checkInFrom: values.from as IsoDate } : {}),
    ...(values.to ? { checkInTo: values.to as IsoDate } : {}),
    ...(values.q ? { search: values.q } : {}),
  };
  const properties = await listPropertiesForAdmin(hotel, admin);
  let page: Awaited<ReturnType<typeof listBookingsForAdmin>> = { items: [], nextCursor: null };
  let error: string | null = null;
  try {
    page = await listBookingsForAdmin(hotel, admin, filter);
  } catch (caught) {
    if (!isHotelError(caught)) throw caught;
    error = errorText(caught.code, locale);
  }
  const keep = Object.entries(values).filter(([, value]) => value !== "");
  const older = page.nextCursor ? `?${new URLSearchParams([...keep, ["cursor", page.nextCursor]])}` : null;

  return (
    <AdminFrame section="bookings" title={t("bookings.title")}>
      <BookingFilters locale={locale} properties={properties} values={values} />
      {error && <Notice tone="error">{error}</Notice>}
      <BookingList locale={locale} rows={page.items} properties={properties} />
      <div className="flex flex-wrap gap-6">
        {cursor && (
          <a href={`?${new URLSearchParams(keep)}`} className={`inline-flex min-h-11 items-center ${linkClass}`}>
            {t("bookings.newest")}
          </a>
        )}
        {older && (
          <a href={older} className={`inline-flex min-h-11 items-center ${linkClass}`}>
            {t("bookings.older")}
          </a>
        )}
      </div>
    </AdminFrame>
  );
}
