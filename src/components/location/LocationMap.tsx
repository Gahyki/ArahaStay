import type { Locale } from "@gahyki/thehotel/client";
import type { NearbyPlaceView } from "@gahyki/thehotel/search";
import {
  Bus,
  Car,
  Footprints,
  type LucideIcon,
  MapPin,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Store,
  Waves,
} from "lucide-react";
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

const PLACE_ICONS: Record<string, LucideIcon> = {
  beach: Waves,
  supermarket: ShoppingCart,
  convenience_store: Store,
  shopping: ShoppingBag,
  bus_stop: Bus,
  airport: Plane,
};

// Server component. The list of places and travel times always renders; the map beside it is a bonus that
// loads lazily and may never get its tiles (slow or blocked networks).
export function LocationMap({ name, location, places, tiles = mapTiles() }: Props) {
  const locale = useLocale() as Locale;
  const t = useTranslations("search.location");
  const rows = placeRows(places, locale);
  return (
    <div className={rows.length > 0 ? "grid gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-6" : undefined}>
      {rows.length > 0 && (
        <ol
          aria-label={t("placesLabel", { name })}
          data-places
          className="flex flex-col divide-y divide-sand-200 self-start rounded-2xl border border-sand-200 bg-white"
        >
          {rows.map((row) => {
            const Icon = PLACE_ICONS[row.kind] ?? MapPin;
            const Mode = row.mode === "on_foot" ? Footprints : Car;
            return (
              <li key={row.code} className="flex items-center gap-3 px-4 py-3">
                <span
                  aria-hidden="true"
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-lagoon-800 text-sm font-bold text-white"
                >
                  {row.number}
                </span>
                <Icon aria-hidden="true" className="size-5 shrink-0 text-lagoon-700" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 font-semibold text-ink-900">{row.name}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-sm text-ink-600">
                  <Mode aria-hidden="true" className="size-4" strokeWidth={1.75} />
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
