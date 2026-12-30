import { describe, expect, it } from "vitest";
import { isReplacedBy, isSameActiveHold } from "./hold-reuse";

const now = new Date("2027-01-20T01:00:00.000Z");
const ratePlanId = "0190a6f2-7c1e-7000-8000-000000000001";
const roomTypeId = "0190a6f2-7c1e-7000-8000-0000000000a1";
const stay = { checkIn: "2027-01-20", checkOut: "2027-01-22" };
const hold = {
  status: "active" as const,
  expiresAt: new Date(now.getTime() + 60_000),
  roomTypeId,
  ratePlanId,
  stay,
  occupancy: { adults: 2, children: 0, rooms: 1 },
  priceChanged: false,
} as Parameters<typeof isSameActiveHold>[0];
const body = { ratePlanId, ...stay, adults: 2, children: 0, rooms: 1 };

describe("a hold this browser already has", () => {
  it("is the one for exactly the same request, with TheHotel's defaults for children and rooms", () => {
    expect(isSameActiveHold(hold, body, now)).toBe(true);
    expect(isSameActiveHold(hold, { ratePlanId, ...stay, adults: 2 }, now)).toBe(true);
  });

  it("is not reused for another plan, stay or party, or once it ended", () => {
    for (const change of [
      { ratePlanId: "0190a6f2-7c1e-7000-8000-000000000002" },
      { checkIn: "2027-01-21" },
      { checkOut: "2027-01-23" },
      { adults: 3 },
      { children: 1 },
      { rooms: 2 },
    ]) {
      expect(isSameActiveHold(hold, { ...body, ...change }, now)).toBe(false);
    }
    expect(isSameActiveHold({ ...hold, status: "released" }, body, now)).toBe(false);
    expect(isSameActiveHold({ ...hold, status: "converted" }, body, now)).toBe(false);
    expect(isSameActiveHold({ ...hold, expiresAt: now }, body, now)).toBe(false);
  });

  it("is not reused once its price moved, and gives way to the new hold", () => {
    expect(isSameActiveHold({ ...hold, priceChanged: true }, body, now)).toBe(false);
    expect(isReplacedBy({ ...hold, priceChanged: true }, roomTypeId, body, now)).toBe(true);
  });

  it("is replaced by a hold of its room type for another plan, party or dates that share a night", () => {
    for (const change of [
      {},
      { ratePlanId: "0190a6f2-7c1e-7000-8000-000000000002" },
      { adults: 3, children: 1, rooms: 2 },
      { checkIn: "2027-01-21", checkOut: "2027-01-23" },
      { checkIn: "2027-01-19", checkOut: "2027-01-21" },
      { checkIn: "2027-01-18", checkOut: "2027-01-25" },
    ]) {
      expect(isReplacedBy(hold, roomTypeId, { ...body, ...change }, now), JSON.stringify(change)).toBe(true);
    }
  });

  it("is kept for another room type, for nights it does not have, and once it ended", () => {
    expect(isReplacedBy(hold, "0190a6f2-7c1e-7000-8000-0000000000a2", body, now)).toBe(false);
    // Check-out is not a night: a stay ending on its check-in, or starting on its check-out, shares none.
    expect(isReplacedBy(hold, roomTypeId, { ...body, checkIn: "2027-01-22", checkOut: "2027-01-23" }, now)).toBe(false);
    expect(isReplacedBy(hold, roomTypeId, { ...body, checkIn: "2027-01-19", checkOut: "2027-01-20" }, now)).toBe(false);
    expect(isReplacedBy({ ...hold, status: "released" }, roomTypeId, body, now)).toBe(false);
    expect(isReplacedBy({ ...hold, status: "converted" }, roomTypeId, body, now)).toBe(false);
    expect(isReplacedBy({ ...hold, expiresAt: now }, roomTypeId, body, now)).toBe(false);
    expect(isReplacedBy(hold, roomTypeId, { ...body, checkIn: undefined }, now)).toBe(false);
    expect(isReplacedBy(hold, roomTypeId, { ...body, checkOut: 20270122 }, now)).toBe(false);
  });
});
