"use client";

import { useTranslations } from "next-intl";
import { Button, buttonClass } from "@/components/ui/Button";
import { Price } from "@/components/ui/Price";
import { useBooking } from "./BookingSelection";
import type { NoRoomReason } from "./room-view";

// The page's own MobileBottomBar content: dates, the selected total and Book, within thumb reach.
export function StayBar({ dates, unavailable }: { dates: string | null; unavailable: NoRoomReason | null }) {
  const { stay, selected, book, pending } = useBooking();
  const t = useTranslations("stays.bar");

  if (!stay) {
    return (
      <>
        <p className="min-w-0 flex-1 text-sm leading-tight text-ink-600">{t("noDates")}</p>
        <a href="#dates" className={buttonClass("primary", "md", "shrink-0")}>
          {t("chooseDates")}
        </a>
      </>
    );
  }
  const tooSmall = unavailable === "too_small";
  return (
    <>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm text-ink-600">{dates}</p>
        {selected ? (
          <Price amount={selected.totalYen} />
        ) : (
          <p className="font-semibold text-ink-900">{t(tooSmall ? "tooSmall" : "soldOut")}</p>
        )}
      </div>
      {selected ? (
        <Button
          onClick={() => book(selected.id)}
          disabled={pending !== null}
          aria-busy={pending === selected.id}
          className="shrink-0"
        >
          {pending === selected.id ? t("holding") : t("book")}{" "}
          <span className="sr-only">{t("selection", { room: selected.room, plan: selected.plan })}</span>
        </Button>
      ) : (
        <a href="#dates" className={buttonClass("secondary", "md", "shrink-0")}>
          {t(tooSmall ? "changeGuests" : "changeDates")}
        </a>
      )}
    </>
  );
}
