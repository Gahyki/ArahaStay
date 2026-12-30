import { createHotelDeps, type HotelDeps, type IsoDate, type Stay } from "@gahyki/thehotel";
import { placeBooking } from "@gahyki/thehotel/booking";
import { hotelLocalToInstant } from "@gahyki/thehotel/dates";
import { createHold, getHold } from "@gahyki/thehotel/inventory";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import { createFakePaymentPort, createTestClock, expireHoldNow } from "@gahyki/thehotel/testing";
import { describeDb } from "@gahyki/thehotel/testing/vitest";
import { beforeAll, expect, it } from "vitest";
import { buildSeed } from "@/seed/build";
import { SLUGS } from "@/seed/plan";
import { writeSeed } from "@/seed/write";
import { releaseReplacedHolds } from "./hold-replace";
import { findRoomTypeOfPlan } from "./load";

const TODAY = "2026-12-30" as IsoDate;
const seed = buildSeed(TODAY);
const couple = { adults: 2, children: 0, rooms: 1 };

describeDb("the holds a new hold replaces", (database) => {
  let deps: HotelDeps;

  beforeAll(async () => {
    await writeSeed(database().db, seed);
    deps = createHotelDeps({ db: database().db, clock: createTestClock(hotelLocalToInstant(TODAY, "09:00")) });
  });

  const nightAt = (n: number): Stay => {
    const stay = seed.plan.open[n];
    if (!stay) throw new Error(`no open night ${n}`);
    return stay;
  };
  const roomsAt = async (stay: Stay) => {
    const detail = await getPropertyDetail(deps, { slug: SLUGS.arahaBeach }, { stay, occupancy: couple });
    const [top, next] = detail.offers ?? [];
    const flexible = top?.ratePlans.find((plan) => plan.refundable);
    const nonRefundable = top?.ratePlans.find((plan) => !plan.refundable);
    const lower = next?.ratePlans[0];
    if (!top || !flexible || !nonRefundable || !next || !lower) throw new Error("expected two rooms, two plans");
    return {
      roomTypeId: top.roomTypeId,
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
    expect(await releaseReplacedHolds(deps, [own.id], ask(rooms.nonRefundable, stay))).toBe(true);
    expect(await statusOf(own.id)).toBe("released");
    expect((await getHold(deps, own.id)).releaseReason).toBe("guest_abandoned");

    const party = await hold(rooms.flexible, stay);
    expect(await releaseReplacedHolds(deps, [party.id], ask(rooms.flexible, stay, { adults: 3 }))).toBe(true);
    expect(await statusOf(party.id)).toBe("released");

    const dates = await hold(rooms.flexible, stay);
    const longer = { checkIn: stay.checkIn, checkOut: nightAt(2).checkOut };
    expect(await releaseReplacedHolds(deps, [dates.id], ask(rooms.flexible, longer))).toBe(true);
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
    expect(await releaseReplacedHolds(deps, mine, ask(rooms.nonRefundable, stay))).toBe(false);
    for (const id of [lower.id, later.id, strangers.id, booked.id]) expect(await statusOf(id)).toBe("active");
    expect(await releaseReplacedHolds(deps, [strangers.id], ask("00000000-0000-4000-8000-000000000000", stay))).toBe(
      false,
    );
    expect(await statusOf(strangers.id)).toBe("active");
  });

  it("leaves a hold that has already ended", async () => {
    const stay = nightAt(5);
    const rooms = await roomsAt(stay);
    const ended = await hold(rooms.flexible, stay);
    await expireHoldNow(database().db, ended.id, deps.clock.now());
    expect(await releaseReplacedHolds(deps, [ended.id], ask(rooms.nonRefundable, stay))).toBe(false);
  });
});
