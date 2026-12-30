import type { Locale, Stay } from "@gahyki/thehotel";
import type { PlaceBookingResult, PublicBookingView } from "@gahyki/thehotel/booking";
import type { GuestInput } from "@gahyki/thehotel/client";
import type { PaymentMethod } from "@gahyki/thehotel/payments";
import { type APIRequestContext, expect } from "@playwright/test";
import { type ForcedOutcome, forceHeaders } from "./force";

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

export async function holdRoom(
  request: APIRequestContext,
  input: { slug: string; stay: Stay; adults?: number /** Which offer, top tier first. */; offer?: number },
): Promise<{ holdId: string; totalYen: number }> {
  const adults = input.adults ?? 2;
  const query = new URLSearchParams({ ...input.stay, adults: String(adults), rooms: "1" });
  const detail = await data<{ offers: Array<{ ratePlans: Array<{ ratePlanId: string; refundable: boolean }> }> }>(
    await request.get(`/api/hotel/properties/${input.slug}?${query}`),
  );
  // Offers list only room types with rooms left, so on a reused database an index wraps to one that has some.
  const offer = detail.offers[(input.offer ?? 0) % Math.max(1, detail.offers.length)];
  const plan = offer?.ratePlans.find((ratePlan) => ratePlan.refundable);
  if (!plan) throw new Error(`no refundable offer at ${input.slug} for ${input.stay.checkIn}`);
  const hold = await data<{ id: string; quote: { totalYen: number } }>(
    await request.post("/api/hotel/holds", {
      data: { ratePlanId: plan.ratePlanId, ...input.stay, adults, children: 0, rooms: 1 },
    }),
  );
  return { holdId: hold.id, totalYen: hold.quote.totalYen };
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
