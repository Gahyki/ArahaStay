type Env = Readonly<Record<string, string | undefined>>;

// OpenStreetMap's own tiles: free, best effort, for light use, with attribution on the map.
// Heavier traffic needs another provider or self-hosted tiles: set MAP_TILE_URL and MAP_TILE_ATTRIBUTION.
export const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";

export interface MapTiles {
  /** A Leaflet tile URL template with {z}, {x} and {y}. */
  url: string;
  /** The tile host, allowed in the CSP's img-src. */
  origin: string;
  /** Shown on the map; plain text. */
  attribution: string;
}

export function mapTiles(env: Env = process.env): MapTiles {
  const url = env.MAP_TILE_URL || OSM_TILE_URL;
  const parsed = URL.parse(url);
  const placeholders = ["{z}", "{x}", "{y}"].every((part) => url.includes(part));
  if (parsed?.protocol !== "https:" || /[{}]/.test(parsed.host) || !placeholders) {
    throw new Error("MAP_TILE_URL must be an https URL template with {z}, {x} and {y} and a fixed host");
  }
  return { url, origin: parsed.origin, attribution: env.MAP_TILE_ATTRIBUTION || OSM_ATTRIBUTION };
}
