import { ERROR_CODES, type ErrorCode, type Locale } from "@gahyki/thehotel/client";
import { errorMessage } from "@/i18n/hotel";
import { isId } from "@/lib/ids";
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
  /** Any other refusal, with TheHotel's code when it sent one. */
  | { kind: "error"; code: ErrorCode | null }
  /** No answer at all. */
  | { kind: "network" };

export function holdOutcome(status: number, body: unknown): HoldOutcome {
  const data = field(body, "data");
  const holdId = field(data, "id");
  // 200: this browser already held exactly this stay (src/app/api/hotel/[...path]/route.ts), so it goes on with it.
  if ((status === 201 || status === 200) && isId(holdId)) return { kind: "held", holdId };
  const error = field(body, "error");
  const code = field(error, "code");
  switch (code) {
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
      return { kind: "error", code: ERROR_CODES.includes(code as ErrorCode) ? (code as ErrorCode) : null };
  }
}

/** Reload the offers (Server Components) after these, so the page shows what is on sale now. */
export function reloadsOffers(outcome: HoldOutcome): boolean {
  return outcome.kind === "just_booked" || outcome.kind === "rate_changed";
}

/** What the page tells the guest about a refused hold, in the page's language. */
export function noticeMessage(
  outcome: Exclude<HoldOutcome, { kind: "held" }>,
  {
    room,
    rooms,
    holdMinutes,
    locale,
    t,
  }: { room: string | null; rooms: number; holdMinutes: number; locale: Locale; t: StaysTranslator },
): { title: string; body: string | null } {
  switch (outcome.kind) {
    case "just_booked":
      return { title: t("notices.justBooked.title"), body: justBookedBody(room, rooms, t) };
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
      // TheHotel's own message is English for INTERNAL and for unknown routes, so translate the code here.
      return { title: outcome.code ? errorMessage(outcome.code, locale) : t("notices.error"), body: null };
  }
}

// With more than one room, the room type can still be on sale with fewer rooms left than asked for.
function justBookedBody(room: string | null, rooms: number, t: StaysTranslator): string {
  if (!room) return t("notices.justBooked.body");
  return rooms > 1 ? t("notices.justBooked.rooms", { room, rooms }) : t("notices.justBooked.room", { room });
}

function field(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null && Object.hasOwn(value, name)
    ? (value as Record<string, unknown>)[name]
    : undefined;
}
