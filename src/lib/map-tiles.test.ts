import { describe, expect, it } from "vitest";
import { mapTiles } from "./map-tiles";

describe("mapTiles", () => {
  it("defaults to OpenStreetMap's tiles with its attribution", () => {
    expect(mapTiles({})).toEqual({
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      origin: "https://tile.openstreetmap.org",
      attribution: "© OpenStreetMap contributors",
    });
  });

  it("takes another provider from the environment", () => {
    const tiles = mapTiles({
      MAP_TILE_URL: "https://tiles.example.com/osm/{z}/{x}/{y}@2x.png",
      MAP_TILE_ATTRIBUTION: "© Example",
    });
    expect(tiles).toEqual({
      url: "https://tiles.example.com/osm/{z}/{x}/{y}@2x.png",
      origin: "https://tiles.example.com",
      attribution: "© Example",
    });
  });

  it.each([
    "http://tiles.example.com/{z}/{x}/{y}.png",
    "https://tiles.example.com/{z}/{x}.png",
    "https://{s}.tiles.example.com/{z}/{x}/{y}.png",
    "not a url",
  ])("refuses %s", (url) => {
    expect(() => mapTiles({ MAP_TILE_URL: url })).toThrow(/MAP_TILE_URL/);
  });
});
