import { freeCancellationDeadline } from "@gahyki/thehotel/cancellation";
import { renderPolicyText } from "@gahyki/thehotel/i18n";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BookingFlow } from "@/components/booking/BookingFlow";
import { freeCancellation } from "@/components/booking/cancellation";
import { roomsHrefFor, searchHrefFor, searchPathOf } from "@/components/booking/links";
import { readMockPayment } from "@/components/booking/mock-payment";
import { defaultPhoneCountry, phoneCountries } from "@/components/booking/phone-countries";
import { ReviewPanel } from "@/components/booking/ReviewPanel";
import { TerminalNotice } from "@/components/booking/ScreenNotice";
import { StaySummary } from "@/components/booking/StaySummary";
import { StepIndicator } from "@/components/booking/StepIndicator";
import { Container } from "@/components/ui/Container";
import { sendsEmail } from "@/email/transport";
import { hotelI18n } from "@/i18n/hotel";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { totalOf } from "@/lib/price";
import { searchTarget } from "@/lib/site-mode";
import { firstParam } from "@/lib/stay-query";
import { pendingAnswer } from "@/server/booking-answers";
import { HOLD_COOKIE, readHoldIds } from "@/server/hold-cookie";
import { hotel } from "@/server/hotel";
import { findBooking, findBookingOfHold, findHold, findPaymentDeadline } from "@/server/load";
import { siteMode } from "@/server/site-mode";
import { UsedPanel } from "../_lib/panels";
import { holdPageState } from "../_lib/state";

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

  // Only the browser that holds the hold may book or pay it (TheHotel's guestAccess). Without ?booking= (Back to the
  // rooms, then Book again), it goes on with the hold's booking.
  const owned = readHoldIds((await cookies()).get(HOLD_COOKIE)?.value).includes(holdId);
  const named = firstParam(query.booking);
  const [hold, booking, mode] = await Promise.all([
    findHold(hotel, holdId),
    owned ? (named ? findBooking(hotel, named) : findBookingOfHold(hotel, holdId)) : null,
    siteMode(),
  ]);
  const now = hotel.clock.now();
  const state = holdPageState(hold, booking, now, owned);
  if (state.kind === "confirmed") redirect({ href: `/book/confirmation/${state.bookingId}`, locale });

  const target = searchTarget(mode);
  const searchAgainHref = hold ? searchHrefFor(hold, target) : searchPathOf(target);
  const roomsHref = hold ? roomsHrefFor(hold.property.slug, hold) : null;
  const header = (
    <>
      <StepIndicator current={3} />
      <h1 className="mt-6 font-display text-[1.75rem] leading-tight text-balance text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]">
        {t("page.title")}
      </h1>
    </>
  );

  if (!hold || state.kind !== "open") {
    return (
      <Container className="py-8 md:py-12">
        {header}
        <div className="mt-8 max-w-xl">
          {state.kind === "used" ? (
            <UsedPanel emails={sendsEmail()} />
          ) : (
            <TerminalNotice
              screen={
                state.kind === "failed"
                  ? { kind: "failed", reason: state.reason }
                  : state.kind === "price_changed"
                    ? { kind: "price_changed", total: state.total }
                    : { kind: "expired" }
              }
              holdId={state.kind === "price_changed" ? state.holdId : null}
              locale={locale}
              searchAgainHref={searchAgainHref}
              roomsHref={state.kind === "price_changed" ? roomsHref : null}
            />
          )}
        </div>
      </Container>
    );
  }

  const free = freeCancellation(freeCancellationDeadline(hold.policy), now);
  const deadline = state.bookingId ? await findPaymentDeadline(hotel, state.bookingId) : null;
  return (
    <Container className="py-8 md:py-12">
      {header}
      <p className="mt-2 max-w-2xl text-ink-600">{t("page.intro")}</p>
      <div className="mt-6">
        <BookingFlow
          locale={locale}
          holdId={hold.id}
          bookingId={state.bookingId}
          total={totalOf(hold.quote)}
          expiresAt={hold.expiresAt.toISOString()}
          serverNow={now.getTime()}
          mockPayment={readMockPayment(query.mockPayment)}
          guest={
            state.bookingId
              ? null
              : {
                  countries: phoneCountries(locale),
                  defaultCountry: defaultPhoneCountry(locale),
                  emails: sendsEmail(),
                }
          }
          summary={<StaySummary hold={hold} locale={locale} free={free} />}
          review={
            <ReviewPanel
              hold={hold}
              locale={locale}
              policyText={renderPolicyText(hold.policy, locale, hotelI18n)}
              free={free}
            />
          }
          searchAgainHref={searchAgainHref}
          searchTarget={target}
          roomsHref={roomsHref}
          initialAnswer={booking && deadline ? pendingAnswer(booking, deadline, hotel.settings) : undefined}
        />
      </div>
    </Container>
  );
}
