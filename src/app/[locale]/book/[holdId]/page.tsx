import { freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookingFlow } from "@/components/booking/BookingFlow";
import { ChangeRoomButton } from "@/components/booking/ChangeRoomButton";
import { roomsHrefFor, searchHrefFor } from "@/components/booking/links";
import { readMockPayment } from "@/components/booking/mock-payment";
import { defaultPhoneCountry, phoneCountries } from "@/components/booking/phone-countries";
import { ReviewPanel } from "@/components/booking/ReviewPanel";
import { TerminalNotice } from "@/components/booking/ScreenNotice";
import { StaySummary } from "@/components/booking/StaySummary";
import { StepIndicator } from "@/components/booking/StepIndicator";
import { Container } from "@/components/ui/Container";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { hotel } from "@/server/hotel";
import { findBooking, findHold } from "../_lib/load";
import { UsedPanel } from "../_lib/panels";
import { firstParam, holdPageState } from "../_lib/state";

export async function generateMetadata({ params }: PageProps<"/[locale]/book/[holdId]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
    namespace: "booking.meta",
  });
  return { title: t("book"), robots: { index: false, follow: false } };
}

export default async function BookPage({ params, searchParams }: PageProps<"/[locale]/book/[holdId]">) {
  const { locale, holdId } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const query = await searchParams;
  const t = await getTranslations("booking");

  const [hold, booking] = await Promise.all([findHold(hotel, holdId), findBooking(hotel, firstParam(query.booking))]);
  const now = hotel.clock.now();
  const state = holdPageState(hold, booking, now);
  if (state.kind === "confirmed") redirect({ href: `/book/confirmation/${state.bookingId}`, locale });

  const searchAgainHref = hold ? searchHrefFor(hold) : "/search";
  const roomsHref = hold ? roomsHrefFor(hold.property.slug, hold) : null;
  const header = (
    <>
      <StepIndicator current={3} />
      <h1 className="mt-6 text-3xl leading-tight font-bold text-balance md:text-4xl">{t("page.title")}</h1>
    </>
  );

  if (!hold || state.kind !== "open") {
    return (
      <Container className="py-8 md:py-12">
        {header}
        <div className="mt-8 max-w-xl">
          {state.kind === "used" ? (
            <UsedPanel />
          ) : (
            <TerminalNotice
              screen={state.kind === "failed" ? { kind: "failed", reason: state.reason } : { kind: "expired" }}
              holdId={null}
              locale={locale}
              searchAgainHref={searchAgainHref}
              roomsHref={null}
            />
          )}
        </div>
      </Container>
    );
  }

  return (
    <Container className="py-8 md:py-12">
      {header}
      <p className="mt-2 max-w-2xl text-ink-600">{t("page.intro")}</p>
      <div className="mt-6">
        <BookingFlow
          locale={locale}
          holdId={hold.id}
          bookingId={state.bookingId}
          totalYen={hold.quote.totalYen}
          expiresAt={hold.expiresAt.toISOString()}
          serverNow={now.getTime()}
          mockPayment={readMockPayment(query.mockPayment)}
          guest={
            state.bookingId ? null : { countries: phoneCountries(locale), defaultCountry: defaultPhoneCountry(locale) }
          }
          summary={
            <StaySummary
              hold={hold}
              locale={locale}
              action={
                roomsHref && !state.bookingId ? (
                  <ChangeRoomButton holdId={hold.id} href={roomsHref} locale={locale} label={t("summary.changeRoom")} />
                ) : undefined
              }
            />
          }
          review={
            <ReviewPanel
              hold={hold}
              locale={locale}
              policyText={renderPolicyText(hold.policy, locale)}
              freeUntil={freeCancellationDeadline(hold.policy)}
            />
          }
          searchAgainHref={searchAgainHref}
          roomsHref={roomsHref}
        />
      </div>
    </Container>
  );
}
