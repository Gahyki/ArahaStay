import { createHotelDeps, type HotelDeps, type IsoDate, type Stay } from "@gahyki/thehotel";
import { hotelLocalToInstant } from "@gahyki/thehotel/dates";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import { createTestClock } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { buildSeed } from "@/seed/build.ts";
import { SLUGS } from "@/seed/plan.ts";
import { writeSeed } from "@/seed/write.ts";
import { defaultPlanId, roomCards } from "./room-view";
import { staysT } from "./test-data";

// The view model over TheHotel's real answers for the demo seed, at 09:00 JST on a fixed day.
const TODAY = "2026-12-30" as IsoDate;
const seed = buildSeed(TODAY);
const { plan } = seed;
const couple = { adults: 2, children: 0, rooms: 1 };

describeDb("room cards over the demo seed", (database) => {
  let deps: HotelDeps;
  const now = hotelLocalToInstant(TODAY, "09:00");
  const detailAndCards = async (slug: string, stay: Stay, locale: "en" | "ja" = "en") => {
    const detail = await getPropertyDetail(deps, { slug }, { stay, occupancy: couple });
    return { detail, cards: roomCards(detail, { locale, t: staysT(locale), now, occupancy: couple }) };
  };
  const cards = async (slug: string, stay: Stay, locale: "en" | "ja" = "en") =>
    (await detailAndCards(slug, stay, locale)).cards;

  beforeAll(async () => {
    await writeSeed(database().db, seed);
    deps = createHotelDeps({ db: database().db, clock: createTestClock(now) });
  });

  it("puts Double King first at every property and labels it", async () => {
    for (const slug of Object.values(SLUGS)) {
      const [first, ...rest] = await cards(slug, plan.open[0] as Stay, "ja");
      expect(first).toMatchObject({ name: "ダブルキング", tier: { top: true, badge: "ダブルキング・最上級" } });
      expect(rest.every((card) => !card.tier.top)).toBe(true);
    }
  });

  it("says 'Only 1 left' on the one-left night, and only on Double King", async () => {
    const list = await cards(SLUGS.arahaBeach, plan.oneLeft);
    const doubleKing = list[0];
    expect(doubleKing?.availability).toMatchObject({ kind: "open", scarcity: "Only 1 left" });
    for (const card of list.slice(1)) {
      if (card.availability.kind === "open" && card.availability.scarcity) {
        expect(card.availability.scarcity).toMatch(/^Only [12] left$/);
      }
    }
  });

  it("shows every room of the property sold out tonight as sold out, with nothing to select", async () => {
    const list = await cards(SLUGS.americanVillage, plan.soldOut.americanVillage);
    expect(list.map((card) => card.availability.kind)).toEqual(["sold_out", "sold_out", "sold_out"]);
    expect(defaultPlanId(list)).toBeNull();
  });

  it("keeps the other tiers open across 29 February when Double King is sold out on it", async () => {
    const list = await cards(SLUGS.arahaBeach, plan.leapStay as Stay);
    expect(list.map((card) => card.availability.kind)).toEqual(["sold_out", "open", "open", "open"]);
  });

  it("gives each rate plan a tax-inclusive total and a JST deadline from the seeded policy", async () => {
    const { detail, cards: list } = await detailAndCards(SLUGS.arahaBeach, plan.open[0] as Stay);
    const [doubleKing] = list;
    if (doubleKing?.availability.kind !== "open") throw new Error("Double King should be open");
    const [nonref, flex] = doubleKing.availability.ratePlans;
    expect(nonref).toMatchObject({ refundable: false, cancellation: "No refund if you cancel" });
    expect(flex?.refundable).toBe(true);
    expect(flex?.cancellation).toMatch(/^Free cancellation until \w{3}, \w{3} \d{1,2}, \d{4}, 15:00 JST$/);
    expect(flex?.totalYen).toBeGreaterThan(nonref?.totalYen ?? 0);

    // Every price is TheHotel's total with fees and tax, never an amount before tax.
    const quotes = new Map(detail.offers?.flatMap((offer) => offer.ratePlans.map((p) => [p.ratePlanId, p.quote])));
    const shown = list.flatMap((card) => (card.availability.kind === "open" ? card.availability.ratePlans : []));
    expect(shown.length).toBeGreaterThan(0);
    for (const ratePlan of shown) {
      const quote = quotes.get(ratePlan.id);
      expect(quote?.taxYen).toBeGreaterThan(0);
      expect(ratePlan.totalYen).toBe(quote?.totalYen);
      expect(ratePlan.totalYen).toBeGreaterThan(quote?.taxableYen ?? Number.POSITIVE_INFINITY);
    }
  });
});
