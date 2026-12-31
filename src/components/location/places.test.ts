import type { NearbyPlaceView } from "@gahyki/thehotel/search";
import { describe, expect, it } from "vitest";
import { framedPoints, placeRows } from "./places";

const text = (en: string, ja: string) => ({ en, ja, "zh-CN": en, "zh-TW": en, ko: en });

const nearby: NearbyPlaceView[] = [
  {
    code: "supermarket",
    kind: "supermarket",
    name: text("Supermarket", "スーパーマーケット"),
    location: { latitude: 26.3063, longitude: 127.7611 },
    minutes: 4,
    mode: "on_foot",
  },
  {
    code: "american-village",
    kind: "shopping",
    name: text("American Village", "美浜アメリカンビレッジ"),
    location: { latitude: 26.3164, longitude: 127.7573 },
    minutes: 5,
    mode: "drive",
  },
  {
    code: "naha-airport",
    kind: "airport",
    name: text("Naha Airport", "那覇空港"),
    location: { latitude: 26.2058, longitude: 127.6461 },
    minutes: 40,
    mode: "drive",
  },
];

describe("places", () => {
  it("keeps TheHotel's order, numbers each place and names it in the page's language", () => {
    expect(placeRows(nearby, "ja").map(({ number, name, minutes, mode }) => ({ number, name, minutes, mode }))).toEqual(
      [
        { number: 1, name: "スーパーマーケット", minutes: 4, mode: "on_foot" },
        { number: 2, name: "美浜アメリカンビレッジ", minutes: 5, mode: "drive" },
        { number: 3, name: "那覇空港", minutes: 40, mode: "drive" },
      ],
    );
  });

  it("frames the property and nearby places, leaving far drives to the list", () => {
    const property = { latitude: 26.3055, longitude: 127.7593 };
    expect(framedPoints(property, placeRows(nearby, "en"))).toEqual([
      property,
      { latitude: 26.3063, longitude: 127.7611 },
      { latitude: 26.3164, longitude: 127.7573 },
    ]);
  });
});
