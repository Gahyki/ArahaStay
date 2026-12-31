import { existsSync } from "node:fs";
import { DEFAULT_SETTINGS, type IsoDate, type Stay } from "@gahyki/thehotel";
import { addDays, assertBookableStay, eachNight, localToInstant } from "@gahyki/thehotel/dates";
import { describe, expect, it } from "vitest";
import { DOUBLE_OR_SEMI_DOUBLE } from "@/components/rooms/room-view";
import { SITE_TIME_ZONE } from "../i18n/hotel.ts";
import { buildSeed, type SeedData } from "./build.ts";
import { keptNights, LAST_ROOM_LANES, OPEN_LANES, SLUGS, seedPlan, seedToday } from "./plan.ts";
import { FREE_UNTIL_HOURS, roomOf, type TierCode, UNITS } from "./properties.ts";

const TODAY = "2026-12-30" as IsoDate;
const day = (date: string) => date as IsoDate;

function totalOn(seed: SeedData, roomTypeId: string, night: IsoDate): number {
  const range = seed.inventory.find(
    (entry) => entry.roomTypeId === roomTypeId && entry.from <= night && night < entry.to,
  );
  return range?.total ?? 0;
}

function bookedNights(seed: SeedData) {
  const booked = new Map<string, number>();
  for (const booking of seed.bookings) {
    for (const night of eachNight(booking.stay)) {
      const key = `${booking.roomTypeId} ${night}`;
      booked.set(key, (booked.get(key) ?? 0) + booking.occupancy.rooms);
    }
  }
  return booked;
}

/** Units still for sale on a night, by tier code. */
function leftOn(seed: SeedData, night: IsoDate): Record<TierCode, number> {
  const booked = bookedNights(seed);
  const left = (code: TierCode) => {
    const { roomType } = roomOf(code);
    return totalOn(seed, roomType.id, night) - (booked.get(`${roomType.id} ${night}`) ?? 0);
  };
  return {
    "royal-family-suite": left("royal-family-suite"),
    "large-family-suite": left("large-family-suite"),
    "family-suite": left("family-suite"),
  };
}

function localizedTexts(value: unknown): Record<string, string>[] {
  if (Array.isArray(value)) return value.flatMap(localizedTexts);
  if (value === null || typeof value !== "object") return [];
  if ("zh-TW" in value) return [value as Record<string, string>];
  return Object.values(value).flatMap(localizedTexts);
}

describe("seedPlan", () => {
  const plan = seedPlan(TODAY);

  it("targets the next 29 February inside the horizon and sells rooms for every stay that can start in it", () => {
    expect(plan.leapDay).toBe("2028-02-29");
    expect(plan.leapStay).toEqual({ checkIn: "2028-02-27", checkOut: "2028-03-01" });
    expect(plan.soldOut).toEqual({
      building: { checkIn: "2027-01-01", checkOut: "2027-01-02" },
      topTier: { checkIn: "2028-02-29", checkOut: "2028-03-01" },
    });
    expect(plan.busy).toEqual({ checkIn: "2026-12-31", checkOut: "2027-01-04" });
    expect(plan.inventoryEnd).toBe(
      addDays(TODAY, DEFAULT_SETTINGS.bookingHorizonDays + DEFAULT_SETTINGS.maxStayNights),
    );
  });

  it("gives the E2E tests distinct one-night stays that are bookable today", () => {
    const now = localToInstant(TODAY, "09:00", SITE_TIME_ZONE);
    const e2e = [plan.oneLeft, ...plan.lastRoom, ...plan.open];
    expect(plan.lastRoom).toHaveLength(LAST_ROOM_LANES);
    expect(plan.open).toHaveLength(OPEN_LANES);
    expect(new Set(e2e.map((stay) => stay.checkIn)).size).toBe(e2e.length);
    for (const stay of [...e2e, plan.leapStay as Stay, plan.soldOut.building]) {
      expect(() =>
        assertBookableStay(stay, { now, timeZone: SITE_TIME_ZONE, settings: DEFAULT_SETTINGS }),
      ).not.toThrow();
    }
    for (const stay of e2e) expect(eachNight(stay)).toHaveLength(1);
  });

  it("moves the busy nights clear of 29 February when it is near", () => {
    const plan = seedPlan(day("2028-02-27"));
    expect(plan.busy.checkIn > "2028-03-03").toBe(true);
    expect(keptNights(plan)(day("2028-02-26"))).toBe(true);
    expect(keptNights(plan)(day("2028-03-03"))).toBe(true);
    expect(keptNights(seedPlan(TODAY))(day("2027-01-25"))).toBe(false);
  });

  it("drops the leap-year stays once the next 29 February is beyond the horizon", () => {
    expect(seedPlan(day("2028-03-01"))).toMatchObject({ leapDay: null, leapStay: null, soldOut: { topTier: null } });
    expect(seedPlan(day("2028-02-29")).leapStay).toEqual({ checkIn: "2028-02-29", checkOut: "2028-03-01" });
  });

  it("reads SEED_TODAY, else today in Asia/Tokyo", () => {
    expect(seedToday({ SEED_TODAY: "2028-02-29" })).toBe("2028-02-29");
    expect(seedToday({}, new Date("2026-12-29T15:30:00Z"))).toBe("2026-12-30");
    expect(() => seedToday({ SEED_TODAY: "2027-02-29" })).toThrow(/SEED_TODAY/);
  });
});

describe("buildSeed", () => {
  const seed = buildSeed(TODAY);
  const [building] = seed.properties;

  it("is the same data every time for the same today", () => {
    expect(buildSeed(TODAY)).toEqual(seed);
    expect(JSON.stringify(buildSeed(TODAY))).toBe(JSON.stringify(seed));
  });

  it("is the one real building: its name, Japanese address, Asia/Tokyo, yen and 15:00 to 11:00", () => {
    expect(seed.properties).toHaveLength(1);
    expect(building?.property).toMatchObject({
      slug: SLUGS.arahaStay,
      name: { en: "Araha Stay", ja: "アラハステイ" },
      countryCode: "JP",
      postalCode: "904-0117",
      administrativeArea: "沖縄県",
      locality: "中頭郡北谷町",
      addressLine1: "北前1丁目12-1",
      addressLine2: null,
      addressForms: { en: "1-12-1 Kitamae, Chatan, Nakagami District, Okinawa 904-0117" },
      timezone: "Asia/Tokyo",
      currency: "JPY",
      checkInTime: "15:00",
      checkOutTime: "11:00",
    });
    expect([building?.region.code, building?.area.code]).toEqual(["okinawa", "chatan"]);
  });

  it("has the real units: their own tier names top first, beds, guests and how many there are", () => {
    expect(building?.tiers.map((tier) => [tier.rank, tier.code, tier.name.en, tier.kind])).toEqual([
      [0, "royal-family-suite", "Royal Family Suite", "suite"],
      [1, "large-family-suite", "Large Family Suite", "suite"],
      [2, "family-suite", "Family Suite", "suite"],
    ]);
    const rooms = building?.roomTypes.map((room) => ({
      code: room.code,
      name: room.name.en,
      guests: room.maxGuests,
      beds: [room.kingBeds, room.queenBeds, room.doubleBeds, room.singleBeds, room.sofaBeds],
    }));
    expect(rooms).toEqual([
      { code: "royal-family-suite", name: "Royal Family Suite", guests: 15, beds: [0, 0, 7, 0, 1] },
      { code: "large-family-suite", name: "Large Family Suite", guests: 8, beds: [0, 0, 4, 0, 0] },
      { code: "family-suite", name: "Family Suite", guests: 6, beds: [0, 0, 3, 0, 0] },
    ]);
    // One listing, two units whose beds differ: the description says which has the semi-double, and the bed line
    // ("4 double or semi-double beds") holds for both.
    expect(roomOf("large-family-suite").roomType.description.en).toMatch(/602 has four double beds; 402 has three/);
    expect(roomOf("large-family-suite").roomType.description.ja).toContain("セミダブル");
    expect(DOUBLE_OR_SEMI_DOUBLE).toEqual(
      new Set([`${SLUGS.arahaStay}/${roomOf("large-family-suite").roomType.code}`]),
    );
    expect(UNITS).toEqual({ "royal-family-suite": 1, "large-family-suite": 2, "family-suite": 1 });
    for (const room of building?.roomTypes ?? []) {
      expect(seed.inventory.filter((range) => range.roomTypeId === room.id)).toEqual([
        { roomTypeId: room.id, from: TODAY, to: seed.plan.inventoryEnd, total: UNITS[room.code as TierCode] },
      ]);
    }
  });

  it("sells one refundable plan per unit: 100% from the 14th day before check-in (JST), free before, and no fees", () => {
    // 00:00 JST on the 14th day before the 15:00 check-in: 14 days and 15 hours.
    expect(FREE_UNTIL_HOURS).toBe(351);
    expect(building?.property.checkInTime).toBe("15:00");
    expect(building?.policy.rules).toEqual([{ hoursBeforeCheckIn: 351, chargeBasisPoints: 0 }]);
    expect(building?.policy.name.en).toMatch(/15 days before the check-in date; from 14 days before.*100%/);
    expect(building?.policy.name.ja).toBe(
      "チェックイン日の15日前まで無料。14日前からのキャンセルと無断不泊は合計金額の100%",
    );
    expect(building?.ratePlans.map((plan) => [plan.roomTypeId, plan.refundable, plan.cancellationPolicyId])).toEqual(
      building?.roomTypes.map((room) => [room.id, true, building.policy.id]),
    );
    expect(building?.fees).toEqual([]);
  });

  it("gives every unit the site's in-room amenities, and a bathtub only where its photos show one", () => {
    const codes = (code: TierCode) => seed.content[0]?.roomTypeAmenityCodes?.[roomOf(code).roomType.id] ?? [];
    for (const code of ["royal-family-suite", "large-family-suite", "family-suite"] as const) {
      expect(codes(code)).toEqual(
        expect.arrayContaining(["kitchen", "washer_dryer", "living_room", "balcony", "air_conditioning", "wifi"]),
      );
    }
    expect(
      [codes("royal-family-suite"), codes("large-family-suite"), codes("family-suite")].map((list) =>
        list.includes("bathtub"),
      ),
    ).toEqual([true, false, true]);
    expect(seed.content[0]?.amenityCodes).toEqual(
      expect.arrayContaining(["free_parking", "elevator", "rooftop_terrace", "self_check_in", "welcome_drinks"]),
    );
  });

  it("names everything in all five languages", () => {
    const texts = localizedTexts(seed);
    expect(texts.length).toBeGreaterThan(50);
    for (const text of texts) {
      expect(Object.keys(text).sort()).toEqual(["en", "ja", "ko", "zh-CN", "zh-TW"]);
      for (const value of Object.values(text)) expect(value.trim()).not.toBe("");
    }
  });

  it("flags every review as a sample, from guests of several countries in all five languages", () => {
    const reviews = seed.content.flatMap((content) => content.reviews ?? []);
    expect(reviews).toHaveLength(15);
    expect(new Set(reviews.map((review) => review.source))).toEqual(new Set(["sample"]));
    expect(new Set(reviews.map((review) => review.locale))).toEqual(new Set(["en", "ja", "zh-CN", "zh-TW", "ko"]));
    expect([...new Set(reviews.map((review) => review.authorCountry))].sort()).toEqual(
      ["AU", "CN", "JP", "KR", "SG", "TW", "US"].sort(),
    );
  });

  // The reviews and copy were written for the old three-property demo; none of it may come back.
  it("never mentions the old fictional properties, a walk to the beach or a sea-view balcony", () => {
    const words = JSON.stringify(seed);
    for (const gone of [/Miyako|宮古|宫古|미야코/, /Sunset Beach|Yonaha|Sunayama/, /Double King|ダブルキング/]) {
      expect(words).not.toMatch(gone);
    }
    for (const review of seed.content.flatMap((content) => content.reviews ?? [])) {
      const text = review.bodyTranslations?.en ?? "";
      expect(text).not.toMatch(/walk to the beach|beach is a few minutes' walk|minute walk|balcony/i);
    }
  });

  it("uses the site's photos and example.com guests", () => {
    for (const photo of seed.content.flatMap((content) => content.photos ?? [])) {
      expect(existsSync(`public${photo.src}`)).toBe(true);
    }
    for (const booking of seed.bookings) expect(booking.guest.email).toMatch(/^[a-z.]+@example\.com$/);
  });

  it("books every unit on one night, one of two Large Family Suites on another, and the top tier on 29 February", () => {
    const { soldOut, oneLeft } = seed.plan;
    expect(leftOn(seed, soldOut.building.checkIn)).toEqual({
      "royal-family-suite": 0,
      "large-family-suite": 0,
      "family-suite": 0,
    });
    expect(leftOn(seed, oneLeft.checkIn)).toEqual({
      "royal-family-suite": 1,
      "large-family-suite": 1,
      "family-suite": 1,
    });
    expect(leftOn(seed, day("2028-02-29"))).toEqual({
      "royal-family-suite": 0,
      "large-family-suite": 2,
      "family-suite": 1,
    });
  });

  it("keeps tonight open in every unit, for same-day bookings", () => {
    expect(leftOn(seed, TODAY)).toEqual(UNITS);
  });
});

describe("buildSeed on any day", () => {
  const days = Array.from({ length: 2 * 366 + 90 }, (_, index) => addDays(TODAY, index));

  it("never oversells a night and keeps every edge case and E2E night as the plan says", () => {
    for (const today of days) {
      const seed = buildSeed(today);
      const { plan } = seed;
      const booked = bookedNights(seed);
      for (const [key, rooms] of booked) {
        const [roomTypeId, night] = key.split(" ") as [string, IsoDate];
        if (rooms > totalOn(seed, roomTypeId, night)) throw new Error(`oversold ${key} seeded on ${today}`);
      }
      const bookedNightsAnywhere = new Set([...booked.keys()].map((key) => key.split(" ")[1]));
      for (const stay of [...plan.lastRoom, ...plan.open]) {
        if (bookedNightsAnywhere.has(stay.checkIn)) throw new Error(`E2E night ${stay.checkIn} booked on ${today}`);
      }
      const full = leftOn(seed, plan.soldOut.building.checkIn);
      if (Object.values(full).some((left) => left !== 0)) throw new Error(`not sold out, seeded on ${today}`);
      if (leftOn(seed, plan.oneLeft.checkIn)["large-family-suite"] !== 1) {
        throw new Error(`no one-left night, seeded on ${today}`);
      }
      if (plan.leapStay) {
        for (const night of eachNight(plan.leapStay)) {
          const left = leftOn(seed, night);
          if (left["large-family-suite"] !== 2 || left["family-suite"] !== 1) {
            throw new Error(`leap stay night ${night} booked below the top tier, seeded on ${today}`);
          }
          if ([...plan.lastRoom, ...plan.open, plan.oneLeft].some((stay) => stay.checkIn === night)) {
            throw new Error(`E2E night on the leap stay seeded on ${today}`);
          }
        }
        if (plan.leapDay && leftOn(seed, plan.leapDay)["royal-family-suite"] !== 0) {
          throw new Error(`top tier open on 29 February, seeded on ${today}`);
        }
      }
    }
  });
});
