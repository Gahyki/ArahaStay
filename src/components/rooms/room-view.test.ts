import { describe, expect, it } from "vitest";
import {
  bedsText,
  defaultPlanId,
  noRoomReason,
  type RoomCardContext,
  roomCards,
  scarcityText,
  selectablePlans,
} from "./room-view";
import { offer, ratePlan, roomType, staysT, text } from "./test-data";

const t = staysT("en");
const couple = { adults: 2, children: 0, rooms: 1 };
const context: RoomCardContext = {
  locale: "en",
  t,
  now: new Date("2027-01-01T00:00:00Z"),
  occupancy: couple,
};

describe("tier order", () => {
  it("puts Double King first and goes down the ladder, whatever order TheHotel lists them in", () => {
    const standard = roomType("standard");
    const doubleKing = roomType("double_king", { maxGuests: 5 });
    const suite = roomType("suite");
    const deluxe = roomType("deluxe");
    const cards = roomCards(
      {
        roomTypes: [standard, suite, doubleKing, deluxe],
        offers: [standard, suite, doubleKing, deluxe].map((r) => offer(r)),
      },
      context,
    );
    expect(cards.map((card) => card.name)).toEqual(["Double King", "Family Suite", "Deluxe Twin", "Standard Twin"]);
  });

  it("orders room types of one tier by code", () => {
    const b = roomType("suite", { code: "b_suite", name: text("B Suite") });
    const a = roomType("suite", { code: "a_suite", name: text("A Suite") });
    expect(roomCards({ roomTypes: [b, a], offers: null }, context).map((card) => card.name)).toEqual([
      "A Suite",
      "B Suite",
    ]);
  });

  it("labels the top tier Double King and the others by their tier class", () => {
    const cards = roomCards({ roomTypes: [roomType("suite"), roomType("double_king")], offers: null }, context);
    expect(cards.map((card) => card.tier)).toEqual([
      { top: true, badge: "Double King · Top tier", name: null },
      { top: false, badge: "Suite", name: null },
    ]);
    const ja = roomCards(
      { roomTypes: [roomType("double_king")], offers: null },
      { ...context, locale: "ja", t: staysT("ja") },
    );
    expect(ja[0]?.tier.badge).toBe("ダブルキング・最上級");
    expect(ja[0]?.name).toBe("ダブルキング");
  });

  it("names the tier above the room only when the room's own name does not already say it", () => {
    const room = roomType("double_king", { name: text("Ocean Penthouse") });
    expect(roomCards({ roomTypes: [room], offers: null }, context)[0]?.tier.name).toBe("Double King");
  });
});

describe("beds and size", () => {
  it("lists each bed kind with its count, largest first, and skips the ones the room has none of", () => {
    expect(bedsText({ king: 2, queen: 0, double: 0, single: 0, sofa: 1 }, t)).toBe("2 king beds · 1 sofa bed");
    expect(bedsText({ king: 1, queen: 1, double: 1, single: 2, sofa: 0 }, t)).toBe(
      "1 king bed · 1 queen bed · 1 double bed · 2 single beds",
    );
    expect(bedsText({ king: 2, queen: 0, double: 0, single: 0, sofa: 1 }, staysT("ja"))).toBe(
      "キングベッド2台 · ソファベッド1台",
    );
  });

  it("states size in square metres and how many the room sleeps", () => {
    const [card] = roomCards(
      { roomTypes: [roomType("double_king", { sizeSqm: 82, maxGuests: 5 })], offers: null },
      context,
    );
    expect(card).toMatchObject({ size: "82 m²", sleeps: "Up to 5 guests" });
    const [single] = roomCards({ roomTypes: [roomType("standard", { maxGuests: 1 })], offers: null }, context);
    expect(single?.sleeps).toBe("Up to 1 guest");
  });

  it("keeps every amenity with its icon and translated name", () => {
    const room = roomType("double_king", {
      amenities: [{ code: "kitchen", icon: "kitchen", name: text("Full kitchen", "フルキッチン") }],
    });
    const [card] = roomCards({ roomTypes: [room], offers: null }, { ...context, locale: "ja", t: staysT("ja") });
    expect(card?.amenities).toEqual([{ code: "kitchen", icon: "kitchen", name: "フルキッチン" }]);
  });
});

describe("scarcity", () => {
  const room = roomType("double_king");

  it("says 'Only N left' when TheHotel marks the offer scarce", () => {
    expect(scarcityText(offer(room, { availableRooms: 1, scarce: true }), t)).toBe("Only 1 left");
    expect(scarcityText(offer(room, { availableRooms: 2, scarce: true }), t)).toBe("Only 2 left");
  });

  it("says nothing when the offer is not scarce", () => {
    expect(scarcityText(offer(room, { availableRooms: 1, scarce: false }), t)).toBeNull();
  });

  it("puts it on the open room's card", () => {
    const [card] = roomCards(
      { roomTypes: [room], offers: [offer(room, { availableRooms: 1, scarce: true })] },
      context,
    );
    expect(card?.availability).toMatchObject({ kind: "open", scarcity: "Only 1 left" });
  });
});

describe("availability", () => {
  it("shows a room type missing from the offers as sold out for those dates", () => {
    const open = roomType("double_king", { maxGuests: 5 });
    const gone = roomType("suite", { maxGuests: 4 });
    const cards = roomCards({ roomTypes: [open, gone], offers: [offer(open)] }, context);
    expect(cards.map((card) => card.availability.kind)).toEqual(["open", "sold_out"]);
  });

  it("says a missing room is too small, not sold out, when the guests do not fit", () => {
    const room = roomType("standard", { maxGuests: 2 });
    const [card] = roomCards({ roomTypes: [room], offers: [] }, { ...context, occupancy: { ...couple, adults: 3 } });
    expect(card?.availability).toEqual({ kind: "too_small", text: "Not enough beds for 3 guests" });
    const [twoRooms] = roomCards(
      { roomTypes: [room], offers: [] },
      { ...context, occupancy: { adults: 3, children: 0, rooms: 2 } },
    );
    expect(twoRooms?.availability.kind).toBe("sold_out");
    // Exactly full is a fit, so a missing room that sleeps the whole party is sold out.
    const [full] = roomCards({ roomTypes: [room], offers: [] }, context);
    expect(full?.availability.kind).toBe("sold_out");
  });

  it("says why nothing is on sale: sold out, or no room sleeps the party", () => {
    const big = roomType("double_king", { maxGuests: 5 });
    const small = roomType("suite", { maxGuests: 2 });
    const reason = (offers: ReturnType<typeof offer>[] | null, adults: number, occupancy = true) =>
      noRoomReason(
        roomCards(
          { roomTypes: [big, small], offers },
          { ...context, occupancy: occupancy ? { ...couple, adults } : null },
        ),
      );
    expect(reason([offer(big)], 2)).toBeNull();
    expect(reason([], 2)).toBe("sold_out");
    // Double King would sleep 4 but is sold out, so other dates can help.
    expect(reason([], 4)).toBe("sold_out");
    expect(reason([], 6)).toBe("too_small");
    expect(reason(null, 2, false)).toBeNull();
    expect(noRoomReason([])).toBeNull();
  });

  it("asks for dates when no stay was given", () => {
    const [card] = roomCards({ roomTypes: [roomType("double_king")], offers: null }, { ...context, occupancy: null });
    expect(card?.availability).toEqual({ kind: "no_dates" });
  });

  it("lists every rate plan of an open room in TheHotel's order", () => {
    const room = roomType("double_king");
    const plans = [ratePlan(false, 74_580), ratePlan(true, 82_500)];
    const [card] = roomCards({ roomTypes: [room], offers: [offer(room, { ratePlans: plans })] }, context);
    expect(card?.availability.kind === "open" && card.availability.ratePlans.map((plan) => plan.totalYen)).toEqual([
      74_580, 82_500,
    ]);
  });
});

describe("the selection", () => {
  const doubleKing = roomType("double_king", { maxGuests: 5 });
  const suite = roomType("suite", { maxGuests: 4 });

  it("starts on the best open room's refundable plan", () => {
    const flex = ratePlan(true, 82_500);
    const cards = roomCards(
      {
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
      { roomTypes: [doubleKing, suite], offers: [offer(suite, { ratePlans: [nonref] })] },
      context,
    );
    expect(defaultPlanId(cards)).toBe(nonref.ratePlanId);
  });

  it("has nothing to select when every room is gone or no dates are chosen", () => {
    expect(defaultPlanId(roomCards({ roomTypes: [doubleKing], offers: [] }, context))).toBeNull();
    expect(
      defaultPlanId(roomCards({ roomTypes: [doubleKing], offers: null }, { ...context, occupancy: null })),
    ).toBeNull();
  });

  it("offers every open plan with its room, plan name and total", () => {
    const plan = ratePlan(true, 82_500);
    const cards = roomCards(
      { roomTypes: [doubleKing, suite], offers: [offer(doubleKing, { ratePlans: [plan] })] },
      context,
    );
    expect(selectablePlans(cards)).toEqual([
      { id: plan.ratePlanId, room: "Double King", plan: "Flexible", totalYen: 82_500 },
    ]);
  });
});
