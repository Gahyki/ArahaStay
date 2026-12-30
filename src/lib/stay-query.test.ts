import { DEFAULT_SETTINGS } from "@gahyki/thehotel";
import { describe, expect, it } from "vitest";
import { firstParam, occupancyOf, param, readStayQuery, stayHref, writeStayQuery } from "./stay-query";

// 00:30 on 30 December 2026 in Tokyo, still the 29th in UTC and the Americas.
const context = { now: new Date("2026-12-29T15:30:00Z"), settings: DEFAULT_SETTINGS };
const read = (query: string) => readStayQuery(new URLSearchParams(query), context);
const TIER = "019a0000-0000-7000-8000-000000001001";

describe("dates", () => {
  it("accepts 29 February in a leap year and a stay across it", () => {
    const { query, issues } = read("checkIn=2028-02-27&checkOut=2028-03-01");
    expect(issues).toEqual([]);
    expect(query.stay).toEqual({ checkIn: "2028-02-27", checkOut: "2028-03-01" });
    expect(read("checkIn=2028-02-29&checkOut=2028-03-01").issues).toEqual([]);
  });

  it("rejects 29 February 2027 on its field", () => {
    expect(read("checkIn=2027-02-29&checkOut=2027-03-02")).toMatchObject({
      query: { stay: null },
      issues: [{ path: "checkIn", code: "DATE_INVALID" }],
    });
  });

  it("rejects check-out on or before check-in", () => {
    expect(read("checkIn=2027-01-05&checkOut=2027-01-04").issues).toEqual([
      { path: "checkOut", code: "STAY_CHECKOUT_NOT_AFTER_CHECKIN" },
    ]);
    expect(read("checkIn=2027-01-05&checkOut=2027-01-05").issues).toEqual([
      { path: "checkOut", code: "STAY_CHECKOUT_NOT_AFTER_CHECKIN" },
    ]);
  });

  it("takes today from the server's clock in Asia/Tokyo: same-day booking is allowed, yesterday is not", () => {
    expect(read("checkIn=2026-12-30&checkOut=2026-12-31").issues).toEqual([]);
    expect(read("checkIn=2026-12-29&checkOut=2026-12-30").issues).toEqual([{ path: "checkIn", code: "STAY_IN_PAST" }]);
  });

  it("rejects stays that are too long or too far ahead", () => {
    expect(read("checkIn=2027-01-01&checkOut=2027-02-01").issues).toEqual([
      { path: "checkOut", code: "STAY_TOO_LONG" },
    ]);
    expect(read("checkIn=2028-06-22&checkOut=2028-06-23").issues).toEqual([]);
    expect(read("checkIn=2028-06-23&checkOut=2028-06-24").issues).toEqual([
      { path: "checkIn", code: "STAY_TOO_FAR_AHEAD" },
    ]);
  });

  it("needs both dates once either is given", () => {
    expect(read("checkIn=2027-01-05").issues).toEqual([{ path: "checkOut", code: "DATE_INVALID" }]);
    expect(read("").query.stay).toBeNull();
    expect(read("").issues).toEqual([]);
  });
});

describe("guests, rooms and tier", () => {
  it("defaults to 2 guests in 1 room and every tier", () => {
    expect(read("").query).toEqual({ stay: null, guests: 2, rooms: 1, tier: null });
  });

  it("reads whole numbers and a tier id", () => {
    expect(read(`guests=5&rooms=2&tier=${TIER}`).query).toMatchObject({ guests: 5, rooms: 2, tier: TIER });
  });

  it.each([
    ["guests=0", "guests"],
    ["guests=2.5", "guests"],
    ["guests=-1", "guests"],
    ["rooms=abc", "rooms"],
    [`rooms=${DEFAULT_SETTINGS.maxRoomsPerHold + 1}&guests=9`, "rooms"],
    ["guests=1&rooms=2", "rooms"],
  ])("%s is an occupancy error on %s", (query, path) => {
    const result = read(query);
    expect(result.issues).toEqual([{ path, code: "OCCUPANCY_INVALID" }]);
    expect(result.query.rooms).toBeLessThanOrEqual(result.query.guests);
  });

  it.each(["penthouse", "suite", TIER.toUpperCase(), `${TIER}x`])("rejects tier=%s, which is no tier id", (tier) => {
    expect(read(`tier=${tier}`)).toMatchObject({ query: { tier: null }, issues: [{ path: "tier" }] });
  });

  it("maps guests to adults", () => {
    expect(occupancyOf({ guests: 3, rooms: 1 })).toEqual({ adults: 3, children: 0, rooms: 1 });
  });
});

describe("round trip", () => {
  it("writes what it reads", () => {
    const query = read(`checkIn=2028-02-28&checkOut=2028-03-01&guests=4&rooms=2&tier=${TIER}`).query;
    expect(writeStayQuery(query).toString()).toBe(
      `checkIn=2028-02-28&checkOut=2028-03-01&guests=4&rooms=2&tier=${TIER}`,
    );
    expect(readStayQuery(writeStayQuery(query), context).query).toEqual(query);
  });

  it("reads Next's searchParams, taking the first of repeated values", () => {
    const { query } = readStayQuery({ guests: ["3", "7"], rooms: "1", tier: undefined }, context);
    expect(query).toMatchObject({ guests: 3, rooms: 1, tier: null });
  });
});

describe("query values", () => {
  it("take the first of repeated values, and treat an empty one as absent", () => {
    expect(firstParam(["a", "b"])).toBe("a");
    expect(firstParam("")).toBeNull();
    expect(firstParam(undefined)).toBeNull();
    expect(param(new URLSearchParams("q=x&q=y"), "q")).toBe("x");
    expect(param({ q: [] }, "q")).toBeNull();
  });

  it("build a link that carries the stay", () => {
    const { query } = read("checkIn=2028-02-28&checkOut=2028-03-01&guests=3");
    expect(stayHref("/stays/araha-beach", query)).toBe(
      "/stays/araha-beach?checkIn=2028-02-28&checkOut=2028-03-01&guests=3&rooms=1",
    );
  });
});
