import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { BookingFlow } from "@/components/booking/BookingFlow";
import { searchHrefFor, searchPathOf } from "@/components/booking/links";
import { TerminalNotice } from "@/components/booking/ScreenNotice";
import { Container } from "@/components/ui/Container";
import { sendsEmail } from "@/email/transport";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { isId } from "@/lib/ids";
import { searchTarget } from "@/lib/site-mode";
import { HOLD_COOKIE, readHoldIds } from "@/server/hold-cookie";
import { hotel } from "@/server/hotel";
import { findBooking } from "@/server/load";
import { siteMode } from "@/server/site-mode";
import { CheckEmailPanel } from "../../_lib/panels";
import { providerReturnOf, returnPageState } from "../../_lib/state";

export async function generateMetadata({ params }: PageProps<"/[locale]/book/return/[bookingId]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
    namespace: "booking.meta",
  });
  return { title: t("return"), robots: { index: false, follow: false } };
}

// Payment providers send the guest back here with their own query parameters.
export default async function WalletReturnPage({
  params,
  searchParams,
}: PageProps<"/[locale]/book/return/[bookingId]">) {
  const { locale, bookingId } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const providerReturn = providerReturnOf(await searchParams);
  const page = (content: ReactNode) => (
    <Container className="py-8 md:py-12">
      <div className="mx-auto max-w-xl">{content}</div>
    </Container>
  );

  if (!isId(bookingId)) return page(<CheckEmailPanel emails={sendsEmail()} />);

  // Opened again after the query was used (a reload): show where the booking stands, to this browser only.
  if (Object.keys(providerReturn).length === 0) {
    const holdIds = readHoldIds((await cookies()).get(HOLD_COOKIE)?.value);
    const booking = await findBooking(hotel, bookingId);
    const state = returnPageState(booking, holdIds);
    if (state.kind === "confirmed") redirect({ href: `/book/confirmation/${state.bookingId}`, locale });
    if (state.kind === "pay") redirect({ href: `/book/${state.holdId}?booking=${state.bookingId}`, locale });
    if (state.kind === "failed" && booking) {
      return page(
        <TerminalNotice
          level={1}
          screen={{ kind: "failed", reason: state.reason }}
          holdId={null}
          locale={locale}
          searchAgainHref={searchHrefFor(booking, searchTarget(await siteMode()))}
          roomsHref={null}
        />,
      );
    }
    return page(<CheckEmailPanel emails={sendsEmail()} />);
  }

  const target = searchTarget(await siteMode());
  return (
    <Container className="py-8 md:py-12">
      <div className="mx-auto max-w-3xl">
        <BookingFlow
          locale={locale}
          holdId={null}
          bookingId={bookingId}
          totalYen={null}
          expiresAt={null}
          serverNow={hotel.clock.now().getTime()}
          mockPayment={null}
          guest={null}
          searchAgainHref={searchPathOf(target)}
          searchTarget={target}
          roomsHref={null}
          initialRequest={{ path: `/bookings/${bookingId}/payment`, body: { providerReturn }, mockPayment: null }}
        />
      </div>
    </Container>
  );
}
