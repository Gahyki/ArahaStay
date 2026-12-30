import { existsSync } from "node:fs";
import { DEFAULT_SETTINGS, type IsoDate, type Stay } from "@gahyki/thehotel";
import { addDays, assertBookableStay, eachNight, hotelLocalToInstant } from "@gahyki/thehotel/dates";
import { describe, expect, it } from "vitest";
import { buildSeed, type SeedData } from "./build.ts";
import { LAST_ROOM_LANES, OPEN_LANES, SLUGS, seedPlan, seedToday } from "./plan.ts";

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

function localizedTexts(value: unknown): Record<string, string>[] {
  if (Array.isArray(value)) return value.flatMap(localizedTexts);
  if (value === null || typeof value !== "object") return [];
  if ("zhTW" in value) return [value as Record<string, string>];
  return Object.values(value).flatMap(localizedTexts);
}

describe("seedPlan", () => {
  const plan = seedPlan(TODAY);

  it("targets the next 29 February inside the horizon and sells rooms for every stay that can start in it", () => {
    expect(plan.leapDay).toBe("2028-02-29");
    expect(plan.leapStay).toEqual({ checkIn: "2028-02-27", checkOut: "2028-03-01" });
    expect(plan.soldOut).toEqual({
      arahaBeachDoubleKing: { checkIn: "2028-02-29", checkOut: "2028-03-01" },
      americanVillage: { checkIn: TODAY, checkOut: "2026-12-31" },
    });
    expect(plan.inventoryEnd).toBe(
      addDays(TODAY, DEFAULT_SETTINGS.bookingHorizonDays + DEFAULT_SETTINGS.maxStayNights),
    );
  });

  it("gives the E2E tests distinct one-night stays that are bookable today", () => {
    const now = hotelLocalToInstant(TODAY, "09:00");
    const e2e = [plan.oneLeft, ...plan.lastRoom, ...plan.open];
    expect(plan.lastRoom).toHaveLength(LAST_ROOM_LANES);
    expect(plan.open).toHaveLength(OPEN_LANES);
    expect(new Set(e2e.map((stay) => stay.checkIn)).size).toBe(e2e.length);
    for (const stay of [...e2e, plan.leapStay as Stay]) {
      expect(() => assertBookableStay(stay, { now, settings: DEFAULT_SETTINGS })).not.toThrow();
    }
    for (const stay of e2e) expect(eachNight(stay)).toHaveLength(1);
  });

  it("drops the leap-year stays once the next 29 February is beyond the horizon", () => {
    expect(seedPlan(day("2028-03-01"))).toMatchObject({ leapDay: null, leapStay: null });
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

  it("is the same data every time for the same today", () => {
    expect(buildSeed(TODAY)).toEqual(seed);
    expect(JSON.stringify(buildSeed(TODAY))).toBe(JSON.stringify(seed));
  });

  it("has three properties with different tier ladders, each topped by Double King with two plans per room", () => {
    const ladders = seed.properties.map((fixture) => fixture.tiers.map((tier) => tier.code).join(" > "));
    expect(ladders).toEqual([
      "double_king > family_suite > deluxe_twin > standard_twin",
      "double_king > junior_suite > superior_double",
      "double_king > deluxe_double > standard_twin",
    ]);
    expect(seed.properties.map((fixture) => [fixture.property.slug, fixture.area.code])).toEqual([
      [SLUGS.arahaBeach, "chatan"],
      [SLUGS.americanVillage, "chatan"],
      [SLUGS.miyakojima, "miyakojima"],
    ]);
    for (const fixture of seed.properties) {
      for (const room of fixture.roomTypes) {
        const plans = fixture.ratePlans.filter((plan) => plan.roomTypeId === room.id).map((plan) => plan.refundable);
        expect(plans).toEqual([true, false]);
      }
    }
  });

  it("names everything in all five languages", () => {
    const texts = localizedTexts(seed);
    expect(texts.length).toBeGreaterThan(100);
    for (const text of texts) {
      expect(Object.keys(text).sort()).toEqual(["en", "ja", "ko", "zhCN", "zhTW"]);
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

  it("uses the site's photos and example.com guests", () => {
    for (const photo of seed.content.flatMap((content) => content.photos ?? [])) {
      expect(existsSync(`public${photo.src}`)).toBe(true);
    }
    for (const booking of seed.bookings) expect(booking.guest.email).toMatch(/^[a-z.]+@example\.com$/);
  });

  it("books out American Village tonight and Araha Beach's Double King on 29 February", () => {
    const booked = bookedNights(seed);
    const village = seed.properties.find((fixture) => fixture.property.slug === SLUGS.americanVillage);
    for (const room of village?.roomTypes ?? []) {
      expect(booked.get(`${room.id} ${TODAY}`)).toBe(totalOn(seed, room.id, TODAY));
    }
    const araha = seed.properties.find((fixture) => fixture.property.slug === SLUGS.arahaBeach);
    for (const room of araha?.roomTypes ?? []) {
      const full = booked.get(`${room.id} 2028-02-29`) === totalOn(seed, room.id, day("2028-02-29"));
      expect(full).toBe(room.tierKind === "double_king");
    }
  });
});

describe("buildSeed on any day", () => {
  const days = Array.from({ length: 2 * 366 + 90 }, (_, index) => addDays(TODAY, index));

  it("never oversells a night and keeps the E2E nights free of seeded bookings", () => {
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
      if (plan.leapStay) {
        for (const night of eachNight(plan.leapStay)) {
          if ([...plan.lastRoom, ...plan.open, plan.oneLeft].some((stay) => stay.checkIn === night)) {
            throw new Error(`E2E night on the leap stay seeded on ${today}`);
          }
        }
      }
    }
  });
});
