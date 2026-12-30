import { readFileSync } from "node:fs";
import type { TierKind } from "@gahyki/thehotel";
import type { PropertySearchHit, PropertySummary, RoomOffer } from "@gahyki/thehotel/search";
import { describe, expect, it } from "vitest";
import { placeOf, resultCard, tierSummaries, unavailableCards } from "./results";

const text = (en: string) => ({ en, ja: `${en} (ja)`, zhCN: `${en} (zh-CN)`, zhTW: `${en} (zh-TW)`, ko: `${en} (ko)` });

function offer(
  tier: { id: string; kind: TierKind; rank: number; name: string },
  totals: number[],
  left = 3,
): RoomOffer {
  return {
    roomTypeId: `room-${tier.id}-${totals.join("-")}`,
    code: `room_${tier.id}`,
    name: text(`${tier.name} room`),
    tier: { id: tier.id, kind: tier.kind, rank: tier.rank, code: tier.id, name: text(tier.name) },
    maxGuests: 4,
    availableRooms: left,
    scarce: left <= 2,
    ratePlans: totals.map((totalYen, index) => ({
      ratePlanId: `plan-${tier.id}-${index}`,
      code: index === 0 ? "flex" : "nonref",
      name: text("Plan"),
      refundable: index === 0,
      quote: { totalYen } as RoomOffer["ratePlans"][number]["quote"],
      policy: {} as RoomOffer["ratePlans"][number]["policy"],
    })),
  };
}

const doubleKing = { id: "dk", kind: "double_king" as const, rank: 0, name: "Double King" };
const suite = { id: "fs", kind: "suite" as const, rank: 1, name: "Family Suite" };
const twin = { id: "st", kind: "standard" as const, rank: 2, name: "Standard Twin" };

// As searchProperties: fromTotalYen is the cheapest plan of any offer.
function hit(
  offers: RoomOffer[],
  fromTotalYen = Math.min(...offers.flatMap((o) => o.ratePlans.map((p) => p.quote.totalYen))),
): PropertySearchHit {
  return {
    propertyId: "p1",
    slug: "araha-beach",
    name: text("Beachside"),
    tagline: text("Near the beach"),
    region: { code: "okinawa", name: text("Okinawa Island") },
    area: { code: "chatan", name: text("Chatan") },
    rating: { average: 9.6, count: 6, includesSamples: true },
    photo: null,
    fromTotalYen,
    offers,
  };
}

describe("result card", () => {
  it("shows TheHotel's lowest tax-inclusive total for the stay", () => {
    const card = resultCard(hit([offer(doubleKing, [120_000, 108_000]), offer(twin, [52_300, 47_070])]), "en");
    expect(card.totalYen).toBe(47_070);
    expect(resultCard(hit([offer(twin, [52_300])], 51_000), "en").totalYen).toBe(51_000);
  });

  it("orders tiers Double King first, whatever order the offers come in", () => {
    const card = resultCard(hit([offer(twin, [50_000]), offer(suite, [90_000]), offer(doubleKing, [120_000])]), "ja");
    expect(card.tiers.map((tier) => tier.kind)).toEqual(["double_king", "suite", "standard"]);
    expect(card.tiers[0]).toMatchObject({ name: "Double King (ja)", fromTotalYen: 120_000 });
  });

  it("gives each tier its own lowest total across its rooms and plans", () => {
    const tiers = tierSummaries([offer(suite, [95_000, 85_500]), offer(suite, [99_000, 80_000])], "en");
    expect(tiers).toEqual([{ kind: "suite", rank: 1, name: "Family Suite", fromTotalYen: 80_000, roomsLeft: null }]);
  });

  it("shows rooms left only from offers marked scarce", () => {
    const [top, lower] = tierSummaries([offer(doubleKing, [120_000], 1), offer(twin, [50_000], 3)], "en");
    expect(top?.roomsLeft).toBe(1);
    expect(lower?.roomsLeft).toBeNull();
    // Not scarce: no count, even with few rooms, because TheHotel decides what is scarce.
    const plenty = { ...offer(suite, [90_000], 2), scarce: false };
    expect(tierSummaries([plenty], "en")[0]?.roomsLeft).toBeNull();
  });

  it("calls a tier scarce only when every room type in it is", () => {
    expect(tierSummaries([offer(suite, [90_000], 1), offer(suite, [91_000], 5)], "en")[0]?.roomsLeft).toBeNull();
    expect(tierSummaries([offer(suite, [90_000], 1), offer(suite, [91_000], 2)], "en")[0]?.roomsLeft).toBe(3);
  });

  it("names the property and its place in the page's language", () => {
    expect(resultCard(hit([offer(twin, [50_000])]), "ko")).toMatchObject({
      name: "Beachside (ko)",
      tagline: "Near the beach (ko)",
      place: { area: "Chatan (ko)", region: "Okinawa Island (ko)" },
      rating: { average: 9.6, count: 6, includesSamples: true },
    });
    expect(placeOf({ code: "a", name: text("A") }, { code: "r", name: text("R") }, "zh-TW")).toEqual({
      area: "A (zh-TW)",
      region: "R (zh-TW)",
    });
  });

  it("lists the other properties as unavailable for the stay", () => {
    const { area, region } = hit([offer(twin, [50_000])]);
    const listed = [
      { slug: "araha-beach", name: text("Beachside"), area, region },
      { slug: "american-village", name: text("Village"), area, region },
    ] as PropertySummary[];
    const shown = [resultCard(hit([offer(twin, [50_000])]), "en")];
    expect(unavailableCards(listed, shown, "en")).toEqual([
      { slug: "american-village", name: "Village", place: { area: "Chatan", region: "Okinawa Island" } },
    ]);
  });

  // A property also drops out when no room is of the tier asked for or fits the party, with rooms still free.
  it("never calls those properties full, nor tells a party too big for its rooms to take fewer", () => {
    for (const locale of ["en", "zh-CN", "zh-TW", "ja", "ko"]) {
      const { results } = JSON.parse(readFileSync(`messages/${locale}/search.json`, "utf8"));
      expect(results.unavailableTitle, locale).not.toMatch(/full|sold out|满房|客滿|客满|満室|만실|매진/i);
      expect(results.none, locale).not.toMatch(/fewer rooms|减少房间|減少房間|줄이/);
    }
  });
});
