import type { Locale, Stay } from "@gahyki/thehotel";
import type { PlaceBookingResult, PublicBookingView } from "@gahyki/thehotel/booking";
import type { GuestInput } from "@gahyki/thehotel/client";
import type { PaymentMethod } from "@gahyki/thehotel/payments";
import { type APIRequestContext, expect } from "@playwright/test";
import { type ForcedOutcome, forceHeaders } from "./force";
import { BUILDING } from "./plan";

// Sets up holds and bookings through the site's JSON API (TheHotel's contract), as the booking pages do.

/** One sample guest per language; example.com addresses only. */
export const guests: Record<Locale, GuestInput> = {
  en: {
    givenName: "Emily",
    familyName: "Carter",
    email: "e2e.emily.carter@example.com",
    phone: "+14155550142",
    locale: "en",
  },
  "zh-CN": {
    givenName: "晓雨",
    familyName: "王",
    givenNameLatin: "Xiaoyu",
    familyNameLatin: "Wang",
    email: "e2e.wang.xiaoyu@example.com",
    phone: "+8613912345678",
    locale: "zh-CN",
  },
  "zh-TW": {
    givenName: "怡君",
    familyName: "林",
    givenNameLatin: "Yijun",
    familyNameLatin: "Lin",
    email: "e2e.lin.yijun@example.com",
    phone: "0912-345-678",
    phoneCountry: "TW",
    locale: "zh-TW",
  },
  ja: {
    givenName: "美咲",
    familyName: "佐藤",
    givenNameLatin: "Misaki",
    familyNameLatin: "Sato",
    email: "e2e.sato.misaki@example.com",
    phone: "090-1234-5678",
    phoneCountry: "JP",
    locale: "ja",
  },
  ko: {
    givenName: "지우",
    familyName: "박",
    givenNameLatin: "Jiwoo",
    familyNameLatin: "Park",
    email: "e2e.park.jiwoo@example.com",
    phone: "+821023456789",
    locale: "ko",
  },
};

/** What the API returns: dates become ISO strings in JSON. */
export type BookingResult = PlaceBookingResult<PublicBookingView> & { holdExpiresAt?: string };

async function data<T>(response: Awaited<ReturnType<APIRequestContext["get"]>>): Promise<T> {
  expect(response.ok(), `${response.url()} answered ${response.status()}: ${await response.text()}`).toBe(true);
  return ((await response.json()) as { data: T }).data;
}

type Offer = {
  code: string;
  tier: { kind: string; rank: number };
  availableRooms: number;
  ratePlans: { ratePlanId: string; refundable: boolean }[];
};

async function offersAt(request: APIRequestContext, slug: string, stay: Stay, adults: number): Promise<Offer[]> {
  const query = new URLSearchParams({ ...stay, adults: String(adults), children: "0", rooms: "1" });
  return (await data<{ offers: Offer[] }>(await request.get(`/api/hotel/properties/${slug}?${query}`))).offers;
}

type Held = { holdId: string; totalYen: number };

/** A hold on the first of `offers` (each one's refundable plan) that still has a room; null when none has. */
async function holdFirst(
  request: APIRequestContext,
  offers: Offer[],
  stay: Stay,
  adults: number,
  locale: Locale,
): Promise<Held | null> {
  for (const offer of offers) {
    const plan = offer.ratePlans.find((ratePlan) => ratePlan.refundable);
    if (!plan) continue;
    const response = await request.post(`/api/hotel/holds?locale=${locale}`, {
      data: { ratePlanId: plan.ratePlanId, ...stay, adults, children: 0, rooms: 1 },
    });
    // Another test on the same night took this room type's last unit first: try the next.
    if (response.status() === 409 && (await response.json()).error?.code === "INVENTORY_UNAVAILABLE") continue;
    const held = await data<{ id: string; quote: { totalYen: number } }>(response);
    return { holdId: held.id, totalYen: held.quote.totalYen };
  }
  return null;
}

/**
 * A hold at the building (or `slug`): on room type `code` when given, else on the first room type with a unit left,
 * top tier first. With `page.request` the page's browser gets the hold cookie.
 */
export async function holdRoom(
  request: APIRequestContext,
  input: { stay: Stay; slug?: string; adults?: number; code?: string },
): Promise<Held> {
  const adults = input.adults ?? 2;
  const offers = await offersAt(request, input.slug ?? BUILDING, input.stay, adults);
  const chosen = input.code ? offers.filter((offer) => offer.code === input.code) : offers;
  const held = await holdFirst(request, chosen, input.stay, adults, "en");
  if (!held) throw new Error(`no ${input.code ?? "room"} left on ${input.stay.checkIn}`);
  return held;
}

/**
 * A hold for run `run` of a scenario: on the room types with a unit left, starting at the run's own one, so runs
 * sharing a night start on different units; a unit another run took meanwhile moves it on to the next.
 */
export async function holdAnyRoom(
  request: APIRequestContext,
  stay: Stay,
  run: number,
  locale: Locale = "en",
): Promise<string> {
  const offers = await offersAt(request, BUILDING, stay, 2);
  const start = offers.length > 0 ? run % offers.length : 0;
  const held = await holdFirst(request, [...offers.slice(start), ...offers.slice(0, start)], stay, 2, locale);
  if (!held) throw new Error(`no room left on ${stay.checkIn}`);
  return held.holdId;
}

export async function placeBooking(
  request: APIRequestContext,
  input: { holdId: string; locale: Locale; method: PaymentMethod; force?: ForcedOutcome },
): Promise<BookingResult> {
  return data<BookingResult>(
    await request.post(`/api/hotel/bookings?locale=${input.locale}`, {
      headers: forceHeaders(input.force ?? null),
      data: {
        holdId: input.holdId,
        guest: guests[input.locale],
        payment: { method: input.method, token: input.method === "card" ? "tok_mock_e2e" : null },
        acceptTerms: true,
      },
    }),
  );
}

/** POST /bookings/:id/payment: a retry ({ payment }) or the guest's return from a provider ({ providerReturn }). */
export async function payAgain(
  request: APIRequestContext,
  input: {
    bookingId: string;
    locale: Locale;
    payment?: { method: PaymentMethod };
    providerReturn?: Record<string, string>;
    force?: ForcedOutcome;
  },
): Promise<BookingResult> {
  const { bookingId, locale, force, ...body } = input;
  return data<BookingResult>(
    await request.post(`/api/hotel/bookings/${bookingId}/payment?locale=${locale}`, {
      headers: forceHeaders(force ?? null),
      data: body,
    }),
  );
}

/** The same-site link an action_required result points the guest to. */
export function actionLink(result: BookingResult): string {
  if (result.outcome !== "action_required") throw new Error(`expected action_required, got ${result.outcome}`);
  return result.action.type === "redirect" ? result.action.url : result.action.data;
}
