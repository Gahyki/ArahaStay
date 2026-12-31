import { describe, expect, it } from "vitest";
import {
  bedItems,
  defaultPlanId,
  noRoomReason,
  type RoomCardContext,
  roomCards,
  scarcityText,
  selectablePlans,
} from "./room-view";
import { offer, ratePlan, roomType, staysT, text, tier } from "./test-data";

const t = staysT("en");
const couple = { adults: 2, children: 0, rooms: 1 };
const context: RoomCardContext = {
  locale: "en",
  t,
  now: new Date("2027-01-01T00:00:00Z"),
  occupancy: couple,
};

describe("tier order", () => {
  it("puts the top tier first and goes down the ladder, whatever order TheHotel lists them in", () => {
    const standard = roomType("standard");
    const doubleKing = roomType("royal", { maxGuests: 5 });
    const suite = roomType("suite");
    const deluxe = roomType("deluxe");
    const cards = roomCards(
      {
        slug: "test-stay",
        roomTypes: [standard, suite, doubleKing, deluxe],
        offers: [standard, suite, doubleKing, deluxe].map((r) => offer(r)),
      },
      context,
    );
    expect(cards.map((card) => card.name)).toEqual([
      "Royal Family Suite",
      "Family Suite",
      "Deluxe Twin",
      "Standard Twin",
    ]);
  });

  it("orders room types of one tier by code", () => {
    const b = roomType("suite", { code: "b_suite", name: text("B Suite") });
    const a = roomType("suite", { code: "a_suite", name: text("A Suite") });
    expect(roomCards({ slug: "test-stay", roomTypes: [b, a], offers: null }, context).map((card) => card.name)).toEqual(
      ["A Suite", "B Suite"],
    );
  });

  it("labels every room with its tier's own name, the top one as the top tier, never with a class", () => {
    const cards = roomCards(
      { slug: "test-stay", roomTypes: [roomType("suite"), roomType("royal")], offers: null },
      context,
    );
    expect(cards.map((card) => card.tier)).toEqual([
      { top: true, badge: "Royal Family Suite · Top tier" },
      { top: false, badge: "Family Suite" },
    ]);
    const ja = roomCards(
      { slug: "test-stay", roomTypes: [roomType("royal")], offers: null },
      { ...context, locale: "ja", t: staysT("ja") },
    );
    expect(ja[0]?.tier.badge).toBe("ロイヤルファミリースイート・最上級");
    expect(ja[0]?.name).toBe("ロイヤルファミリースイート");
  });

  it("takes the top from the rank, whatever class the property gives its top tier", () => {
    const top = roomType("deluxe", { tier: { ...tier("deluxe"), rank: 0 } });
    expect(roomCards({ slug: "test-stay", roomTypes: [top], offers: null }, context)[0]?.tier).toEqual({
      top: true,
      badge: "Deluxe Twin · Top tier",
    });
  });
});

describe("beds and size", () => {
  it("lists each bed kind with its count, largest first, and skips the ones the room has none of", () => {
    expect(bedItems({ king: 2, queen: 0, double: 0, single: 0, sofa: 1 }, t)).toEqual(["2 king beds", "1 sofa bed"]);
    expect(bedItems({ king: 1, queen: 1, double: 1, single: 2, sofa: 0 }, t)).toEqual([
      "1 king bed",
      "1 queen bed",
      "1 double bed",
      "2 single beds",
    ]);
    expect(bedItems({ king: 2, queen: 0, double: 0, single: 0, sofa: 1 }, staysT("ja"))).toEqual([
      "キングベッド2台",
      "ソファベッド1台",
    ]);
  });

  it("gives a listing sold as either of two units a bed line true of both", () => {
    const large = roomType("suite", {
      code: "large-family-suite",
      beds: { king: 0, queen: 0, double: 4, single: 0, sofa: 0 },
    });
    const line = (slug: string, locale: "en" | "ja" = "en") =>
      roomCards({ slug, roomTypes: [large], offers: null }, { ...context, locale, t: staysT(locale) })[0]?.beds;
    expect(line("araha-stay")).toEqual(["4 double or semi-double beds"]);
    expect(line("araha-stay", "ja")).toEqual(["ダブルまたはセミダブルベッド4台"]);
    // Another building's room of that code keeps its own bed mix.
    expect(line("test-stay")).toEqual(["4 double beds"]);
  });

  it("states how many the room sleeps, and no size, which the building does not publish", () => {
    const [card] = roomCards(
      { slug: "test-stay", roomTypes: [roomType("royal", { sizeSqm: 82, maxGuests: 5 })], offers: null },
      context,
    );
    expect(card).toMatchObject({ sleeps: "Up to 5 guests" });
    expect(JSON.stringify(card)).not.toMatch(/82|m²/);
    const [single] = roomCards(
      { slug: "test-stay", roomTypes: [roomType("standard", { maxGuests: 1 })], offers: null },
      context,
    );
    expect(single?.sleeps).toBe("Up to 1 guest");
  });

  it("keeps every amenity with its icon and translated name", () => {
    const room = roomType("royal", {
      amenities: [{ code: "kitchen", icon: "kitchen", name: text("Full kitchen", "フルキッチン") }],
    });
    const [card] = roomCards(
      { slug: "test-stay", roomTypes: [room], offers: null },
      { ...context, locale: "ja", t: staysT("ja") },
    );
    expect(card?.amenities).toEqual([{ code: "kitchen", icon: "kitchen", name: "フルキッチン" }]);
  });
});

describe("scarcity", () => {
  const room = roomType("royal");

  it("says 'Only N left' when TheHotel marks the offer scarce", () => {
    expect(scarcityText(offer(room, { availableRooms: 1, scarce: true }), t)).toBe("Only 1 left");
    expect(scarcityText(offer(room, { availableRooms: 2, scarce: true }), t)).toBe("Only 2 left");
  });

  it("says nothing when the offer is not scarce", () => {
    expect(scarcityText(offer(room, { availableRooms: 1, scarce: false }), t)).toBeNull();
  });

  it("puts it on the open room's card", () => {
    const [card] = roomCards(
      { slug: "test-stay", roomTypes: [room], offers: [offer(room, { availableRooms: 1, scarce: true })] },
      context,
    );
    expect(card?.availability).toMatchObject({ kind: "open", scarcity: "Only 1 left" });
  });
});

describe("availability", () => {
  it("shows a room type missing from the offers as sold out for those dates", () => {
    const open = roomType("royal", { maxGuests: 5 });
    const gone = roomType("suite", { maxGuests: 4 });
    const cards = roomCards({ slug: "test-stay", roomTypes: [open, gone], offers: [offer(open)] }, context);
    expect(cards.map((card) => card.availability.kind)).toEqual(["open", "sold_out"]);
  });

  it("says a missing room is too small, not sold out, when the guests do not fit", () => {
    const room = roomType("standard", { maxGuests: 2 });
    const [card] = roomCards(
      { slug: "test-stay", roomTypes: [room], offers: [] },
      { ...context, occupancy: { ...couple, adults: 3 } },
    );
    expect(card?.availability).toEqual({ kind: "too_small", text: "Not enough beds for 3 guests" });
    const [twoRooms] = roomCards(
      { slug: "test-stay", roomTypes: [room], offers: [] },
      { ...context, occupancy: { adults: 3, children: 0, rooms: 2 } },
    );
    expect(twoRooms?.availability.kind).toBe("sold_out");
    // Exactly full is a fit, so a missing room that sleeps the whole party is sold out.
    const [full] = roomCards({ slug: "test-stay", roomTypes: [room], offers: [] }, context);
    expect(full?.availability.kind).toBe("sold_out");
  });

  it("says why nothing is on sale: sold out, or no room sleeps the party", () => {
    const big = roomType("royal", { maxGuests: 5 });
    const small = roomType("suite", { maxGuests: 2 });
    const reason = (offers: ReturnType<typeof offer>[] | null, adults: number, occupancy = true) =>
      noRoomReason(
        roomCards(
          { slug: "test-stay", roomTypes: [big, small], offers },
          { ...context, occupancy: occupancy ? { ...couple, adults } : null },
        ),
      );
    expect(reason([offer(big)], 2)).toBeNull();
    expect(reason([], 2)).toBe("sold_out");
    // The top tier would sleep 4 but is sold out, so other dates can help.
    expect(reason([], 4)).toBe("sold_out");
    expect(reason([], 6)).toBe("too_small");
    expect(reason(null, 2, false)).toBeNull();
    expect(noRoomReason([])).toBeNull();
  });

  describe("fewer rooms free than asked for", () => {
    const royal = roomType("royal", { maxGuests: 15 });
    const large = roomType("suite", { maxGuests: 8 });
    const cardsFor = (guests: number, rooms: number, units: [string, { available: number; total: number }][]) =>
      roomCards(
        { slug: "test-stay", roomTypes: [royal, large], offers: [] },
        {
          ...context,
          occupancy: { adults: guests, children: 0, rooms },
          units: new Map(units),
          roomsHref: (count) => `/stays/test-stay?rooms=${count}#rooms`,
        },
      );

    it("says a one-unit room is one room, not sold out, and offers it as one room", () => {
      const cards = cardsFor(6, 2, [
        [royal.id, { available: 1, total: 1 }],
        [large.id, { available: 1, total: 2 }],
      ]);
      expect(cards.map((card) => card.availability)).toEqual([
        {
          kind: "fewer",
          text: "There's only one room of this kind",
          action: { label: "Show prices for 1 room", href: "/stays/test-stay?rooms=1#rooms" },
          fitsWhenFree: true,
        },
        {
          kind: "fewer",
          text: "Only one room of this kind free for these dates",
          action: { label: "Show prices for 1 room", href: "/stays/test-stay?rooms=1#rooms" },
          fitsWhenFree: true,
        },
      ]);
      expect(noRoomReason(cards)).toBe("fewer");
    });

    it("offers two of three asked for", () => {
      const [, card] = cardsFor(6, 3, [
        [royal.id, { available: 1, total: 1 }],
        [large.id, { available: 2, total: 2 }],
      ]);
      expect(card?.availability).toEqual({
        kind: "fewer",
        text: "There are only 2 rooms of this kind",
        action: { label: "Show prices for 2 rooms", href: "/stays/test-stay?rooms=2#rooms" },
        fitsWhenFree: true,
      });
    });

    it("offers nothing when that many do not sleep the party, and never says other dates would help", () => {
      // 16 guests: the Royal Family Suite sleeps 15, and the other is full.
      const cards = cardsFor(16, 2, [
        [royal.id, { available: 1, total: 1 }],
        [large.id, { available: 0, total: 2 }],
      ]);
      expect(cards.map((card) => card.availability)).toEqual([
        { kind: "fewer", text: "There's only one room of this kind", action: null, fitsWhenFree: false },
        { kind: "sold_out", fitsWhenFree: true },
      ]);
      expect(noRoomReason(cards)).toBe("sold_out");
      const alone = cardsFor(16, 2, [[royal.id, { available: 1, total: 1 }]]).slice(0, 1);
      expect(noRoomReason(alone)).toBe("too_small");
    });

    it("says other dates can help when the party fits all the rooms of a kind and some are taken", () => {
      // 16 guests in two rooms: one Large Family Suite is booked, and both would sleep them.
      const cards = cardsFor(16, 2, [
        [royal.id, { available: 1, total: 1 }],
        [large.id, { available: 1, total: 2 }],
      ]);
      expect(cards.map((card) => card.availability)).toEqual([
        { kind: "fewer", text: "There's only one room of this kind", action: null, fitsWhenFree: false },
        { kind: "fewer", text: "Only one room of this kind free for these dates", action: null, fitsWhenFree: true },
      ]);
      expect(noRoomReason(cards)).toBe("sold_out");
    });

    it("says no room sleeps the party when even all the rooms of each kind would not, whatever is taken", () => {
      // 20 guests in three rooms: both Large Family Suites sleep 16, and the Royal Family Suite, one room, 15.
      expect(
        noRoomReason(
          cardsFor(20, 3, [
            [royal.id, { available: 1, total: 1 }],
            [large.id, { available: 1, total: 2 }],
          ]),
        ),
      ).toBe("too_small");
      // 17 in two rooms on a night the Royal Family Suite is booked: free, it would still be one room for 15.
      const booked = cardsFor(17, 2, [[royal.id, { available: 0, total: 1 }]]);
      expect(booked.map((card) => card.availability)).toEqual([
        { kind: "sold_out", fitsWhenFree: false },
        { kind: "too_small", text: "Not enough beds for 17 guests" },
      ]);
      expect(noRoomReason(booked)).toBe("too_small");
    });

    it("is sold out when none is free, or as many as asked for are and TheHotel still offered none", () => {
      const cards = cardsFor(6, 2, [
        [royal.id, { available: 0, total: 1 }],
        [large.id, { available: 2, total: 2 }],
      ]);
      expect(cards.map((card) => card.availability.kind)).toEqual(["sold_out", "sold_out"]);
      expect(noRoomReason(cards)).toBe("sold_out");
    });
  });

  it("asks for dates when no stay was given", () => {
    const [card] = roomCards(
      { slug: "test-stay", roomTypes: [roomType("royal")], offers: null },
      { ...context, occupancy: null },
    );
    expect(card?.availability).toEqual({ kind: "no_dates" });
  });

  it("lists every rate plan of an open room in TheHotel's order", () => {
    const room = roomType("royal");
    const plans = [ratePlan(false, 74_580), ratePlan(true, 82_500)];
    const [card] = roomCards(
      { slug: "test-stay", roomTypes: [room], offers: [offer(room, { ratePlans: plans })] },
      context,
    );
    expect(card?.availability.kind === "open" && card.availability.ratePlans.map((plan) => plan.total)).toEqual([
      74_580, 82_500,
    ]);
  });
});

describe("the selection", () => {
  const doubleKing = roomType("royal", { maxGuests: 5 });
  const suite = roomType("suite", { maxGuests: 4 });

  it("starts on the best open room's refundable plan", () => {
    const flex = ratePlan(true, 82_500);
    const cards = roomCards(
      {
        slug: "test-stay",
        roomTypes: [suite, doubleKing],
        offers: [offer(doubleKing, { ratePlans: [ratePlan(false, 74_580), flex] }), offer(suite)],
      },
      context,
    );
    expect(defaultPlanId(cards)).toBe(flex.ratePlanId);
  });

  it("skips sold-out rooms and takes the first plan when none is refundable", () => {
    const nonref = ratePlan(false, 60_000);
    const cards = roomCards(
      { slug: "test-stay", roomTypes: [doubleKing, suite], offers: [offer(suite, { ratePlans: [nonref] })] },
      context,
    );
    expect(defaultPlanId(cards)).toBe(nonref.ratePlanId);
  });

  it("has nothing to select when every room is gone or no dates are chosen", () => {
    expect(defaultPlanId(roomCards({ slug: "test-stay", roomTypes: [doubleKing], offers: [] }, context))).toBeNull();
    expect(
      defaultPlanId(
        roomCards({ slug: "test-stay", roomTypes: [doubleKing], offers: null }, { ...context, occupancy: null }),
      ),
    ).toBeNull();
  });

  it("offers every open plan with its room, plan name and total", () => {
    const plan = ratePlan(true, 82_500);
    const cards = roomCards(
      { slug: "test-stay", roomTypes: [doubleKing, suite], offers: [offer(doubleKing, { ratePlans: [plan] })] },
      context,
    );
    expect(selectablePlans(cards)).toEqual([
      { id: plan.ratePlanId, room: "Royal Family Suite", plan: "Flexible", total: 82_500, currency: "JPY" },
    ]);
  });
});
