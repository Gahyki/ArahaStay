import { isHotelError } from "@gahyki/thehotel";
import { getBooking, previewCancellation } from "@gahyki/thehotel/booking";
import type { CancellationEvaluation } from "@gahyki/thehotel/cancellation";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AdminFrame } from "@/components/admin/AdminFrame";
import { fieldClass, labelClass, linkClass } from "@/components/admin/fields";
import { Notice } from "@/components/admin/Notice";
import { Facts, Section } from "@/components/admin/Section";
import { Button } from "@/components/ui/Button";
import { Price } from "@/components/ui/Price";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { requireAdminOrNotFound } from "@/lib/admin-access/require";
import { isId } from "@/lib/ids";
import { hotel } from "@/server/hotel";
import { cancelBookingAction } from "../../../actions";
import { one, pageLocale } from "../../../params";

type Props = PageProps<"/[locale]/admin/bookings/[id]/cancel">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.booking");
  return { title: t("cancel_action") };
}

export default async function AdminCancelPage({ params, searchParams }: Props) {
  await requireAdminOrNotFound();
  const { locale: raw, id } = await params;
  const locale = pageLocale(raw);
  if (!isId(id)) notFound();
  const t = await getTranslations("admin");
  const booking = await getBooking(hotel, id).catch((error) => {
    if (isHotelError(error) && error.code === "BOOKING_NOT_FOUND") notFound();
    throw error;
  });
  // What cancelling now costs, from the policy stored with the booking, in the building's zone.
  let preview: CancellationEvaluation | null = null;
  try {
    preview = await previewCancellation(hotel, id);
  } catch (error) {
    if (!isHotelError(error) || error.code !== "BOOKING_STATE_INVALID") throw error;
  }
  const changed = one(await searchParams, "changed") === "1";
  const back = (
    <Link href={`/admin/bookings/${id}`} className={`inline-flex min-h-11 items-center ${linkClass}`}>
      {t("cancel.back")}
    </Link>
  );

  return (
    <AdminFrame section="bookings" title={t("cancel.title", { reference: booking.reference })} back={back}>
      {changed && preview && <Notice tone="error">{t("cancel.changed")}</Notice>}
      {preview ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Section title={t("cancel.preview")}>
            <Facts
              rows={[
                [
                  t("cancel.now"),
                  preview.hoursBeforeCheckIn >= 0
                    ? t("cancel.timing", { hours: Math.floor(preview.hoursBeforeCheckIn) })
                    : t("cancel.afterCheckIn"),
                ],
                [
                  t("booking.policy"),
                  preview.freeCancellation
                    ? t("cancel.free")
                    : t("cancel.charge", { percent: preview.chargeBasisPoints / 100 }),
                ],
                [
                  t("cancel.paid"),
                  <Price
                    key="paid"
                    amount={booking.payment.paidAmount - booking.payment.refundedAmount}
                    currency={booking.currency}
                  />,
                ],
                [t("cancel.fee"), <Price key="fee" amount={preview.fee} currency={booking.currency} />],
                [
                  t("cancel.refund"),
                  <Price key="refund" amount={preview.refund} currency={booking.currency} size="lg" />,
                ],
              ]}
            />
            <p className="mt-4 text-sm text-ink-600">
              {/* TheHotel emails only a guest whose booking was confirmed, never an erased one. */}
              {booking.status !== "pending" && booking.guest.email
                ? t("cancel.email", {
                    language: hasLocale(routing.locales, booking.locale)
                      ? t(`language.${booking.locale}`)
                      : booking.locale,
                  })
                : t("cancel.noEmail")}
            </p>
          </Section>
          <Section title={t("booking.policy")}>
            <p lang={booking.policy.locale} className="whitespace-pre-line">
              {booking.policy.text}
            </p>
          </Section>
          <form action={cancelBookingAction} className="max-w-2xl space-y-4 lg:col-span-2">
            <input type="hidden" name="bookingId" value={booking.id} />
            <input type="hidden" name="locale" value={locale} />
            {/* The amounts staff confirm; the action cancels only if cancelling then costs the same. */}
            <input type="hidden" name="fee" value={preview.fee} />
            <input type="hidden" name="refund" value={preview.refund} />
            <label className={labelClass}>
              {t("cancel.reason")}
              <textarea name="reason" rows={3} maxLength={1000} className={`${fieldClass} py-2`} />
            </label>
            <Button type="submit" size="lg">
              {t("cancel.confirm")}
            </Button>
          </form>
        </div>
      ) : (
        <Notice tone="error">{t("cancel.unavailable")}</Notice>
      )}
    </AdminFrame>
  );
}
