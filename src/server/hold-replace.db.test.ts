import { createHotelDeps, type HotelDeps, type IsoDate, type Stay } from "@gahyki/thehotel";
import { setInventory } from "@gahyki/thehotel/admin";
import { placeBooking } from "@gahyki/thehotel/booking";
import { addDays, localToInstant } from "@gahyki/thehotel/dates";
import { createHold, getHold } from "@gahyki/thehotel/inventory";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import {
  createFakePaymentPort,
  createTestAdmin,
  createTestClock,
  expireHoldNow,
  fixtureId,
  sameText,
} from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { SITE_TIME_ZONE } from "@/i18n/hotel";
import { routing } from "@/i18n/routing";
import { buildSeed } from "@/seed/build";
import { SLUGS } from "@/seed/plan";
import { roomOf, type TierCode } from "@/seed/properties";
import { writeSeed } from "@/seed/write";
import { releaseReplacedHolds } from "./hold-replace";
import { findRoomTypeOfPlan } from "./load";
import { SITE_SETTINGS } from "./settings";

const TODAY = "2026-12-30" as IsoDate;
const seed = buildSeed(TODAY);
const couple = { adults: 2, children: 0, rooms: 1 };

describeDb("the holds a new hold replaces", (database) => {
  let deps: HotelDeps;

  // The seed sells one plan per unit; these tests need a second plan on the same room.
  const SECOND_PLAN: Record<string, string> = {};

  beforeAll(async () => {
    await writeSeed(database().db, seed);
    const clock = createTestClock(localToInstant(TODAY, "09:00", SITE_TIME_ZONE));
    deps = createHotelDeps({ db: database().db, clock, settings: SITE_SETTINGS });
    const codes: TierCode[] = ["royal-family-suite", "large-family-suite"];
    await database().db.orm.public.RatePlan.createAndCount(
      codes.map((code, index) => {
        const { roomType, ratePlan } = roomOf(code);
        SECOND_PLAN[code] = fixtureId("ratePlan", 9_000 + index);
        return {
          id: SECOND_PLAN[code],
          roomTypeId: roomType.id,
          code: "nonref",
          name: sameText("Non-refundable", routing.locales),
          refundable: false,
          cancellationPolicyId: null,
          nightlyRate: ratePlan.nightlyRate - 1_000,
        };
      }),
    );
  });

  const nightAt = (n: number): Stay => {
    const stay = seed.plan.open[n];
    if (!stay) throw new Error(`no open night ${n}`);
    return stay;
  };
  // The Large Family Suite has two units, so two holds fit on one night; the Family Suite is the other room.
  const roomsAt = async (stay: Stay, code: TierCode = "large-family-suite") => {
    const detail = await getPropertyDetail(deps, { slug: SLUGS.arahaStay }, { stay, occupancy: couple });
    const room = detail.offers?.find((offer) => offer.tier.code === code);
    const other = detail.offers?.find((offer) => offer.tier.code === "family-suite");
    const flexible = room?.ratePlans.find((plan) => plan.refundable);
    const nonRefundable = room?.ratePlans.find((plan) => plan.ratePlanId === SECOND_PLAN[code]);
    const lower = other?.ratePlans[0];
    if (!room || !flexible || !nonRefundable || !lower) throw new Error("expected two rooms, two plans");
    return {
      roomTypeId: room.roomTypeId,
      flexible: flexible.ratePlanId,
      nonRefundable: nonRefundable.ratePlanId,
      lower,
    };
  };
  const hold = (ratePlanId: string, stay: Stay) =>
    createHold(deps, { ratePlanId, stay, occupancy: couple, clientKey: null });
  const statusOf = async (holdId: string) => (await getHold(deps, holdId)).status;
  const ask = (ratePlanId: string, stay: Stay, party = {}) => ({ ratePlanId, ...stay, adults: 2, ...party });

  it("knows a rate plan's room type, and nothing for ids that are not one", async () => {
    const rooms = await roomsAt(nightAt(0));
    expect(await findRoomTypeOfPlan(deps, rooms.flexible)).toBe(rooms.roomTypeId);
    expect(await findRoomTypeOfPlan(deps, rooms.nonRefundable)).toBe(rooms.roomTypeId);
    expect(await findRoomTypeOfPlan(deps, "00000000-0000-4000-8000-000000000000")).toBeNull();
    expect(await findRoomTypeOfPlan(deps, "x'; drop table")).toBeNull();
    expect(await findRoomTypeOfPlan(deps, 7)).toBeNull();
  });

  it("gives back this browser's hold of the room for another plan, party or dates", async () => {
    const stay = nightAt(1);
    const rooms = await roomsAt(stay);
    const own = await hold(rooms.flexible, stay);
    expect(await releaseReplacedHolds(deps, [own.id], ask(rooms.nonRefundable, stay), null)).toBe(true);
    expect(await statusOf(own.id)).toBe("released");
    expect((await getHold(deps, own.id)).releaseReason).toBe("guest_abandoned");

    const party = await hold(rooms.flexible, stay);
    expect(await releaseReplacedHolds(deps, [party.id], ask(rooms.flexible, stay, { adults: 3 }), null)).toBe(true);
    expect(await statusOf(party.id)).toBe("released");

    const dates = await hold(rooms.flexible, stay);
    const longer = { checkIn: stay.checkIn, checkOut: nightAt(2).checkOut };
    expect(await releaseReplacedHolds(deps, [dates.id], ask(rooms.flexible, longer), null)).toBe(true);
    expect(await statusOf(dates.id)).toBe("released");
  });

  it("keeps other room types, other nights, other browsers' holds and holds with a booking", async () => {
    const stay = nightAt(3);
    const rooms = await roomsAt(stay);
    const lower = await hold(rooms.lower.ratePlanId, stay);
    const later = await hold(rooms.flexible, nightAt(4));
    const strangers = await hold(rooms.flexible, stay);
    const booked = await hold(rooms.flexible, stay);
    const payments = createFakePaymentPort({ clock: deps.clock });
    payments.queue("authorize", "declined");
    const placed = await placeBooking(
      { ...deps, payments },
      {
        holdId: booked.id,
        guest: {
          givenName: "Emily",
          familyName: "Carter",
          email: "replace@example.com",
          phone: "+14155550142",
          locale: "en",
        },
        payment: { method: "card", token: "tok_mock_test" },
        acceptTerms: true,
      },
    );
    expect(placed.outcome).toBe("declined");

    const mine = [lower.id, later.id, booked.id, "not-an-id", "00000000-0000-4000-8000-000000000000"];
    expect(await releaseReplacedHolds(deps, mine, ask(rooms.nonRefundable, stay), null)).toBe(false);
    for (const id of [lower.id, later.id, strangers.id, booked.id]) expect(await statusOf(id)).toBe("active");
    expect(
      await releaseReplacedHolds(deps, [strangers.id], ask("00000000-0000-4000-8000-000000000000", stay), null),
    ).toBe(false);
    expect(await statusOf(strangers.id)).toBe("active");
  });

  it("keeps the hold when the new stay would be refused anyway, for a night it never covered", async () => {
    const leapDay = seed.plan.leapDay as IsoDate;
    const before = { checkIn: addDays(leapDay, -2), checkOut: addDays(leapDay, -1) };
    const rooms = await roomsAt(before, "royal-family-suite");
    // The seed books the top tier's one unit from the night before 29 February: free on the 27th, not the 28th.
    const last = await hold(rooms.flexible, before);
    const across = { checkIn: before.checkIn, checkOut: leapDay };
    expect(await releaseReplacedHolds(deps, [last.id], ask(rooms.flexible, across), null)).toBe(false);
    expect(await statusOf(last.id)).toBe("active");
    // The same night on another plan: only the guest's own hold stands in its way.
    expect(await releaseReplacedHolds(deps, [last.id], ask(rooms.nonRefundable, before), null)).toBe(true);
    expect(await statusOf(last.id)).toBe("released");
  });

  it("keeps the hold when staff stop-sold a night of the new stay that still has rooms", async () => {
    const stay = nightAt(12);
    const rooms = await roomsAt(stay);
    const own = await hold(rooms.flexible, stay);
    const stopped = { roomTypeId: rooms.roomTypeId, from: nightAt(13).checkIn, to: nightAt(13).checkOut };
    const admin = await createTestAdmin();
    await setInventory(deps, admin, { ...stopped, stopSell: true });
    const longer = { checkIn: stay.checkIn, checkOut: nightAt(13).checkOut };
    expect(await releaseReplacedHolds(deps, [own.id], ask(rooms.flexible, longer), null)).toBe(false);
    expect(await statusOf(own.id)).toBe("active");
    // Back on sale, the same stay replaces the hold.
    await setInventory(deps, admin, { ...stopped, stopSell: false });
    expect(await releaseReplacedHolds(deps, [own.id], ask(rooms.flexible, longer), null)).toBe(true);
    expect(await statusOf(own.id)).toBe("released");
  });

  it("gives a hold back for the hold cap only when that brings the client under it", async () => {
    const stay = nightAt(6);
    const rooms = await roomsAt(stay);
    // clientKeyFor gives 64 hex characters.
    const [a, b, c] = ["a", "b", "c"].map((x) => x.repeat(64)) as [string, string, string];
    const own = (clientKey: string, at: Stay) =>
      createHold(deps, { ratePlanId: rooms.flexible, stay: at, occupancy: couple, clientKey });
    const mine = await own(a, stay);
    await own(a, nightAt(7));
    await own(a, nightAt(8));
    expect(await releaseReplacedHolds(deps, [mine.id], ask(rooms.nonRefundable, stay), a)).toBe(true);
    expect(await statusOf(mine.id)).toBe("released");

    // Made on another network: giving it back leaves this client's three holds.
    const elsewhere = await own(b, stay);
    for (const n of [9, 10, 11]) await own(c, nightAt(n));
    expect(await releaseReplacedHolds(deps, [elsewhere.id], ask(rooms.nonRefundable, stay), c)).toBe(false);
    expect(await statusOf(elsewhere.id)).toBe("active");
  });

  it("leaves a hold that has already ended", async () => {
    const stay = nightAt(5);
    const rooms = await roomsAt(stay);
    const ended = await hold(rooms.flexible, stay);
    await expireHoldNow(database().db, ended.id, deps.clock.now());
    expect(await releaseReplacedHolds(deps, [ended.id], ask(rooms.nonRefundable, stay), null)).toBe(false);
  });
});
