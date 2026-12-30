import { describe, expect, it } from "vitest";
import { isSameActiveHold } from "./hold-reuse";

const now = new Date("2027-01-20T01:00:00.000Z");
const ratePlanId = "0190a6f2-7c1e-7000-8000-000000000001";
const stay = { checkIn: "2027-01-20", checkOut: "2027-01-22" };
const hold = {
  status: "active" as const,
  expiresAt: new Date(now.getTime() + 60_000),
  ratePlanId,
  stay,
  occupancy: { adults: 2, children: 0, rooms: 1 },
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
});
