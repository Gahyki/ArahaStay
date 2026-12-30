import { createHotelDeps, type HotelDeps, type IsoDate, type Stay } from "@gahyki/thehotel";
import { hotelLocalToInstant } from "@gahyki/thehotel/dates";
import { getPropertyDetail, listProperties, searchProperties } from "@gahyki/thehotel/search";
import { createTestClock, findInventoryDrift } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { buildSeed } from "./build.ts";
import { SLUGS } from "./plan.ts";
import { writeSeed } from "./write.ts";

const TODAY = "2026-12-30" as IsoDate;
const seed = buildSeed(TODAY);
const { plan } = seed;
const couple = { adults: 2, children: 0, rooms: 1 };

describeDb("the demo seed", (database) => {
  let deps: HotelDeps;
  const offers = async (slug: string, stay: Stay) =>
    (await getPropertyDetail(deps, { slug }, { stay, occupancy: couple })).offers ?? [];
  const doubleKing = async (slug: string, stay: Stay) =>
    (await offers(slug, stay)).find((offer) => offer.tier.kind === "double_king");

  beforeAll(async () => {
    await writeSeed(database().db, seed);
    deps = createHotelDeps({ db: database().db, clock: createTestClock(hotelLocalToInstant(TODAY, "09:00")) });
  });

  it("refuses a database that already has properties, and leaves no inventory drift", async () => {
    await expect(writeSeed(database().db, seed)).rejects.toThrow(/already has properties/);
    expect(await findInventoryDrift(database().db)).toEqual([]);
  });

  it("sells out American Village tonight and keeps rooms tonight elsewhere", async () => {
    const { hits } = await searchProperties(deps, { stay: plan.soldOut.americanVillage, occupancy: couple });
    expect(hits.map((hit) => hit.slug).sort()).toEqual([SLUGS.arahaBeach, SLUGS.miyakojima]);
  });

  it("sells out Araha Beach's Double King on 29 February 2028 and keeps its other tiers open across it", async () => {
    expect(plan.leapStay).toEqual({ checkIn: "2028-02-27", checkOut: "2028-03-01" });
    const stay = plan.leapStay as Stay;
    expect((await offers(SLUGS.arahaBeach, stay)).map((offer) => offer.tier.code)).toEqual([
      "family_suite",
      "deluxe_twin",
      "standard_twin",
    ]);
    expect(await doubleKing(SLUGS.arahaBeach, plan.soldOut.arahaBeachDoubleKing as Stay)).toBeUndefined();
    const { hits } = await searchProperties(deps, { stay, occupancy: couple });
    expect(hits).toHaveLength(3);
  });

  it("leaves one Araha Beach Double King on the one-left night and on each last-room night", async () => {
    for (const stay of [plan.oneLeft, ...plan.lastRoom]) {
      expect(await doubleKing(SLUGS.arahaBeach, stay)).toMatchObject({ availableRooms: 1, scarce: true });
    }
  });

  it("has every room free at every property on the open nights", async () => {
    for (const stay of [plan.open[0], plan.open.at(-1)] as Stay[]) {
      const { hits } = await searchProperties(deps, { stay, occupancy: couple });
      const offered = hits.flatMap((hit) => hit.offers);
      expect(offered).toHaveLength(10);
      for (const offer of offered) expect(offer.availableRooms).toBe(offer.tier.kind === "double_king" ? 2 : 3);
    }
  });

  it("rates the properties from sample reviews", async () => {
    const { rating, properties } = await listProperties(deps);
    expect(rating).toEqual({ average: 9.5, count: 15, includesSamples: true });
    expect(Object.fromEntries(properties.map((property) => [property.slug, property.rating?.count]))).toEqual({
      [SLUGS.arahaBeach]: 6,
      [SLUGS.americanVillage]: 5,
      [SLUGS.miyakojima]: 4,
    });
  });
});
