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
  // What the bar says when nothing is on sale, and what its link offers to change.
  const [status, change] =
    unavailable === "too_small"
      ? (["tooSmall", "changeGuests"] as const)
      : unavailable === "fewer"
        ? (["fewer", "changeRooms"] as const)
        : (["soldOut", "changeDates"] as const);
  return (
    <>
      <div className="min-w-0 flex-1 leading-tight">
        {/* The room Book holds, so a guest scrolled to another card sees what it books. */}
        {selected && (
          <p className="truncate text-xs font-semibold text-ink-900" data-testid="bar-selection">
            {t("selection", { room: selected.room, plan: selected.plan })}
          </p>
        )}
        <p className={`truncate text-ink-600 ${selected ? "text-xs" : "text-sm"}`}>{dates}</p>
        {selected ? (
          <div data-testid="bar-total">
            <Price amount={selected.total} currency={selected.currency} />
          </div>
        ) : (
          <p className="font-semibold text-ink-900">{t(status)}</p>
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
          {t(change)}
        </a>
      )}
    </>
  );
}
