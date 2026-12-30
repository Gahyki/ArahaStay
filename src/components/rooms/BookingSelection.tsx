"use client";

import { useLocale } from "next-intl";
import { createContext, type ReactNode, useContext, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { type HoldOutcome, type HoldStay, holdOutcome, holdRequest, reloadsOffers } from "./hold-request";
import type { SelectablePlan } from "./room-view";

interface Booking {
  /** Null before dates are chosen. */
  stay: HoldStay | null;
  selected: SelectablePlan | null;
  select: (ratePlanId: string) => void;
  book: (ratePlanId: string) => void;
  /** The rate plan being held right now. */
  pending: string | null;
  /** The last refused hold, and the room it was for. */
  notice: { outcome: Exclude<HoldOutcome, { kind: "held" }>; room: string | null } | null;
  dismiss: () => void;
}

const BookingContext = createContext<Booking | null>(null);

export function useBooking(): Booking {
  const booking = useContext(BookingContext);
  if (!booking) throw new Error("useBooking needs a BookingSelection around it");
  return booking;
}

type Props = {
  plans: SelectablePlan[];
  defaultPlanId: string | null;
  stay: HoldStay | null;
  children: ReactNode;
};

// One selection for the page: the room cards choose, the bottom bar shows it and books it.
export function BookingSelection({ plans, defaultPlanId, stay, children }: Props) {
  const locale = useLocale();
  const router = useRouter();
  const [chosen, setChosen] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<Booking["notice"]>(null);
  const [, startTransition] = useTransition();
  // After the offers reload, a plan no longer on sale falls back to the page's default.
  const selected = plans.find((plan) => plan.id === chosen) ?? plans.find((plan) => plan.id === defaultPlanId) ?? null;

  async function book(ratePlanId: string) {
    if (!stay || pending) return;
    setChosen(ratePlanId);
    setPending(ratePlanId);
    setNotice(null);
    const room = plans.find((plan) => plan.id === ratePlanId)?.room ?? null;
    let outcome: HoldOutcome;
    try {
      const { url, init } = holdRequest(stay, ratePlanId, locale);
      const response = await fetch(url, init);
      outcome = holdOutcome(response.status, await response.json().catch(() => null));
    } catch {
      outcome = { kind: "network" };
    }
    if (outcome.kind === "held") {
      // Stays pending until the guest-details page opens.
      router.push(`/book/${outcome.holdId}`);
      return;
    }
    setPending(null);
    setNotice({ outcome, room });
    if (reloadsOffers(outcome)) startTransition(() => router.refresh());
  }

  return (
    <BookingContext
      value={{
        stay,
        selected,
        select: setChosen,
        book: (id) => void book(id),
        pending,
        notice,
        dismiss: () => setNotice(null),
      }}
    >
      {children}
    </BookingContext>
  );
}
