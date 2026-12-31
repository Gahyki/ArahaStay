import type { RoomTypeView, TierView } from "@gahyki/thehotel/search";
import { describe, expect, it } from "vitest";
import { ownMinTier, roomTypesFrom } from "./tier-filter";

const tier = (rank: number, id = `t${rank}`): TierView => ({
  id,
  kind: "suite",
  rank,
  code: `tier-${rank}`,
  name: { en: `Tier ${rank}`, ja: "", "zh-CN": "", "zh-TW": "", ko: "" },
});
const tiers = [tier(0), tier(1), tier(2)];
const room = (rank: number) => ({ id: `r${rank}`, tier: tier(rank) }) as RoomTypeView;
const detail = { roomTypes: [room(0), room(1), room(2)] };

describe("the building page's minimum tier", () => {
  it("is the URL's tier when it is one of this building's", () => {
    expect(ownMinTier(tiers, "t1")).toBe(tiers[1]);
  });

  it("is none for another building's tier or none at all", () => {
    expect(ownMinTier(tiers, "elsewhere")).toBeNull();
    expect(ownMinTier(tiers, null)).toBeNull();
  });

  it("keeps that tier and the ones above it", () => {
    expect(roomTypesFrom(detail, tiers[1] ?? null).roomTypes.map((r) => r.id)).toEqual(["r0", "r1"]);
    expect(roomTypesFrom(detail, tiers[0] ?? null).roomTypes.map((r) => r.id)).toEqual(["r0"]);
  });

  it("keeps every room without one", () => {
    expect(roomTypesFrom(detail, null)).toBe(detail);
  });
});
