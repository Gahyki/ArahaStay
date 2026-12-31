import type { Occupancy, Stay } from "@gahyki/thehotel";
import { addDays, compareIsoDates, localToInstant } from "@gahyki/thehotel/dates";
import type { BookingFixtureInput } from "@gahyki/thehotel/testing";
import { SITE_TIME_ZONE } from "../i18n/hotel.ts";
import type { MockMethod } from "../payments/methods.ts";
import { keptNights, type SeedPlan, stayFrom } from "./plan.ts";
import type { TierCode } from "./properties.ts";

// Confirmed bookings the seed writes: the fully booked night, the "Only 1 left" night, the top tier on
// 29 February and a few more for admin.

type Guest = BookingFixtureInput["guest"];

const guests = {
  lin: guest("lin.yijun", "怡君", "林", "Yijun", "Lin", "+886912345678", "TW", "zh-TW"),
  park: guest("park.jiwoo", "지우", "박", "Jiwoo", "Park", "+821023456789", "KR", "ko"),
  wang: guest("wang.xiaoyu", "晓雨", "王", "Xiaoyu", "Wang", "+8613912345678", "CN", "zh-CN"),
  sato: guest("sato.misaki", "美咲", "佐藤", "Misaki", "Sato", "+819012345678", "JP", "ja"),
  huang: guest("huang.kuanting", "冠廷", "黃", "Kuanting", "Huang", "+886987654321", "TW", "zh-TW"),
  chan: guest("chan.kayan", "嘉欣", "陳", "Ka Yan", "Chan", "+85251234567", "HK", "zh-TW"),
  carter: guest("emily.carter", "Emily", "Carter", "Emily", "Carter", "+14155550142", "US", "en"),
  nguyen: guest("liam.nguyen", "Liam", "Nguyen", "Liam", "Nguyen", "+61412345678", "AU", "en"),
} satisfies Record<string, Guest>;

function guest(
  user: string,
  givenName: string,
  familyName: string,
  givenNameLatin: string,
  familyNameLatin: string,
  phoneE164: string,
  phoneCountry: string,
  locale: Guest["locale"],
): Guest {
  const email = `${user}@example.com`;
  return { email, givenName, familyName, givenNameLatin, familyNameLatin, phoneE164, phoneCountry, locale };
}

export interface SeedBooking {
  n: number;
  tier: TierCode;
  stay: Stay;
  occupancy: Occupancy;
  guest: Guest;
  paymentMethod: MockMethod;
  confirmedAt: Date;
}

export function seedBookings(plan: SeedPlan): SeedBooking[] {
  const { today, leapDay, busy } = plan;
  const day = (offset: number) => addDays(today, offset);
  const stay = (checkIn: Stay["checkIn"], nights: number): Stay => ({ checkIn, checkOut: addDays(checkIn, nights) });
  const party = (adults: number, children = 0): Occupancy => ({ adults, children, rooms: 1 });
  const confirmed = (daysAgo: number) => localToInstant(day(-daysAgo), "10:00", SITE_TIME_ZONE);
  // Off every night the plan keeps, so they never touch an edge case or an E2E night.
  const later = (from: number, nights: number) => stayFrom(day(from), nights, keptNights(plan));
  const first = busy.checkIn;
  const second = addDays(first, 1);

  type Row = [TierCode, Stay, Occupancy, Guest, MockMethod, number];
  const rows: Row[] = [
    // Every unit on busy's second night (soldOut.building): 501+502, both of 402 and 602, and 601.
    ["royal-family-suite", stay(first, 3), party(10, 3), guests.lin, "card", 21],
    ["large-family-suite", stay(first, 2), party(4, 2), guests.park, "kakao_pay", 9],
    ["large-family-suite", stay(second, 2), party(6, 1), guests.wang, "alipay", 14],
    ["family-suite", stay(second, 3), party(2, 2), guests.sato, "card", 30],
    // One of the two Large Family Suites booked, one left.
    ["large-family-suite", plan.oneLeft, party(5), guests.carter, "card", 6],
    // More for the admin list: arrivals in the coming weeks, a returning guest.
    ["large-family-suite", later(6, 3), party(6, 2), guests.chan, "card", 8],
    ["family-suite", later(8, 2), party(3), guests.wang, "alipay", 3],
    ["royal-family-suite", later(10, 4), party(9, 4), guests.nguyen, "card", 2],
  ];
  if (leapDay) {
    // The top tier's one unit on 29 February (soldOut.topTier), from the night before when that is not past.
    const before = compareIsoDates(addDays(leapDay, -1), today) < 0 ? today : addDays(leapDay, -1);
    rows.push([
      "royal-family-suite",
      { checkIn: before, checkOut: addDays(leapDay, 1) },
      party(10, 2),
      guests.huang,
      "card",
      45,
    ]);
  }
  return rows.map(([tier, stay, occupancy, guest, paymentMethod, daysAgo], index) => ({
    n: index + 1,
    tier,
    stay,
    occupancy,
    guest,
    paymentMethod,
    confirmedAt: confirmed(daysAgo),
  }));
}
