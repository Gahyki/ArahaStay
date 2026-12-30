"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { useBooking } from "./BookingSelection";

type Props = {
  id: string;
  /** The room's name: every plan on the page is in one radio group, so each radio says which room it is for. */
  room: string;
  /** Room and plan, for screen readers: every plan has its own Book button. */
  label: string;
  info: ReactNode;
  price: ReactNode;
  policy: ReactNode;
};

// Choosing a plan selects it for the bottom bar; Book holds it at once.
export function RatePlanOption({ id, room, label, info, price, policy }: Props) {
  const { selected, select, book, pending } = useBooking();
  const t = useTranslations("stays.ratePlan");
  const checked = selected?.id === id;
  return (
    <li
      data-rate-plan={id}
      className={`rounded-xl border-2 bg-white p-3 transition-colors md:p-4 ${checked ? "border-lagoon-700" : "border-sand-200"}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
          <input
            type="radio"
            name="rate-plan"
            value={id}
            checked={checked}
            onChange={() => select(id)}
            className="mt-1 size-5 shrink-0 accent-lagoon-700"
          />
          <span className="sr-only">{room}</span>
          <span className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
            <span className="min-w-0">{info}</span>
            <span className="sm:text-right">{price}</span>
          </span>
        </label>
        <Button
          variant={checked ? "primary" : "secondary"}
          onClick={() => book(id)}
          disabled={pending !== null}
          aria-busy={pending === id}
          className="w-full shrink-0 sm:w-auto sm:min-w-28"
        >
          {pending === id ? t("holding") : t("book")} <span className="sr-only">{label}</span>
        </Button>
      </div>
      {policy}
    </li>
  );
}
