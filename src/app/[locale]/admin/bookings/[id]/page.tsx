import { type BookingStatus, isHotelError } from "@gahyki/thehotel";
import { listPropertiesForAdmin } from "@gahyki/thehotel/admin";
import { canTransition, getBooking } from "@gahyki/thehotel/booking";
import { addDays, compareIsoDates, todayInHotelZone } from "@gahyki/thehotel/dates";
import { formatHotelDate, formatHotelDateTime, localize } from "@gahyki/thehotel/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { linkClass } from "@/components/admin/fields";
import { Notice } from "@/components/admin/Notice";
import { PaymentAttempts } from "@/components/admin/PaymentAttempts";
import { Facts, Section } from "@/components/admin/Section";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Price } from "@/components/ui/Price";
import { Link } from "@/i18n/navigation";
import { requireAdminOrNotFound } from "@/lib/admin-access/require";
import { isId } from "@/lib/ids";
import { formatYen } from "@/lib/price";
import { hotel } from "@/server/hotel";
import { checkInAction, checkOutAction, noShowAction } from "../../actions";
import { errorText, one, pageLocale } from "../../params";

type Props = PageProps<"/[locale]/admin/bookings/[id]">;

async function load(id: string) {
  if (!isId(id)) notFound();
  try {
    return await getBooking(hotel, id);
  } catch (error) {
    if (isHotelError(error) && error.code === "BOOKING_NOT_FOUND") notFound();
    throw error;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.booking");
  return { title: t("title", { reference: "" }).trim() };
}

const DONE = ["checked_in", "checked_out", "no_show", "cancelled", "cancelled_no_email"] as const;
// TheHotel's order for staff: family name first when every letter is Han, kana or Hangul.
const FAMILY_FIRST =
  /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Common}\p{Script=Inherited}]+$/u;

export default async function AdminBookingPage({ params, searchParams }: Props) {
  const admin = await requireAdminOrNotFound();
  const { locale: raw, id } = await params;
  const locale = pageLocale(raw);
  const query = await searchParams;
  const booking = await load(id);
  const property = (await listPropertiesForAdmin(hotel, admin)).find((row) => row.id === booking.propertyId);
  const room = property?.roomTypes.find((type) => type.id === booking.roomTypeId);
  const t = await getTranslations("admin");
  const done = DONE.find((value) => value === one(query, "done"));
  const code = one(query, "error");
  const error = code === "paymentBusy" ? t("booking.paymentBusy") : errorText(code, locale);
  const { guest } = booking;
  const familyFirst = FAMILY_FIRST.test(`${guest.familyName ?? ""}${guest.givenName ?? ""}`);
  const native = (familyFirst ? [guest.familyName, guest.givenName] : [guest.givenName, guest.familyName])
    .filter(Boolean)
    .join(familyFirst ? "" : " ");
  const latin = [guest.givenNameLatin, guest.familyNameLatin].filter(Boolean).join(" ");
  const can = (to: BookingStatus) => canTransition(booking.status, to);
  // TheHotel also refuses check-in before the check-in date and a no-show until the day after it (Asia/Tokyo).
  const sinceCheckIn = compareIsoDates(todayInHotelZone(hotel.clock.now()), booking.stay.checkIn);
  const opensOn: Partial<Record<BookingStatus, string>> = {
    ...(sinceCheckIn < 0 ? { checked_in: formatHotelDate(booking.stay.checkIn, locale) } : {}),
    ...(sinceCheckIn <= 0 ? { no_show: formatHotelDate(addDays(booking.stay.checkIn, 1), locale) } : {}),
  };
  const hidden = (
    <>
      <input type="hidden" name="bookingId" value={booking.id} />
      <input type="hidden" name="locale" value={locale} />
    </>
  );
  const moves = [
    { to: "checked_in", action: checkInAction, label: t("booking.checkIn_action") },
    { to: "checked_out", action: checkOutAction, label: t("booking.checkOut_action") },
    { to: "no_show", action: noShowAction, label: t("booking.noShow_action") },
  ] as const;
  const later = [
    ...(can("checked_in") && opensOn.checked_in ? [t("booking.checkInFrom", { date: opensOn.checked_in })] : []),
    ...(can("no_show") && opensOn.no_show ? [t("booking.noShowFrom", { date: opensOn.no_show })] : []),
  ];
  const events = [
    ["confirmed", booking.confirmedAt],
    ["checkedIn", booking.checkedInAt],
    ["checkedOut", booking.checkedOutAt],
    ["noShow", booking.noShowAt],
  ] as const;

  return (
    <AdminFrame
      section="bookings"
      title={t("booking.title", { reference: booking.reference })}
      back={
        <Link href="/admin" className={`inline-flex min-h-11 items-center ${linkClass}`}>
          {t("booking.back")}
        </Link>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={booking.status} />
        <span className="text-sm text-ink-600">
          {t("booking.created", { date: formatHotelDateTime(booking.createdAt, locale) })}
        </span>
      </div>
      {done && <Notice tone="done">{t(`booking.done.${done}`)}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t("booking.stay")}>
          <Facts
            rows={[
              [t("booking.property"), property ? localize(property.name, locale) : booking.propertyId],
              [t("booking.room"), room ? localize(room.name, locale) : booking.roomTypeId],
              [t("booking.checkIn"), formatHotelDateTime(booking.checkInAt, locale)],
              [t("booking.checkOut"), formatHotelDate(booking.stay.checkOut, locale)],
              [t("booking.length"), t("nights", { count: booking.nights })],
              [
                t("booking.party"),
                [
                  t("adults", { count: booking.occupancy.adults }),
                  ...(booking.occupancy.children > 0 ? [t("children", { count: booking.occupancy.children })] : []),
                  t("rooms", { count: booking.occupancy.rooms }),
                ].join(" · "),
              ],
            ]}
          />
        </Section>

        <Section title={t("booking.guest")}>
          <Facts
            rows={[
              [t("booking.name"), native || t("booking.erased")],
              [t("booking.latinName"), latin || t("booking.erased")],
              [t("booking.email"), guest.email ?? t("booking.erased")],
              [t("booking.phone"), guest.phoneE164 ?? t("booking.erased")],
              [t("booking.language"), t(`language.${booking.locale}`)],
              [t("booking.requests"), booking.specialRequests ?? t("booking.none")],
            ]}
          />
        </Section>

        <Section title={t("booking.price")}>
          <Facts
            rows={[
              ...booking.quote.lines.map((line): [string, string] => [
                line.kind === "room_night" && line.date
                  ? `${t("booking.roomNight", { date: formatHotelDate(line.date, locale) })}${line.quantity > 1 ? ` × ${line.quantity}` : ""}`
                  : line.kind === "consumption_tax"
                    ? t("booking.tax")
                    : line.name
                      ? localize(line.name, locale)
                      : line.code,
                formatYen(line.amountYen, locale),
              ]),
              [t("booking.total"), <Price key="total" amount={booking.quote.totalYen} />],
              [t("booking.paid"), <Price key="paid" amount={booking.payment.paidYen} />],
              [t("booking.refunded"), <Price key="refunded" amount={booking.payment.refundedYen} />],
            ]}
          />
        </Section>

        <Section title={t("booking.policy")}>
          <p className="text-sm text-ink-600">
            {t("booking.policyNote", { language: t(`language.${booking.policy.locale}`) })}
          </p>
          <p lang={booking.policy.locale} className="mt-2 whitespace-pre-line">
            {booking.policy.text}
          </p>
        </Section>

        {booking.cancellation && (
          <Section title={t("booking.cancellation")}>
            <Facts
              rows={[
                [
                  t("booking.cancelledAt", { date: formatHotelDateTime(booking.cancellation.at, locale) }),
                  t(`booking.cancelledBy.${booking.cancellation.by}`),
                ],
                [t("booking.reason"), booking.cancellation.reason ?? t(`booking.code.${booking.cancellation.code}`)],
                [t("booking.fee"), <Price key="fee" amount={booking.cancellation.feeYen ?? 0} />],
              ]}
            />
          </Section>
        )}

        <Section title={t("booking.payments")}>
          <PaymentAttempts locale={locale} attempts={booking.payment.attempts} />
        </Section>

        <Section title={t("booking.timeline")}>
          <ul className="space-y-1">
            <li>{t("booking.created", { date: formatHotelDateTime(booking.createdAt, locale) })}</li>
            {events.map(([event, at]) =>
              at ? (
                <li key={event}>{t(`booking.events.${event}`, { date: formatHotelDateTime(at, locale) })}</li>
              ) : null,
            )}
          </ul>
        </Section>

        <Section title={t("booking.actions")}>
          {moves.some(({ to }) => can(to)) || can("cancelled") ? (
            <div className="flex flex-wrap gap-3">
              {moves.map(({ to, action, label }) =>
                can(to) && !opensOn[to] ? (
                  <form key={to} action={action}>
                    {hidden}
                    <Button
                      type="submit"
                      variant={to === "checked_in" || to === "checked_out" ? "primary" : "secondary"}
                    >
                      {label}
                    </Button>
                  </form>
                ) : null,
              )}
              {can("cancelled") && (
                <ButtonLink href={`/admin/bookings/${booking.id}/cancel`} variant="secondary">
                  {t("booking.cancel_action")}
                </ButtonLink>
              )}
              {later.map((line) => (
                <p key={line} className="w-full text-sm text-ink-600">
                  {line}
                </p>
              ))}
            </div>
          ) : (
            <p className="text-ink-600">{t("booking.noActions")}</p>
          )}
        </Section>
      </div>
    </AdminFrame>
  );
}
