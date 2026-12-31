import type { Locale } from "@gahyki/thehotel/client";
import type { NearbyPlaceView } from "@gahyki/thehotel/search";
import { localize } from "@/i18n/hotel";

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface PlaceRow {
  code: string;
  /** 1-based, the same number on the list and on the map. */
  number: number;
  kind: string;
  name: string;
  minutes: number;
  mode: NearbyPlaceView["mode"];
  location: LatLng;
}

export function placeRows(places: readonly NearbyPlaceView[], locale: Locale): PlaceRow[] {
  return places.map((place, index) => ({
    code: place.code,
    number: index + 1,
    kind: place.kind,
    name: localize(place.name, locale),
    minutes: place.minutes,
    mode: place.mode,
    location: place.location,
  }));
}

const NEAR_MINUTES = 15;

/** The points the map frames first: the property and what is close by; far places (an airport) stay on the list. */
export function framedPoints(property: LatLng, rows: readonly PlaceRow[]): LatLng[] {
  return [
    property,
    ...rows.filter((row) => row.mode === "on_foot" || row.minutes <= NEAR_MINUTES).map((row) => row.location),
  ];
}
