"use client";

import type { Locale } from "@gahyki/thehotel/client";
import type { PaymentMethod } from "@gahyki/thehotel/payments";
import { LoaderCircle, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { MobileBottomBar } from "@/components/ui/MobileBottomBar";
import { Price } from "@/components/ui/Price";
import { useRouter } from "@/i18n/navigation";
import { type BookingRequest, sendBookingRequest, type WireBooking } from "./booking-api";
import { clockOffset } from "./countdown";
import { Checkbox, FieldError, fieldId, GuestForm } from "./GuestForm";
import {
  checkGuestFields,
  displayName,
  emptyGuestFields,
  type FieldErrors,
  fieldOrder,
  type GuestFields,
  toGuestInput,
} from "./guest-form";
import { HoldCountdown } from "./HoldCountdown";
import { searchHrefFor } from "./links";
import { MOCK_PAYMENT_PARAM } from "./mock-payment";
import { PaymentMethodPicker } from "./PaymentMethodPicker";
import { isWallet, methodOrder, paymentToken } from "./payment-methods";
import type { PhoneCountry } from "./phone-countries";
import { ScreenNotice, TerminalNotice } from "./ScreenNotice";
import { isTerminal, type Screen, screenFor } from "./screens";

export const RECHECK_MS = 3000;
export const QR_POLL_MS = 3000;

type Props = {
  locale: Locale;
  /** Null on the wallet return page until the first answer names it. */
  holdId: string | null;
  /** Known when a booking already exists (wallet return, retry): payments go to POST /bookings/:id/payment. */
  bookingId: string | null;
  totalYen: number | null;
  /** The hold's expiresAt (ISO). */
  expiresAt: string | null;
  serverNow: number;
  /** ?mockPayment=, sent once as x-mock-payment with the next payment. */
  mockPayment: string | null;
  /** The guest form's setup; null when the booking already has the guest's details. */
  guest: { countries: { priority: PhoneCountry[]; others: PhoneCountry[] }; defaultCountry: string } | null;
  summary?: ReactNode;
  review?: ReactNode;
  searchAgainHref: string;
  /** Step 2 for this stay, or null when unknown. */
  roomsHref: string | null;
  /** Sent once on mount (the wallet return page forwards the provider's query this way). */
  initialRequest?: BookingRequest;
};

const PAYABLE = new Set<Screen["kind"]>(["declined", "error", "fields"]);

export function BookingFlow(props: Props) {
  const { locale, guest } = props;
  const t = useTranslations("booking");
  const router = useRouter();
  const methods = methodOrder(locale);

  const [fields, setFields] = useState<GuestFields>(() => emptyGuestFields(guest?.defaultCountry ?? ""));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [method, setMethod] = useState<PaymentMethod>(methods[0] ?? "card");
  const [screen, setScreen] = useState<Screen | null>(null);
  const [busy, setBusy] = useState(Boolean(props.initialRequest));
  const [bookingId, setBookingId] = useState(props.bookingId);
  const [holdId, setHoldId] = useState(props.holdId);
  const [total, setTotal] = useState(props.totalYen);
  const [expiresAt, setExpiresAt] = useState(props.expiresAt ? Date.parse(props.expiresAt) : null);
  const [searchHref, setSearchHref] = useState(props.searchAgainHref);
  const [rechecks, setRechecks] = useState(0);
  const [offset, setOffset] = useState<number | null>(null);

  const bookingRef = useRef(props.bookingId);
  const inFlight = useRef(false);
  const last = useRef<BookingRequest | null>(null);
  const mock = useRef(props.mockPayment);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const focusField = useCallback(
    (found: FieldErrors) => {
      const first = fieldOrder(locale).find((field) => found[field]);
      if (!first) return;
      const id = first === "method" ? "payment-heading" : fieldId(first);
      requestAnimationFrame(() => document.getElementById(id)?.focus());
    },
    [locale],
  );

  const learn = useCallback((booking: WireBooking) => {
    bookingRef.current = booking.id;
    setBookingId(booking.id);
    setHoldId(booking.holdId);
    setTotal(booking.quote.totalYen);
    setSearchHref(searchHrefFor(booking));
  }, []);

  const show = useCallback(
    (next: Screen) => {
      if (next.kind === "fields") {
        setErrors(next.errors);
        setScreen(next);
        focusField(next.errors);
        return;
      }
      if (next.kind === "settled" && !(next.bookingId ?? bookingRef.current)) {
        setScreen({ kind: "error", code: "BOOKING_STATE_INVALID", retry: false });
        return;
      }
      setScreen(next);
      if (next.kind === "confirmed" || next.kind === "settled") {
        const id = next.bookingId ?? bookingRef.current;
        if (id) router.replace(`/book/confirmation/${id}`);
      } else if (next.kind === "redirect") {
        window.location.assign(next.url);
      }
      requestAnimationFrame(() => headingRef.current?.focus());
    },
    [focusField, router],
  );

  const send = useCallback(
    async (request: BookingRequest, quiet = false) => {
      if (inFlight.current) return;
      inFlight.current = true;
      last.current = request;
      if (!quiet) setBusy(true);
      const answer = await sendBookingRequest(request, locale);
      inFlight.current = false;
      setBusy(false);
      // A poll that got no answer just waits for the next one.
      if (quiet && answer.kind === "network") return;
      const answered = screenFor(answer, window.location.origin);
      if (answered.booking) learn(answered.booking);
      if (answered.holdExpiresAt) setExpiresAt(Date.parse(answered.holdExpiresAt));
      show(answered.screen);
    },
    [learn, locale, show],
  );

  const recheck = useCallback(
    (id: string | null) => {
      const target = id ?? bookingRef.current;
      const request: BookingRequest | null = target
        ? { path: `/bookings/${target}/payment`, body: {}, mockPayment: null }
        : last.current;
      if (request) void send(request);
    },
    [send],
  );

  // The force switch applies to one payment: it leaves the URL so a reload does not apply it again.
  const takeMock = () => {
    const value = mock.current;
    if (value === null) return null;
    mock.current = null;
    const url = new URL(window.location.href);
    url.searchParams.delete(MOCK_PAYMENT_PARAM);
    window.history.replaceState(window.history.state, "", url);
    return value;
  };

  const pay = (event: FormEvent) => {
    event.preventDefault();
    if (busy || inFlight.current) return;
    const payment = { method, token: paymentToken(method, (bytes) => crypto.getRandomValues(bytes)) };
    const known = bookingRef.current;
    let request: BookingRequest;
    if (known) {
      request = { path: `/bookings/${known}/payment`, body: { payment }, mockPayment: takeMock() };
    } else {
      const found = checkGuestFields(fields);
      if (Object.keys(found).length > 0) {
        setErrors(found);
        setScreen({ kind: "fields", errors: found });
        focusField(found);
        return;
      }
      request = {
        path: "/bookings",
        body: { holdId, guest: toGuestInput(fields, locale), payment, acceptTerms: true },
        mockPayment: takeMock(),
      };
    }
    setErrors({});
    setScreen(null);
    setRechecks(0);
    void send(request);
  };

  // Measured once, against the time the server rendered the page.
  useEffect(() => setOffset(clockOffset(props.serverNow, Date.now())), [props.serverNow]);

  // The wallet return page: forward the provider's query once.
  const initial = useRef(props.initialRequest);
  useEffect(() => {
    const request = initial.current;
    if (!request) return;
    initial.current = undefined;
    // The query is used once: a reload asks the server where the booking stands instead.
    window.history.replaceState(window.history.state, "", window.location.pathname);
    void send(request);
  }, [send]);

  // Pending or still processing: one automatic re-check, then the guest's Check again.
  useEffect(() => {
    if (!screen || (screen.kind !== "pending" && screen.kind !== "in_progress") || rechecks > 0) return;
    const timer = setTimeout(() => {
      setRechecks((count) => count + 1);
      recheck(screen.bookingId);
    }, RECHECK_MS);
    return () => clearTimeout(timer);
  }, [screen, rechecks, recheck]);

  // QR codes: re-check every 3 s until the payment settles.
  useEffect(() => {
    if (screen?.kind !== "qr") return;
    const request: BookingRequest = { path: `/bookings/${screen.bookingId}/payment`, body: {}, mockPayment: null };
    const timer = setInterval(() => void send(request, true), QR_POLL_MS);
    return () => clearInterval(timer);
  }, [screen, send]);

  const onExpire = useCallback(() => {
    if (inFlight.current) return;
    setScreen((current) =>
      current && ["confirmed", "settled", "redirect", "failed"].includes(current.kind) ? current : { kind: "expired" },
    );
  }, []);

  const update = <F extends keyof GuestFields>(field: F, value: GuestFields[F]) => {
    setFields((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };

  if (screen && isTerminal(screen)) {
    return (
      <div className="mx-auto max-w-xl">
        <TerminalNotice
          screen={screen}
          headingRef={headingRef}
          holdId={holdId}
          locale={locale}
          searchAgainHref={searchHref}
          roomsHref={props.roomsHref}
        />
      </div>
    );
  }

  const booked = bookingId !== null;
  const canPay = !busy && total !== null && (screen === null || PAYABLE.has(screen.kind));
  const methodName = t(`payment.methods.${method}`);
  const payLabel = busy
    ? t("payment.sending")
    : isWallet(method)
      ? t("payment.continueTo", { method: methodName })
      : t("payment.pay");
  const returning = Boolean(props.initialRequest);
  const payable = screen === null || PAYABLE.has(screen.kind);
  // While a result is being settled (pending, QR, redirect…), the method picker gives way to it.
  const showPayment = returning ? screen !== null && PAYABLE.has(screen.kind) : payable;
  const finishing = returning && screen === null;
  const hasErrors = Object.keys(errors).length > 0;

  return (
    <form id="booking-form" onSubmit={pay} noValidate className="pb-4">
      {expiresAt !== null && (
        <div className="mb-6">
          <HoldCountdown expiresAt={expiresAt} serverNow={props.serverNow} offset={offset} onExpire={onExpire} />
        </div>
      )}
      <div className="grid gap-6 [grid-template-areas:'summary'_'guest'_'review'_'payment'] lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-8 lg:[grid-template-areas:'main_aside']">
        {(props.summary || props.review) && (
          <div className="contents lg:sticky lg:top-24 lg:block lg:space-y-6 lg:self-start lg:[grid-area:aside]">
            {props.summary && <Card className="p-5 [grid-area:summary]">{props.summary}</Card>}
            {props.review && <Card className="p-5 [grid-area:review]">{props.review}</Card>}
          </div>
        )}

        {/* On large screens the guest and payment cards stack in one column beside the summary. */}
        <div className="contents lg:flex lg:flex-col lg:gap-8 lg:[grid-area:main]">
          {guest && (
            <Card className="p-5 [grid-area:guest] sm:p-6">
              {booked ? (
                <SavedGuest fields={fields} locale={locale} />
              ) : (
                <GuestForm
                  locale={locale}
                  fields={fields}
                  errors={errors}
                  countries={guest.countries}
                  disabled={busy}
                  onChange={update}
                />
              )}
            </Card>
          )}

          <Card className="flex flex-col gap-6 p-5 [grid-area:payment] sm:p-6" data-testid="pay-step">
            {finishing && <ReturnNotice />}
            {screen && screen.kind !== "fields" && (
              <ScreenNotice
                screen={screen}
                headingRef={headingRef}
                locale={locale}
                methodName={methodName}
                rechecked={rechecks > 0}
                busy={busy}
                onCheckAgain={() => {
                  if ((screen.kind === "network" || screen.kind === "error") && last.current) void send(last.current);
                  else recheck(bookingId);
                }}
                searchAgainHref={searchHref}
              />
            )}
            {showPayment && (
              <>
                <PaymentMethodPicker methods={methods} value={method} disabled={!canPay} onChange={setMethod} />
                {!booked && guest && (
                  <div>
                    <Checkbox
                      id={fieldId("acceptTerms")}
                      checked={fields.acceptTerms}
                      disabled={busy}
                      invalid={Boolean(errors.acceptTerms)}
                      describedBy={errors.acceptTerms ? `${fieldId("acceptTerms")}-error` : undefined}
                      onChange={(checked) => update("acceptTerms", checked)}
                    >
                      {t("fields.acceptTerms")}
                    </Checkbox>
                    {errors.acceptTerms && (
                      <FieldError id={`${fieldId("acceptTerms")}-error`}>{t("fields.errors.acceptTerms")}</FieldError>
                    )}
                  </div>
                )}
                {hasErrors && (
                  <p role="alert" className="font-semibold text-ink-900">
                    {errors.method ? t("fields.errors.general") : t("fields.errors.summary")}
                  </p>
                )}
                <div className="hidden flex-wrap items-center justify-between gap-4 md:flex">
                  {total !== null && <Price amount={total} unit="total" size="lg" />}
                  <PayButton disabled={!canPay} busy={busy} label={payLabel} />
                </div>
              </>
            )}
          </Card>
        </div>
      </div>

      {total !== null && (showPayment || bookingId !== null) && (
        <MobileBottomBar>
          <div className="min-w-0 leading-tight" data-testid="bar-total">
            <span className="sr-only">{t("payment.total")}</span>
            <Price amount={total} />
          </div>
          {(showPayment || busy) && (
            <PayButton disabled={!canPay} busy={busy} label={busy ? t("payment.sending") : t("payment.pay")} compact />
          )}
        </MobileBottomBar>
      )}
    </form>
  );
}

function PayButton({
  disabled,
  busy,
  label,
  compact,
}: {
  disabled: boolean;
  busy: boolean;
  label: string;
  compact?: boolean;
}) {
  return (
    <Button
      type="submit"
      size={compact ? "md" : "lg"}
      disabled={disabled}
      className={compact ? "shrink-0" : "min-w-48"}
    >
      {busy ? (
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
      ) : (
        <Lock aria-hidden="true" className="size-4" />
      )}
      {label}
    </Button>
  );
}

function SavedGuest({ fields, locale }: { fields: GuestFields; locale: Locale }) {
  const t = useTranslations("booking.fields");
  const name = displayName(fields, locale);
  return (
    <section aria-labelledby="guest-heading" className="space-y-1">
      <h2 id="guest-heading" className="text-xl font-bold">
        {t("savedHeading")}
      </h2>
      {name && <p className="font-semibold text-ink-900">{name}</p>}
      {fields.email && <p className="text-ink-600">{fields.email.trim()}</p>}
      <p className="text-sm text-ink-600">{t("saved")}</p>
    </section>
  );
}

function ReturnNotice() {
  const t = useTranslations("booking.return");
  return (
    <div role="status" className="flex items-center gap-3 text-ink-900">
      <LoaderCircle aria-hidden="true" className="size-6 animate-spin text-lagoon-700" />
      <div>
        <p className="font-semibold">{t("title")}</p>
        <p className="text-sm text-ink-600">{t("body")}</p>
      </div>
    </div>
  );
}
