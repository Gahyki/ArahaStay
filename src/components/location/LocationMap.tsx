import type { Locale } from "@gahyki/thehotel/client";
import type { NearbyPlaceView } from "@gahyki/thehotel/search";
import { Car, Footprints } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type MapTiles, mapTiles, OSM_ATTRIBUTION } from "@/lib/map-tiles";
import { LazyMap } from "./LazyMap";
import { framedPoints, type LatLng, placeRows } from "./places";

type Props = {
  /** The property's name in the page's language. */
  name: string;
  location: LatLng;
  /** getPropertyDetail().nearby, in TheHotel's order. */
  places: readonly NearbyPlaceView[];
  /** The tile server; mapTiles() from the server's environment when not given. */
  tiles?: MapTiles;
};

// Server component. The list of places and travel times always renders; the map beside it is a bonus that
// loads lazily and may never get its tiles (slow or blocked networks).
export function LocationMap({ name, location, places, tiles = mapTiles() }: Props) {
  const locale = useLocale() as Locale;
  const t = useTranslations("search.location");
  const rows = placeRows(places, locale);
  return (
    <div className={rows.length > 0 ? "grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-12" : undefined}>
      {rows.length > 0 && (
        <ol
          aria-label={t("placesLabel", { name })}
          data-places
          className="flex flex-col divide-y divide-sand-200 self-start border-y border-sand-200"
        >
          {rows.map((row) => {
            const Mode = row.mode === "on_foot" ? Footprints : Car;
            return (
              <li key={row.code} className="flex items-center gap-4 py-3.5">
                <span
                  aria-hidden="true"
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-lagoon-700 font-display text-sm leading-none text-lagoon-800"
                >
                  {row.number}
                </span>
                <span className="min-w-0 flex-1 text-[0.9375rem] text-ink-900">{row.name}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs tracking-wide text-ink-600">
                  <Mode aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
                  {t(row.mode === "on_foot" ? "walk" : "drive", { minutes: row.minutes })}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <LazyMap
        label={t("mapLabel", { name })}
        tilesFailed={t("tilesFailed")}
        property={{ ...location, label: name }}
        places={rows.map((row) => ({ ...row.location, label: row.name, number: row.number }))}
        frame={framedPoints(location, rows)}
        tiles={{
          url: tiles.url,
          attribution: tiles.attribution,
          attributionUrl: tiles.attribution === OSM_ATTRIBUTION ? "https://www.openstreetmap.org/copyright" : null,
        }}
      />
    </div>
  );
}
