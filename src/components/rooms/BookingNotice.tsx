"use client";

import { CircleAlert, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { useBooking } from "./BookingSelection";
import { noticeMessage } from "./hold-request";

// Why a hold was refused. When rooms or rates moved the offers reload behind it, so the cards below are current.
export function BookingNotice({ holdMinutes }: { holdMinutes: number }) {
  const { stay, notice, dismiss } = useBooking();
  const locale = useLocale();
  const t = useTranslations("stays");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (notice) ref.current?.scrollIntoView({ block: "center" });
  }, [notice]);

  const message = notice
    ? noticeMessage(notice.outcome, { room: notice.room, rooms: stay?.rooms ?? 1, holdMinutes, locale, t })
    : null;

  // Always in the accessibility tree (out of the flow while empty), so screen readers announce what lands in it.
  return (
    <div ref={ref} role="status" className="scroll-mt-24 empty:sr-only">
      {notice && (
        <div
          data-notice={notice.outcome.kind}
          className="flex items-start gap-3 rounded-2xl border border-sand-200 bg-sand-100 p-4 text-ink-900"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-6 shrink-0" strokeWidth={1.75} />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold">{message?.title}</p>
            {message?.body && <p>{message.body}</p>}
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label={t("notices.dismiss")}
            className="-m-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-sand-200"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
      )}
    </div>
  );
}
