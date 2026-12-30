import { DEFAULT_SETTINGS } from "@gahyki/thehotel";
import { describe, expect, it } from "vitest";
import { readStayQuery } from "@/lib/stay-query";
import { issueMessage, issuesByField, readSearch, type SearchQuery, searchHref } from "./query";

// 00:30 on 30 December 2026 in Tokyo.
const context = { now: new Date("2026-12-29T15:30:00Z"), settings: DEFAULT_SETTINGS };
const regions = ["okinawa", "miyako"];
const TIER = "019a0000-0000-7000-8000-000000001001";
const read = (query: string | URLSearchParams) => {
  const params = new URLSearchParams(query);
  return readSearch(params, readStayQuery(params, context), regions);
};

describe("search URL", () => {
  it("round-trips the stay, guests, rooms, minimum tier and region", () => {
    const query: SearchQuery = {
      stay: { checkIn: "2028-02-27", checkOut: "2028-03-01" } as SearchQuery["stay"],
      guests: 4,
      rooms: 2,
      tier: TIER,
      region: "okinawa",
    };
    const href = searchHref("/search", query);
    expect(href).toBe(`/search?checkIn=2028-02-27&checkOut=2028-03-01&guests=4&rooms=2&tier=${TIER}&region=okinawa`);
    const back = read(new URL(href, "http://x").searchParams);
    expect(back).toEqual({ query, issues: [] });
  });

  it("carries the minimum tier as a tier id, never as a class", () => {
    const href = searchHref("/search", { stay: null, guests: 2, rooms: 1, tier: TIER, region: null });
    expect(href).toBe(`/search?guests=2&rooms=1&tier=${TIER}`);
    expect(read(href.split("?")[1] ?? "").query.tier).toBe(TIER);
    expect(read("tier=suite")).toMatchObject({ query: { tier: null }, issues: [{ path: "tier" }] });
  });

  it("leaves out what is not chosen: no dates, every tier, every region", () => {
    expect(searchHref("/search", { stay: null, guests: 2, rooms: 1, tier: null, region: null })).toBe(
      "/search?guests=2&rooms=1",
    );
  });

  it("writes a stay query for another page without a region", () => {
    const stay = readStayQuery(new URLSearchParams(`checkIn=2027-01-05&checkOut=2027-01-07&tier=${TIER}`), context);
    expect(searchHref("/stays/araha-stay", stay.query)).toBe(
      `/stays/araha-stay?checkIn=2027-01-05&checkOut=2027-01-07&guests=2&rooms=1&tier=${TIER}`,
    );
  });

  it("refuses a region that does not exist, on the region field", () => {
    expect(read("region=hokkaido")).toEqual({
      query: { stay: null, guests: 2, rooms: 1, tier: null, region: null },
      issues: [{ path: "region", code: "VALIDATION_FAILED" }],
    });
  });

  it("tells a missing date from one that does not exist", () => {
    expect(read("checkIn=2027-01-05").issues).toEqual([{ path: "checkOut", code: "DATE_MISSING" }]);
    expect(read("checkOut=2027-01-05").issues).toEqual([{ path: "checkIn", code: "DATE_MISSING" }]);
    expect(read("checkIn=2027-02-29&checkOut=2027-03-02").issues).toEqual([{ path: "checkIn", code: "DATE_INVALID" }]);
    expect(read("checkIn=2027-01-05&checkOut=2027-01-04").issues).toEqual([
      { path: "checkOut", code: "STAY_CHECKOUT_NOT_AFTER_CHECKIN" },
    ]);
  });
});

describe("field errors", () => {
  it("puts both dates on the date field and each count on its own field", () => {
    const { issues } = read("checkIn=2027-02-29&checkOut=2027-02-30&guests=0&rooms=x&tier=penthouse&region=mars");
    expect(issuesByField(issues)).toEqual({
      dates: [
        { path: "checkIn", code: "DATE_INVALID" },
        { path: "checkOut", code: "DATE_INVALID" },
      ],
      guests: [{ path: "guests", code: "OCCUPANCY_INVALID" }],
      rooms: [{ path: "rooms", code: "OCCUPANCY_INVALID" }],
      tier: [{ path: "tier", code: "VALIDATION_FAILED" }],
      region: [{ path: "region", code: "VALIDATION_FAILED" }],
    });
  });

  it("puts searchProperties' own field names on the same fields", () => {
    expect(
      issuesByField([
        { path: "adults", code: "OCCUPANCY_INVALID" },
        { path: "minTier", code: "VALIDATION_FAILED" },
        { path: "area", code: "VALIDATION_FAILED" },
        { path: "children", code: "OCCUPANCY_INVALID" },
      ]),
    ).toEqual({
      guests: [{ path: "adults", code: "OCCUPANCY_INVALID" }],
      tier: [{ path: "minTier", code: "VALIDATION_FAILED" }],
      region: [{ path: "area", code: "VALIDATION_FAILED" }],
    });
  });

  it.each([
    ["checkIn", "DATE_MISSING", "checkInMissing"],
    ["checkOut", "DATE_MISSING", "checkOutMissing"],
    ["checkIn", "DATE_INVALID", "dateInvalid"],
    ["checkOut", "STAY_CHECKOUT_NOT_AFTER_CHECKIN", "checkOutNotAfterCheckIn"],
    ["checkIn", "STAY_IN_PAST", "inPast"],
    ["checkOut", "STAY_TOO_LONG", "tooLong"],
    ["checkIn", "STAY_TOO_FAR_AHEAD", "tooFar"],
    ["guests", "OCCUPANCY_INVALID", "guestsInvalid"],
    ["rooms", "OCCUPANCY_INVALID", "roomsInvalid"],
    ["tier", "VALIDATION_FAILED", "tierInvalid"],
    ["region", "VALIDATION_FAILED", "regionInvalid"],
    ["adults", "OCCUPANCY_INVALID", "guestsInvalid"],
    ["minTier", "VALIDATION_FAILED", "tierInvalid"],
    ["area", "VALIDATION_FAILED", "regionInvalid"],
    ["checkIn", "INTERNAL", "invalid"],
    ["other", "INTERNAL", "invalid"],
  ] as const)("%s %s shows %s", (path, code, message) => {
    expect(issueMessage({ path, code })).toBe(message);
  });
});
