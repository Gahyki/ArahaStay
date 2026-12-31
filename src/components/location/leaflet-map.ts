import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { escapeHtml } from "@/lib/html";
import type { LatLng } from "./places";

// Loaded only by LazyMap, when the map scrolls into view: Leaflet never weighs on first paint.

export interface MapPoint extends LatLng {
  label: string;
}

export interface MountOptions {
  property: MapPoint;
  /** Numbered as on the list next to the map. */
  places: (MapPoint & { number: number })[];
  /** The points the first view frames. */
  frame: LatLng[];
  tiles: { url: string; attribution: string; attributionUrl: string | null };
  /** Every tile of a view failed and none has ever loaded; one dropped tile is not a failed map. */
  onTilesFailed: () => void;
}

const toLatLng = (point: LatLng): L.LatLngTuple => [point.latitude, point.longitude];

export function mountMap(element: HTMLElement, options: MountOptions): () => void {
  const map = L.map(element, {
    attributionControl: false,
    // Page scrolling wins: no wheel zoom, and one finger scrolls the page on phones.
    scrollWheelZoom: false,
    dragging: !L.Browser.mobile,
  });
  const attribution = escapeHtml(options.tiles.attribution);
  L.control
    .attribution({ prefix: false })
    .addAttribution(
      options.tiles.attributionUrl
        ? `<a href="${escapeHtml(options.tiles.attributionUrl)}" rel="noopener">${attribution}</a>`
        : attribution,
    )
    .addTo(map);
  let anyTileLoaded = false;
  L.tileLayer(options.tiles.url, { maxZoom: 19 })
    .on("tileload", () => {
      anyTileLoaded = true;
    })
    // "load" fires once every tile of the view has loaded or failed.
    .on("load", () => {
      if (!anyTileLoaded) options.onTilesFailed();
    })
    .addTo(map);

  L.marker(toLatLng(options.property), {
    icon: L.divIcon({
      className: "",
      html: '<span class="block size-5 rounded-full border-4 border-white bg-lagoon-700 shadow-lift"></span>',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    }),
    title: options.property.label,
    alt: options.property.label,
    // The numbered list beside the map names every point; keyboards and screen readers use that, not the markers.
    keyboard: false,
    zIndexOffset: 1000,
  })
    .bindTooltip(escapeHtml(options.property.label), { direction: "top", offset: [0, -10] })
    .addTo(map);

  for (const place of options.places) {
    L.marker(toLatLng(place), {
      icon: L.divIcon({
        className: "",
        html: `<span class="flex size-7 items-center justify-center rounded-full border-2 border-white bg-lagoon-800 font-display text-sm text-white shadow-soft">${place.number}</span>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }),
      title: place.label,
      alt: place.label,
      keyboard: false,
    })
      .bindTooltip(escapeHtml(place.label), { direction: "top", offset: [0, -14] })
      .addTo(map);
  }

  map.fitBounds(L.latLngBounds(options.frame.map(toLatLng)), { padding: [36, 36], maxZoom: 16 });
  return () => {
    map.remove();
  };
}
