import type { IsoDate } from "@gahyki/thehotel";
import { describe, expect, it } from "vitest";
import { buildingSearchHref, MULTI, searchTarget, siteModeOf, targetHref } from "./site-mode";
import { DEFAULT_STAY_QUERY } from "./stay-query";

const building = (slug: string) => ({ slug });

describe("the site's mode", () => {
  it("is one building's when TheHotel lists exactly one", () => {
    expect(siteModeOf([building("araha-stay")])).toEqual({ kind: "single", slug: "araha-stay" });
  });

  it("is the multi-building search from a second building on", () => {
    expect(siteModeOf([building("araha-stay"), building("second")])).toBe(MULTI);
    expect(siteModeOf([building("a"), building("b"), building("c")])).toBe(MULTI);
  });

  it("is the search with none listed, which then says nothing is free", () => {
    expect(siteModeOf([])).toBe(MULTI);
  });
});

describe("where the dates lead", () => {
  const stay = { checkIn: "2027-04-10" as IsoDate, checkOut: "2027-04-12" as IsoDate };

  it("is the building's rooms on a one-building site", () => {
    const target = searchTarget({ kind: "single", slug: "araha-stay" });
    expect(target).toEqual({ path: "/stays/araha-stay", hash: "rooms" });
    expect(targetHref(target, { ...DEFAULT_STAY_QUERY, stay, guests: 4 })).toBe(
      "/stays/araha-stay?checkIn=2027-04-10&checkOut=2027-04-12&guests=4&rooms=1#rooms",
    );
  });

  it("is the search otherwise", () => {
    const target = searchTarget(MULTI);
    expect(target).toEqual({ path: "/search", hash: null });
    expect(targetHref(target, { ...DEFAULT_STAY_QUERY, stay })).toBe(
      "/search?checkIn=2027-04-10&checkOut=2027-04-12&guests=2&rooms=1",
    );
  });
});

describe("/search on a one-building site", () => {
  it("keeps the stay parameters exactly as given and drops the region and the rest", () => {
    const params = new URLSearchParams(
      "checkIn=2027-02-29&checkOut=2027-03-02&guests=3&rooms=1&tier=x&region=okinawa&utm_source=y",
    );
    expect(buildingSearchHref("araha-stay", params)).toBe(
      "/stays/araha-stay?checkIn=2027-02-29&checkOut=2027-03-02&guests=3&rooms=1&tier=x#rooms",
    );
  });

  it("takes a page's searchParams object, first values only", () => {
    expect(buildingSearchHref("araha-stay", { guests: ["2", "5"], region: "miyako" })).toBe(
      "/stays/araha-stay?guests=2#rooms",
    );
  });

  it("is the building's rooms without a query", () => {
    expect(buildingSearchHref("araha-stay", {})).toBe("/stays/araha-stay#rooms");
  });
});
