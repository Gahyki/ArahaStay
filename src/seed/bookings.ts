import type { IsoDate, Occupancy, Stay } from "@gahyki/thehotel";
import { addDays, compareIsoDates, hotelLocalToInstant } from "@gahyki/thehotel/dates";
import type { PaymentMethod } from "@gahyki/thehotel/payments";
import type { BookingFixtureInput } from "@gahyki/thehotel/testing";
import { type SeedPlan, SLUGS } from "./plan.ts";

// Confirmed bookings the seed writes: the fully booked nights, the "Only 1 left" night and a few more for admin.

type Guest = BookingFixtureInput["guest"];

const guests = {
  lin: guest("lin.yijun", "怡君", "林", "Yijun", "Lin", "+886912345678", "TW", "zh-TW"),
  park: guest("park.jiwoo", "지우", "박", "Jiwoo", "Park", "+821023456789", "KR", "ko"),
  wang: guest("wang.xiaoyu", "晓雨", "王", "Xiaoyu", "Wang", "+8613912345678", "CN", "zh-CN"),
  liu: guest("liu.zihan", "子涵", "刘", "Zihan", "Liu", "+8618612345678", "CN", "zh-CN"),
  sato: guest("sato.misaki", "美咲", "佐藤", "Misaki", "Sato", "+819012345678", "JP", "ja"),
  takahashi: guest("takahashi.ken", "健", "高橋", "Ken", "Takahashi", "+818023456789", "JP", "ja"),
  huang: guest("huang.kuanting", "冠廷", "黃", "Kuanting", "Huang", "+886987654321", "TW", "zh-TW"),
  choi: guest("choi.seoyeon", "서연", "최", "Seoyeon", "Choi", "+821098765432", "KR", "ko"),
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
  slug: (typeof SLUGS)[keyof typeof SLUGS];
  tier: string;
  refundable: boolean;
  stay: Stay;
  occupancy: Occupancy;
  guest: Guest;
  paymentMethod: PaymentMethod;
  confirmedAt: Date;
}

export function seedBookings(plan: SeedPlan): SeedBooking[] {
  const { today, leapDay } = plan;
  const day = (offset: number) => addDays(today, offset);
  const stay = (checkIn: IsoDate, nights: number): Stay => ({ checkIn, checkOut: addDays(checkIn, nights) });
  const party = (adults: number, children = 0, rooms = 1): Occupancy => ({ adults, children, rooms });
  const confirmed = (daysAgo: number) => hotelLocalToInstant(day(-daysAgo), "10:00");
  const { arahaBeach, americanVillage, miyakojima } = SLUGS;

  type Row = [SeedBooking["slug"], string, boolean, Stay, Occupancy, Guest, PaymentMethod, number];
  const rows: Row[] = [
    // American Village tonight: all 2 Double King, 3 Junior Suite and 3 Superior Double rooms.
    [americanVillage, "double_king", true, stay(today, 3), party(4, 1), guests.lin, "card", 21],
    [americanVillage, "double_king", false, stay(today, 1), party(2, 2), guests.park, "kakao_pay", 9],
    [americanVillage, "junior_suite", true, stay(today, 2), party(5, 0, 2), guests.wang, "alipay", 14],
    [americanVillage, "junior_suite", false, stay(today, 1), party(2, 1), guests.liu, "wechat_pay", 4],
    [americanVillage, "superior_double", true, stay(today, 2), party(6, 0, 3), guests.sato, "card", 30],
    // Araha Beach's one Double King booked, one left.
    [arahaBeach, "double_king", true, plan.oneLeft, party(2, 2), guests.carter, "card", 6],
    // More for the admin list: arriving tomorrow and in the coming days, a returning guest.
    [arahaBeach, "family_suite", true, stay(day(1), 3), party(2, 2), guests.takahashi, "card", 12],
    [miyakojima, "deluxe_double", false, stay(day(4), 4), party(2), guests.wang, "alipay", 3],
    [americanVillage, "double_king", true, stay(day(5), 2), party(3, 1), guests.chan, "card", 8],
    [miyakojima, "double_king", true, stay(day(10), 4), party(5), guests.nguyen, "card", 2],
  ];
  if (leapDay) {
    // Araha Beach's two Double King rooms on 29 February.
    const before = compareIsoDates(addDays(leapDay, -1), today) < 0 ? today : addDays(leapDay, -1);
    const intoLeapDay = { checkIn: before, checkOut: addDays(leapDay, 1) };
    rows.push(
      [arahaBeach, "double_king", true, intoLeapDay, party(4, 1), guests.huang, "card", 45],
      [arahaBeach, "double_king", false, stay(leapDay, 2), party(3, 2), guests.choi, "kakao_pay", 38],
    );
  }
  return rows.map(([slug, tier, refundable, stay, occupancy, guest, paymentMethod, daysAgo], index) => ({
    n: index + 1,
    slug,
    tier,
    refundable,
    stay,
    occupancy,
    guest,
    paymentMethod,
    confirmedAt: confirmed(daysAgo),
  }));
}
