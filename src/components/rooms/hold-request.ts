import type { Locale } from "@gahyki/thehotel/client";
import { occupancyOf, type StayQuery } from "@/lib/stay-query";
import type { StaysTranslator } from "./translator";

// Client-safe: the browser builds the hold request and reads TheHotel's answer with this.

/** The stay and guests of POST /api/hotel/holds, as the page's URL gave them. */
export interface HoldStay {
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  rooms: number;
}

export function holdStayOf(query: StayQuery): HoldStay | null {
  if (!query.stay) return null;
  return { checkIn: query.stay.checkIn, checkOut: query.stay.checkOut, ...occupancyOf(query) };
}

export function holdRequest(stay: HoldStay, ratePlanId: string, locale: Locale): { url: string; init: RequestInit } {
  return {
    url: `/api/hotel/holds?${new URLSearchParams({ locale })}`,
    init: {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ratePlanId, ...stay }),
    },
  };
}

export type HoldOutcome =
  | { kind: "held"; holdId: string }
  /** INVENTORY_UNAVAILABLE: someone took the last room first. */
  | { kind: "just_booked" }
  /** The rate plan or a night's rate changed since the page loaded. */
  | { kind: "rate_changed" }
  | { kind: "hold_limit"; maxHolds: number | null }
  /** Any other refusal, with TheHotel's message in the request's locale when it sent one. */
  | { kind: "error"; message: string | null }
  /** No answer at all. */
  | { kind: "network" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function holdOutcome(status: number, body: unknown): HoldOutcome {
  const data = field(body, "data");
  const holdId = field(data, "id");
  if (status === 201 && typeof holdId === "string" && UUID.test(holdId)) return { kind: "held", holdId };
  const error = field(body, "error");
  const message = field(error, "message");
  switch (field(error, "code")) {
    case "INVENTORY_UNAVAILABLE":
      return { kind: "just_booked" };
    case "RATE_NOT_AVAILABLE":
    case "RATE_PLAN_NOT_FOUND":
      return { kind: "rate_changed" };
    case "HOLD_LIMIT_REACHED": {
      const max = field(field(error, "details"), "maxActiveHoldsPerClient");
      return { kind: "hold_limit", maxHolds: Number.isSafeInteger(max) ? (max as number) : null };
    }
    default:
      return { kind: "error", message: typeof message === "string" && message !== "" ? message : null };
  }
}

/** Reload the offers (Server Components) after these, so the page shows what is on sale now. */
export function reloadsOffers(outcome: HoldOutcome): boolean {
  return outcome.kind === "just_booked" || outcome.kind === "rate_changed";
}

/** What the page tells the guest about a refused hold, in the page's language. */
export function noticeMessage(
  outcome: Exclude<HoldOutcome, { kind: "held" }>,
  { room, holdMinutes, t }: { room: string | null; holdMinutes: number; t: StaysTranslator },
): { title: string; body: string | null } {
  switch (outcome.kind) {
    case "just_booked":
      return {
        title: t("notices.justBooked.title"),
        body: room ? t("notices.justBooked.room", { room }) : t("notices.justBooked.body"),
      };
    case "rate_changed":
      return { title: t("notices.rateChanged.title"), body: t("notices.rateChanged.body") };
    case "hold_limit":
      return {
        title: outcome.maxHolds
          ? t("notices.holdLimit.titleCount", { count: outcome.maxHolds })
          : t("notices.holdLimit.title"),
        body: t("notices.holdLimit.body", { minutes: holdMinutes }),
      };
    case "network":
      return { title: t("notices.network"), body: null };
    case "error":
      return { title: outcome.message ?? t("notices.error"), body: null };
  }
}

function field(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null && Object.hasOwn(value, name)
    ? (value as Record<string, unknown>)[name]
    : undefined;
}
