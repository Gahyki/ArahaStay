import { createHotelDeps, type HotelDeps, type IsoDate, type Stay } from "@gahyki/thehotel";
import { addDays, localToInstant } from "@gahyki/thehotel/dates";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import { createTestClock } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { SITE_TIME_ZONE } from "@/i18n/hotel";
import { formatZonedDateTime } from "@/lib/hotel-time";
import { buildSeed } from "@/seed/build.ts";
import { SLUGS } from "@/seed/plan.ts";
import { SITE_PRICES, seasonOf } from "@/seed/rates.ts";
import { writeSeed } from "@/seed/write.ts";
import { SITE_SETTINGS } from "@/server/settings";
import { defaultPlanId, roomCards } from "./room-view";
import { staysT } from "./test-data";

// The view model over TheHotel's real answers for the demo seed, at 09:00 in Tokyo on a fixed day.
const TODAY = "2026-12-30" as IsoDate;
const seed = buildSeed(TODAY);
const { plan } = seed;
const couple = { adults: 2, children: 0, rooms: 1 };

describeDb("room cards over the demo seed", (database) => {
  let deps: HotelDeps;
  const now = localToInstant(TODAY, "09:00", SITE_TIME_ZONE);
  const detailAndCards = async (slug: string, stay: Stay, locale: "en" | "ja" = "en") => {
    const detail = await getPropertyDetail(deps, { slug }, { stay, occupancy: couple });
    return { detail, cards: roomCards(detail, { locale, t: staysT(locale), now, occupancy: couple }) };
  };
  const cards = async (slug: string, stay: Stay, locale: "en" | "ja" = "en") =>
    (await detailAndCards(slug, stay, locale)).cards;

  beforeAll(async () => {
    await writeSeed(database().db, seed);
    deps = createHotelDeps({ db: database().db, clock: createTestClock(now), settings: SITE_SETTINGS });
  });

  it("puts the building's top tier first, by its own name, and labels it", async () => {
    const [first, ...rest] = await cards(SLUGS.arahaStay, plan.open[0] as Stay, "ja");
    expect(first).toMatchObject({
      name: "ロイヤルファミリースイート",
      tier: { top: true, badge: "ロイヤルファミリースイート・最上級" },
    });
    expect(rest.map((card) => [card.name, card.tier])).toEqual([
      ["ラージファミリースイート", { top: false, badge: "ラージファミリースイート" }],
      ["ファミリースイート", { top: false, badge: "ファミリースイート" }],
    ]);
  });

  it("says 'Only 1 left' only where a unit was taken: the Large Family Suite on the one-left night, never a one-unit listing", async () => {
    const scarcity = (list: Awaited<ReturnType<typeof cards>>) =>
      list.map((card) => (card.availability.kind === "open" ? card.availability.scarcity : card.availability.kind));
    expect(scarcity(await cards(SLUGS.arahaStay, plan.oneLeft))).toEqual([null, "Only 1 left", null]);
    expect(scarcity(await cards(SLUGS.arahaStay, plan.open[0] as Stay))).toEqual([null, null, null]);
  });

  it("shows every room sold out on the fully booked night, with nothing to select", async () => {
    const list = await cards(SLUGS.arahaStay, plan.soldOut.building);
    expect(list.map((card) => card.availability.kind)).toEqual(["sold_out", "sold_out", "sold_out"]);
    expect(defaultPlanId(list)).toBeNull();
  });

  it("keeps the other tiers open across 29 February when the top tier is booked on it", async () => {
    const list = await cards(SLUGS.arahaStay, plan.leapStay as Stay);
    expect(list.map((card) => card.availability.kind)).toEqual(["sold_out", "open", "open"]);
  });

  it("gives the one rate plan the building's own price and a free deadline at 00:00 in Japan on the 14th day before check-in", async () => {
    const stay = plan.open[0] as Stay;
    const { detail, cards: list } = await detailAndCards(SLUGS.arahaStay, stay);
    const [top] = list;
    if (top?.availability.kind !== "open") throw new Error("the top tier should be open");
    const [standard, ...others] = top.availability.ratePlans;
    expect(others).toEqual([]);
    expect(standard?.refundable).toBe(true);
    const deadline = localToInstant(addDays(stay.checkIn, -14), "00:00", SITE_TIME_ZONE);
    expect(deadline.toISOString()).toBe(`${addDays(stay.checkIn, -15)}T15:00:00.000Z`);
    expect(standard?.cancellation).toMatch(/^Free cancellation until \w{3}, \w{3} \d+, \d{4}, 12:00 AM JST$/);
    expect(standard?.cancellation).toBe(
      `Free cancellation until ${formatZonedDateTime(deadline, SITE_TIME_ZONE, "en")}`,
    );

    // Every price is TheHotel's total, the consumption tax in it: one night at the building's own price.
    const quotes = new Map(detail.offers?.flatMap((offer) => offer.ratePlans.map((p) => [p.ratePlanId, p.quote])));
    const shown = list.flatMap((card) => (card.availability.kind === "open" ? card.availability.ratePlans : []));
    expect(shown).toHaveLength(3);
    for (const ratePlan of shown) {
      const quote = quotes.get(ratePlan.id);
      expect(quote).toMatchObject({ currency: "JPY", taxIncluded: true });
      expect(quote?.taxAmount).toBeGreaterThan(0);
      expect(ratePlan).toMatchObject({ total: quote?.total, currency: "JPY", perNight: quote?.total });
    }
    expect(shown.map((ratePlan) => ratePlan.total)).toEqual(
      (["royal-family-suite", "large-family-suite", "family-suite"] as const).map(
        (code) => SITE_PRICES[code][seasonOf(stay.checkIn)],
      ),
    );
  });
});
