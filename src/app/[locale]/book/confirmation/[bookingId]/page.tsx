import { toPublicBookingView } from "@gahyki/thehotel/booking";
import { freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { formatDate } from "@gahyki/thehotel/client";
import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { CancellationState } from "@/components/booking/CancellationState";
import { freeCancellation } from "@/components/booking/cancellation";
import { displayName } from "@/components/booking/guest-form";
import { searchHrefFor } from "@/components/booking/links";
import { Notice } from "@/components/booking/Notice";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Container } from "@/components/ui/Container";
import { Price } from "@/components/ui/Price";
import { sendsEmail } from "@/email/transport";
import { localize } from "@/i18n/hotel";
import { routing } from "@/i18n/routing";
import { zonedTimeParts } from "@/lib/hotel-time";
import { totalOf } from "@/lib/price";
import { searchTarget } from "@/lib/site-mode";
import { HOLD_COOKIE, readHoldIds } from "@/server/hold-cookie";
import { hotel } from "@/server/hotel";
import { findBooking, findHold } from "@/server/load";
import { siteMode } from "@/server/site-mode";
import { CheckEmailPanel, HomeBar } from "../../_lib/panels";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/book/confirmation/[bookingId]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
    namespace: "booking.meta",
  });
  return { title: t("confirmation"), robots: { index: false, follow: false } };
}

export default async function ConfirmationPage({ params }: PageProps<"/[locale]/book/confirmation/[bookingId]">) {
  const { locale, bookingId } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("booking");
  const page = (content: ReactNode) => (
    <Container className="py-8 md:py-12">
      <div className="mx-auto max-w-2xl">{content}</div>
    </Container>
  );

  // Only the browser that made the booking (its hold is in the HttpOnly cookie) sees it; everyone else, the same page.
  const holdIds = readHoldIds((await cookies()).get(HOLD_COOKIE)?.value);
  const booking = await findBooking(hotel, bookingId);
  const emails = sendsEmail();
  if (!booking || !holdIds.includes(booking.holdId)) return page(<CheckEmailPanel emails={emails} />);
  const view = toPublicBookingView(booking);

  if (view.status === "cancelled") {
    const reason = view.cancellation?.code ?? "hold_released";
    return page(
      <Notice
        level={1}
        title={t("confirmation.cancelledTitle")}
        testId="confirmation-cancelled"
        actions={
          <ButtonLink href={searchHrefFor(view, searchTarget(await siteMode()))}>{t("screens.searchAgain")}</ButtonLink>
        }
      >
        <p>{t(`screens.failed.reasons.${reason}`)}</p>
      </Notice>,
    );
  }
  if (view.status === "pending") {
    return page(
      <Notice
        level={1}
        title={t("confirmation.pendingTitle")}
        testId="confirmation-pending"
        actions={
          <ButtonLink href={`/book/${view.holdId}?booking=${view.id}`}>{t("confirmation.backToPayment")}</ButtonLink>
        }
      >
        <p>{t("confirmation.pendingBody")}</p>
      </Notice>,
    );
  }

  const hold = await findHold(hotel, view.holdId);
  const { snapshot } = view.policy;
  // Where cancelling stands today, above the policy as accepted: a stay booked inside its window starts "ended".
  const free = freeCancellation(freeCancellationDeadline(snapshot), hotel.clock.now());
  const name = displayName({ givenName: view.guest.givenName ?? "", familyName: view.guest.familyName ?? "" }, locale);
  const guests = view.occupancy.adults + view.occupancy.children;

  return page(
    <div className="space-y-6" data-testid="confirmation">
      <div className="flex items-start gap-3">
        <CircleCheck aria-hidden="true" className="mt-1 size-8 shrink-0 text-lagoon-700" strokeWidth={1.75} />
        <div>
          <h1 className="font-display text-[1.75rem] leading-tight text-balance text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]">
            {t("confirmation.title")}
          </h1>
          {name && <p className="mt-2 text-lg text-ink-900">{t("confirmation.thanks", { name })}</p>}
        </div>
      </div>

      <Card className="p-5 sm:p-6">
        <p className="text-sm text-ink-600">{t("confirmation.reference")}</p>
        <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-ink-900" data-testid="booking-reference">
          {view.reference}
        </p>
        <p className="mt-3 text-ink-600">{t(emails ? "confirmation.emailed" : "confirmation.notEmailed")}</p>
      </Card>

      <Card className="p-5 sm:p-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          {hold && (
            <div className="sm:col-span-2">
              <dt className="text-sm text-ink-600">{t("confirmation.room")}</dt>
              <dd className="mt-1 font-semibold text-ink-900">{localize(hold.property.name, locale)}</dd>
              <dd className="mt-1 flex flex-wrap items-center gap-2 text-ink-900">
                <Badge>{localize(hold.roomType.tier.name, locale)}</Badge>
                {[localize(hold.roomType.name, locale), localize(hold.ratePlan.name, locale)]
                  .filter((part) => part !== localize(hold.roomType.tier.name, locale))
                  .join(" · ")}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-sm text-ink-600">{t("review.checkIn")}</dt>
            <dd className="mt-1 font-semibold text-ink-900">{formatDate(view.stay.checkIn, locale)}</dd>
            <dd className="text-sm text-ink-600">
              {t("review.from", zonedTimeParts(snapshot.checkInTime, snapshot.timezone, locale))}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-600">{t("review.checkOut")}</dt>
            <dd className="mt-1 font-semibold text-ink-900">{formatDate(view.stay.checkOut, locale)}</dd>
            {hold && (
              <dd className="text-sm text-ink-600">
                {t("review.until", zonedTimeParts(hold.property.checkOutTime, hold.property.timezone, locale))}
              </dd>
            )}
          </div>
          <div>
            <dt className="text-sm text-ink-600">{t("confirmation.guests")}</dt>
            <dd className="mt-1 text-ink-900">
              {t("summary.guests", { count: guests })} · {t("summary.rooms", { count: view.occupancy.rooms })} ·{" "}
              {t("summary.nights", { count: view.nights })}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-ink-600">{t("confirmation.total")}</dt>
            <dd className="mt-1" data-testid="confirmation-total">
              <Price {...totalOf(view.quote)} unit="total" size="lg" />
            </dd>
          </div>
        </dl>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem]">
          {t("confirmation.policy")}
        </h2>
        <CancellationState free={free} zone={snapshot.timezone} locale={locale} />
        <p className="mt-3 text-sm text-ink-600">{t("confirmation.policyNote")}</p>
        <p
          className="mt-1 whitespace-pre-line text-ink-900"
          lang={view.policy.locale}
          data-testid="confirmation-policy"
        >
          {view.policy.text}
        </p>
      </Card>

      {emails && <p className="text-ink-600">{t("confirmation.help")}</p>}
      <ButtonLink href="/" variant="secondary" className="hidden md:inline-flex">
        {t("confirmation.home")}
      </ButtonLink>
      <HomeBar />
    </div>,
  );
}
