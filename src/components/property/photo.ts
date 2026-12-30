import { type Locale, localize } from "@gahyki/thehotel/client";
import type { PhotoView, PropertyDetail } from "@gahyki/thehotel/search";
import { photos } from "@/lib/photos";

export interface SitePhoto {
  src: string;
  width: number;
  height: number;
  alt: string;
  /** From the site's photo manifest; null for a photo the manifest does not list. */
  blurDataURL: string | null;
}

const blurBySrc = new Map(Object.values(photos).map((photo) => [photo.src, photo.blurDataURL]));

export function sitePhoto(photo: PhotoView, locale: Locale): SitePhoto {
  return {
    src: photo.src,
    width: photo.width,
    height: photo.height,
    alt: localize(photo.alt, locale),
    blurDataURL: blurBySrc.get(photo.src) ?? null,
  };
}

/** The property's own photos first (the cover leads), then each room type's, each photo once. */
export function galleryPhotos(detail: Pick<PropertyDetail, "photos" | "roomTypes">, locale: Locale): SitePhoto[] {
  const all = [...detail.photos, ...detail.roomTypes.flatMap((room) => room.photos)];
  const seen = new Set<string>();
  return all.filter((photo) => !seen.has(photo.src) && seen.add(photo.src)).map((photo) => sitePhoto(photo, locale));
}
