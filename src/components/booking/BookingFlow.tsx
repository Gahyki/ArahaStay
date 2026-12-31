"use client";

import type { Locale } from "@gahyki/thehotel/client";
import { ExternalLink, LoaderCircle, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { MobileBottomBar } from "@/components/ui/MobileBottomBar";
import { Price } from "@/components/ui/Price";
import { useRouter } from "@/i18n/navigation";
import { type Amount, totalOf } from "@/lib/price";
import type { SearchTarget } from "@/lib/site-mode";
import { isMockMethod, type MockMethod } from "@/payments/methods";
import { type ApiAnswer, type BookingRequest, sendBookingRequest, type WireBooking } from "./booking-api";
import { ChangeRoomButton } from "./ChangeRoomButton";
import { deviceNow, offsetFor } from "./countdown";
import { Checkbox, FieldError, fieldId, GuestForm } from "./GuestForm";
import {
  checkGuestFields,
  displayName,
  emptyGuestFields,
  type FieldErrors,
  fieldOrder,
  type GuestFields,
  guestDraft,
  toGuestInput,
  withGuestDraft,
} from "./guest-form";
import { HoldCountdown } from "./HoldCountdown";
import { searchHrefFor } from "./links";
import { MOCK_PAYMENT_PARAM } from "./mock-payment";
import { PaymentMethodPicker } from "./PaymentMethodPicker";
import { isWallet, methodOrder, paymentToken } from "./payment-methods";
import type { PhoneCountry } from "./phone-countries";
import { ScreenNotice, TerminalNotice } from "./ScreenNotice";
import {
  atHoldEnd,
  checkAgainRequest,
  isTerminal,
  openingCountdownEnd,
  recheckRequest,
  type Screen,
  screenFor,
} from "./screens";

const RECHECK_MS = 3000;
const QR_POLL_MS = 3000;

type Props = {
  locale: Locale;
  /** Null on the wallet return page until the first answer names it. */
  holdId: string | null;
  /** Known when a booking already exists (wallet return, retry): payments go to POST /bookings/:id/payment. */
  bookingId: string | null;
  total: Amount | null;
  /** The hold's expiresAt (ISO), where the countdown ends until an answer (`initialAnswer` too) gives its payBefore. */
  expiresAt: string | null;
  serverNow: number;
  /** ?mockPayment=, sent once as x-mock-payment with the next payment. */
  mockPayment: string | null;
  /** The guest form's setup; null when the booking already has the guest's details. */
  guest: {
    countries: { priority: PhoneCountry[]; others: PhoneCountry[] };
    defaultCountry: string;
    emails: boolean;
  } | null;
  summary?: ReactNode;
  review?: ReactNode;
  searchAgainHref: string;
  /** Where Search again leads for a booking learned here (searchTarget). */
  searchTarget: SearchTarget;
  /** Step 2 for this stay, or null when unknown. */
  roomsHref: string | null;
  /** Sent once on mount (the wallet return page forwards the provider's query this way). */
  initialRequest?: BookingRequest;
  /** Where the known booking's payment stands, read on the server: shown on mount, a redirect only offered. */
  initialAnswer?: ApiAnswer;
};

const PAYABLE = new Set<Screen["kind"]>(["declined", "error", "fields"]);

export function BookingFlow(props: Props) {
  const { locale, guest } = props;
  const t = useTranslations("booking");
  const router = useRouter();
  const methods = methodOrder(locale);

  const [fields, setFields] = useState<GuestFields>(() => emptyGuestFields(guest?.defaultCountry ?? ""));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [method, setMethod] = useState<MockMethod>(methods[0] ?? "card");
  const [screen, setScreen] = useState<Screen | null>(null);
  const [busy, setBusy] = useState(Boolean(props.initialRequest));
  const [bookingId, setBookingId] = useState(props.bookingId);
  const [holdId, setHoldId] = useState(props.holdId);
  const [total, setTotal] = useState(props.total);
  const [expiresAt, setExpiresAt] = useState(() => openingCountdownEnd(props.expiresAt, props.initialAnswer));
  const [searchHref, setSearchHref] = useState(props.searchAgainHref);
  const [rechecks, setRechecks] = useState(0);
  const [offset, setOffset] = useState<number | null>(null);

  const bookingRef = useRef(props.bookingId);
  const holdRef = useRef(props.holdId);
  const inFlight = useRef(false);
  const last = useRef<BookingRequest | null>(null);
  const mock = useRef(props.mockPayment);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownKind = useRef<Screen["kind"] | null>(null);
  // The countdown end whose re-check went out: once the countdown has run out, onExpire runs after every render.
  const recheckedEnd = useRef<number | null>(null);
  const onHoldPage = props.holdId !== null;
  // A wallet may bring the guest back in another browser, which has no hold cookie: its answers carry no hold id, and
  // TheHotel takes only the provider's return from it (no payment), so re-checks send that again.
  const payHere = holdId !== null;
  const handover = payHere ? null : (props.initialRequest ?? null);
  // A language switch remounts the page: the tab keeps what was typed (sessionStorage), until it is sent.
  const draftKey = guest && props.holdId && !props.bookingId ? `arahastay:guest:${props.holdId}` : null;
  const edited = useRef(false);

  const focusField = useCallback(
    (found: FieldErrors) => {
      const first = fieldOrder(locale).find((field) => found[field]);
      if (!first) return;
      const id = first === "method" ? "payment-heading" : fieldId(first);
      requestAnimationFrame(() => document.getElementById(id)?.focus());
    },
    [locale],
  );

  const learn = useCallback(
    (booking: WireBooking) => {
      bookingRef.current = booking.id;
      setBookingId(booking.id);
      if (booking.holdId) {
        holdRef.current = booking.holdId;
        setHoldId(booking.holdId);
      }
      setTotal(totalOf(booking.quote));
      setSearchHref(searchHrefFor(booking, props.searchTarget));
      // A reload or Back then opens this booking's payment step, not an empty form whose changes would be ignored.
      const url = new URL(window.location.href);
      if (onHoldPage && url.searchParams.get("booking") !== booking.id) {
        url.searchParams.set("booking", booking.id);
        window.history.replaceState(window.history.state, "", url);
      }
    },
    [onHoldPage, props.searchTarget],
  );

  /** `focus`: move focus to the screen's heading (not for a poll that brings the same screen again). */
  const show = useCallback(
    (answered: Screen, focus: boolean) => {
      const next: Screen =
        answered.kind === "settled" && !(answered.bookingId ?? bookingRef.current)
          ? { kind: "error", code: "BOOKING_STATE_INVALID", retry: false }
          : answered;
      shownKind.current = next.kind;
      if (next.kind === "fields") {
        setErrors(next.errors);
        setScreen(next);
        focusField(next.errors);
        return;
      }
      setScreen(next);
      // A browser without the hold stays here: the confirmation page would only send it back where it booked.
      const opens = next.kind === "settled" || (next.kind === "confirmed" && holdRef.current !== null);
      if (opens) {
        const id = next.bookingId ?? bookingRef.current;
        if (id) router.replace(`/book/confirmation/${id}`);
      } else if (next.kind === "redirect" && next.follow) {
        window.location.assign(next.url);
      }
      if (focus) requestAnimationFrame(() => headingRef.current?.focus());
    },
    [focusField, router],
  );

  /** The answer to `request`; with null, the server's reading of the booking when the page opened. */
  const apply = useCallback(
    (answer: ApiAnswer, request: BookingRequest | null, quiet: boolean) => {
      const answered = screenFor(answer, window.location.origin, request !== null);
      if (answered.booking) learn(answered.booking);
      if (answered.payBefore) setExpiresAt(Date.parse(answered.payBefore));
      // The force switch is spent once a payment ran; a refused form leaves it for the next try.
      if (request?.mockPayment && answered.screen.kind !== "fields") mock.current = null;
      // Focus goes to a new screen, not to the one a poll brings again, and not on opening.
      show(answered.screen, request !== null && (!quiet || answered.screen.kind !== shownKind.current));
    },
    [learn, show],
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
      apply(answer, request, quiet);
    },
    [apply, locale],
  );

  const checkAgain = (current: Screen) => {
    const request = checkAgainRequest(current, last.current, bookingRef.current, handover);
    if (request) void send(request);
  };

  // The force switch is for one payment: it leaves the URL so a reload does not apply it again.
  const takeMock = () => {
    const value = mock.current;
    if (value === null) return null;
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
      edited.current = false;
      if (draftKey) storage(() => sessionStorage.removeItem(draftKey));
    }
    setErrors({});
    setScreen(null);
    setRechecks(0);
    void send(request);
  };

  useEffect(() => {
    if (draftKey)
      setFields((current) =>
        withGuestDraft(
          current,
          storage(() => sessionStorage.getItem(draftKey)),
        ),
      );
  }, [draftKey]);

  useEffect(() => {
    if (draftKey && edited.current) storage(() => sessionStorage.setItem(draftKey, guestDraft(fields)));
  }, [draftKey, fields]);

  // Measured once per server render, so Back to this page does not measure again against its old server time.
  useEffect(() => setOffset(offsetFor(props.serverNow, deviceNow())), [props.serverNow]);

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

  // A booking that already exists: where its payment stands, without asking the provider or following a redirect.
  const opening = useRef(props.initialAnswer);
  useEffect(() => {
    const answer = opening.current;
    if (!answer) return;
    opening.current = undefined;
    const paidWith = answer.kind === "result" ? answer.result.booking.payment.method : null;
    if (isMockMethod(paidWith)) setMethod(paidWith);
    apply(answer, null, true);
  }, [apply]);

  // Pending or still processing: one automatic re-check, then the guest's Check again.
  useEffect(() => {
    if (!screen || (screen.kind !== "pending" && screen.kind !== "in_progress") || rechecks > 0) return;
    const timer = setTimeout(() => {
      setRechecks((count) => count + 1);
      const request = checkAgainRequest(screen, last.current, bookingRef.current, handover);
      if (request) void send(request);
    }, RECHECK_MS);
    return () => clearTimeout(timer);
  }, [screen, rechecks, send, handover]);

  // QR codes: re-check every 3 s until the payment settles.
  useEffect(() => {
    if (screen?.kind !== "qr") return;
    const request = recheckRequest(screen.bookingId, handover);
    const timer = setInterval(() => void send(request, true), QR_POLL_MS);
    return () => clearInterval(timer);
  }, [screen, send, handover]);

  const onExpire = () => {
    // Once a booking request went out, the server, not this countdown, says how it ended.
    const action = atHoldEnd(screen, {
      sent: last.current !== null || bookingRef.current !== null,
      inFlight: inFlight.current,
      rechecked: recheckedEnd.current === expiresAt,
    });
    if (action === "expire") setScreen({ kind: "expired" });
    else if (action === "recheck" && screen) {
      recheckedEnd.current = expiresAt;
      checkAgain(screen);
    }
  };

  const update = <F extends keyof GuestFields>(field: F, value: GuestFields[F]) => {
    edited.current = true;
    setFields((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors(({ [field]: _, ...rest }) => rest);
  };

  if (screen && isTerminal(screen)) {
    return (
      <div className="mx-auto max-w-xl">
        <TerminalNotice
          screen={screen}
          headingRef={headingRef}
          // PRICE_CHANGED: TheHotel already gave the hold back.
          holdId={screen.kind === "price_changed" ? null : holdId}
          locale={locale}
          searchAgainHref={searchHref}
          roomsHref={props.roomsHref}
        />
      </div>
    );
  }

  const booked = bookingId !== null;
  const payable = screen === null || PAYABLE.has(screen.kind);
  const canPay = !busy && total !== null && payable;
  const methodName = t(`payment.methods.${method}`);
  const payLabel = busy
    ? t("payment.sending")
    : isWallet(method)
      ? t("payment.continueTo", { method: methodName })
      : t("payment.pay");
  // The phone bar has room for a short word only: "Continue" for a wallet the guest finishes in.
  const barLabel = busy ? t("payment.sending") : isWallet(method) ? t("payment.continue") : t("payment.pay");
  const returning = Boolean(props.initialRequest || props.initialAnswer);
  // Change room gives the hold back, so it goes once a payment may have started: TheHotel may still confirm it.
  const beforePay = !booked && !busy && (screen === null || screen.kind === "fields");
  // While a result is being settled (pending, QR, redirect…), the method picker gives way to it.
  const showPayment = payHere && (returning ? screen !== null && PAYABLE.has(screen.kind) : payable);
  const finishing = returning && screen === null;
  const hasErrors = Object.keys(errors).length > 0;
  const openOnPhone = screen?.kind === "qr" ? screen.openUrl : null;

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
            {props.summary && (
              <Card className="p-5 [grid-area:summary]">
                {props.summary}
                {holdId && props.roomsHref && beforePay && (
                  <div className="mt-3">
                    <ChangeRoomButton
                      holdId={holdId}
                      href={props.roomsHref}
                      locale={locale}
                      label={t("summary.changeRoom")}
                    />
                  </div>
                )}
              </Card>
            )}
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
                  emails={guest.emails}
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
                elsewhere={!payHere}
                busy={busy}
                onCheckAgain={() => checkAgain(screen)}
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
                  {total !== null && <Price {...total} unit="total" size="lg" />}
                  <PayButton disabled={!canPay} busy={busy} label={payLabel} />
                </div>
              </>
            )}
          </Card>
        </div>
      </div>

      {total !== null && (showPayment || bookingId !== null) && (
        <MobileBottomBar>
          {/* The page link is the one thing to do on a phone shown a QR code: it takes the room of the total. */}
          {openOnPhone ? null : (
            <div className="min-w-0 leading-tight" data-testid="bar-total">
              <span className="sr-only">{t("payment.total")}</span>
              <Price {...total} />
            </div>
          )}
          {(showPayment || busy) && <PayButton disabled={!canPay} busy={busy} label={barLabel} compact />}
          {openOnPhone && (
            <a href={openOnPhone} className={buttonClass("primary", "md", "shrink-0")} data-testid="bar-open-payment">
              <ExternalLink aria-hidden="true" className="size-4" />
              {t("screens.qr.open")}
            </a>
          )}
        </MobileBottomBar>
      )}
    </form>
  );
}

/** Storage can be off (private browsing, a full quota): the form then just starts empty. */
function storage<T>(use: () => T): T | null {
  try {
    return use();
  } catch {
    return null;
  }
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
      <h2 id="guest-heading" className="font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem]">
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
