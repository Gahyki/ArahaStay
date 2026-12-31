"use client";

import type { Locale } from "@gahyki/thehotel/client";
import { CircleAlert, CircleCheck, ExternalLink, Hourglass, LoaderCircle, RefreshCw, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { Button, ButtonLink, buttonClass } from "@/components/ui/Button";
import { Price } from "@/components/ui/Price";
import { errorMessage } from "@/i18n/hotel";
import { joinSentences } from "@/lib/sentences";
import { ChangeRoomButton } from "./ChangeRoomButton";
import { Notice } from "./Notice";
import { QrCode } from "./QrCode";
import type { Screen } from "./screens";

const spinner = <LoaderCircle aria-hidden="true" className="size-6 animate-spin" />;
const alert = <CircleAlert aria-hidden="true" className="size-6" strokeWidth={1.75} />;

type InlineProps = {
  screen: Exclude<Screen, { kind: "fields" }>;
  headingRef: Ref<HTMLHeadingElement>;
  locale: Locale;
  methodName: string;
  /** The automatic re-check has run. Pending shows Check again throughout; still processing only after it. */
  rechecked: boolean;
  /** A browser without the booking's hold (a wallet's return): paying again happens where the booking began. */
  elsewhere?: boolean;
  busy: boolean;
  onCheckAgain: () => void;
  searchAgainHref: string;
};

/** Results the guest can act on without leaving the payment step. */
export function ScreenNotice({
  screen,
  headingRef,
  locale,
  methodName,
  rechecked,
  elsewhere = false,
  busy,
  onCheckAgain,
  searchAgainHref,
}: InlineProps) {
  const t = useTranslations("booking.screens");
  const checkAgain = (
    <Button variant="secondary" onClick={onCheckAgain} disabled={busy}>
      {busy ? (
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      ) : (
        <RefreshCw aria-hidden="true" className="size-4" />
      )}
      {t("checkAgain")}
    </Button>
  );
  const common = { headingRef, testId: `screen-${screen.kind}`, variant: "inline" as const };

  switch (screen.kind) {
    case "confirmed":
    case "settled":
      // The booking's own page opens only in the browser that holds it.
      return elsewhere && screen.kind === "confirmed" ? (
        <Notice
          {...common}
          icon={<CircleCheck aria-hidden="true" className="size-6 text-lagoon-700" strokeWidth={1.75} />}
          title={t("confirmedElsewhere.title")}
        >
          <p>{t("confirmedElsewhere.body")}</p>
        </Notice>
      ) : (
        <Notice {...common} icon={spinner} title={t("confirmed")} />
      );
    case "redirect":
      return (
        <Notice
          {...common}
          icon={screen.follow ? spinner : undefined}
          title={t(screen.follow ? "redirect.title" : "redirect.resumeTitle", { method: methodName })}
          actions={
            <a href={screen.url} className={buttonClass("secondary")}>
              {t("redirect.link", { method: methodName })}
            </a>
          }
        >
          <p>{t("redirect.body")}</p>
        </Notice>
      );
    case "qr":
      return (
        <Notice
          {...common}
          title={t("qr.title", { method: methodName })}
          actions={
            screen.openUrl && (
              <a href={screen.openUrl} className={buttonClass("secondary")}>
                <ExternalLink aria-hidden="true" className="size-4" />
                {t("qr.open")}
              </a>
            )
          }
        >
          {/* A phone cannot scan its own screen: there the page link (also in the bottom bar) leads. */}
          <p className={screen.openUrl ? "hidden md:block" : undefined}>{t("qr.body")}</p>
          {screen.openUrl && <p className="md:hidden">{t("qr.phoneBody")}</p>}
          <div className="flex justify-center py-2 sm:justify-start">
            {/* A same-site page is encoded as its full URL, so a phone that scans it opens this site. */}
            <QrCode data={screen.openUrl ?? screen.data} label={t("qr.alt", { method: methodName })} />
          </div>
          <p role="status" className="flex items-center gap-2 text-ink-900">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-lagoon-700" />
            {t("qr.waiting")}
          </p>
        </Notice>
      );
    case "unfinished":
      return (
        <Notice {...common} icon={alert} title={t("unfinished.title")}>
          <p>{t("unfinished.body")}</p>
        </Notice>
      );
    case "action_blocked":
      return (
        <Notice {...common} icon={alert} title={t("actionBlocked.title")} actions={checkAgain}>
          <p>{t("actionBlocked.body")}</p>
        </Notice>
      );
    case "declined":
      return (
        <Notice {...common} icon={alert} title={t("declined.title")}>
          <p className="font-semibold text-ink-900">{t(`declineReasons.${screen.declineCode}`)}</p>
          <p>
            {joinSentences(
              locale,
              t("declined.attemptsLeft", { count: screen.attemptsLeft }),
              t(elsewhere ? "declined.elsewhere" : "declined.hint"),
            )}
          </p>
        </Notice>
      );
    case "pending":
      return (
        <Notice
          {...common}
          icon={rechecked ? <Hourglass aria-hidden="true" className="size-6" /> : spinner}
          title={t("pending.title")}
          actions={checkAgain}
        >
          <p>{t("pending.body")}</p>
          {!rechecked && <p role="status">{t("pending.checking")}</p>}
        </Notice>
      );
    case "in_progress":
      return (
        <Notice
          {...common}
          icon={rechecked ? <Hourglass aria-hidden="true" className="size-6" /> : spinner}
          title={t("inProgress.title")}
          actions={rechecked && checkAgain}
        >
          <p>{t(rechecked ? "inProgress.bodyLater" : "inProgress.body")}</p>
        </Notice>
      );
    case "network":
      return (
        <Notice {...common} icon={alert} title={t("network.title")} actions={checkAgain}>
          <p>{t("network.body")}</p>
        </Notice>
      );
    case "error":
      return (
        <Notice
          {...common}
          icon={alert}
          title={t("error.title")}
          actions={
            screen.retry ? (
              <Button variant="secondary" onClick={onCheckAgain} disabled={busy}>
                <RefreshCw aria-hidden="true" className="size-4" />
                {t("tryAgain")}
              </Button>
            ) : (
              <ButtonLink href={searchAgainHref} variant="secondary">
                <Search aria-hidden="true" className="size-4" />
                {t("searchAgain")}
              </ButtonLink>
            )
          }
        >
          <p>{errorMessage(screen.code, locale)}</p>
        </Notice>
      );
    default:
      return (
        <TerminalNotice
          screen={screen}
          headingRef={headingRef}
          holdId={null}
          locale={locale}
          searchAgainHref={searchAgainHref}
          roomsHref={null}
        />
      );
  }
}

type TerminalProps = {
  screen: Screen;
  /** 1 on pages where the notice is the main heading. */
  level?: 1 | 2;
  headingRef?: Ref<HTMLHeadingElement>;
  holdId: string | null;
  locale: Locale;
  searchAgainHref: string;
  roomsHref: string | null;
};

/** Results that end this page: the flow gives way to them. */
export function TerminalNotice({
  screen,
  level,
  headingRef,
  holdId,
  locale,
  searchAgainHref,
  roomsHref,
}: TerminalProps) {
  const t = useTranslations("booking.screens");
  const searchAgain = (
    <ButtonLink href={searchAgainHref} variant="primary">
      <Search aria-hidden="true" className="size-4" />
      {t("searchAgain")}
    </ButtonLink>
  );
  const backToRooms =
    holdId && roomsHref ? (
      <ChangeRoomButton holdId={holdId} href={roomsHref} locale={locale} label={t("backToRooms")} variant="primary" />
    ) : roomsHref ? (
      <ButtonLink href={roomsHref}>{t("backToRooms")}</ButtonLink>
    ) : (
      searchAgain
    );
  const common = { headingRef, level, testId: `screen-${screen.kind}`, icon: alert };

  switch (screen.kind) {
    case "failed":
      return (
        <Notice {...common} title={t("failed.title")} actions={searchAgain}>
          <p className="font-semibold text-ink-900">{t(`failed.reasons.${screen.reason}`)}</p>
          <p>{t("failed.released")}</p>
        </Notice>
      );
    case "price_changed":
      return (
        <Notice {...common} title={t("priceChanged.title")} actions={backToRooms}>
          <p>{t("priceChanged.body")}</p>
          {screen.total !== null && (
            <p className="flex flex-wrap items-baseline gap-2 text-ink-900">
              <span className="font-semibold">{t("priceChanged.newTotal")}</span>
              <Price {...screen.total} unit="total" />
            </p>
          )}
        </Notice>
      );
    case "sold_out":
      return (
        <Notice {...common} title={t("soldOut.title")} actions={backToRooms}>
          <p>{t("soldOut.body")}</p>
        </Notice>
      );
    default:
      return (
        <Notice
          {...common}
          icon={<Hourglass aria-hidden="true" className="size-6" />}
          title={t("expired.title")}
          actions={searchAgain}
        >
          <p>{t("expired.body")}</p>
        </Notice>
      );
  }
}
