import type { Locale } from "@gahyki/thehotel/client";
import type { PhotoView, PropertyDetail } from "@gahyki/thehotel/search";
import { localize } from "@/i18n/hotel";
import { blurDataURLOf } from "@/lib/site-photos";

export interface SitePhoto {
  src: string;
  width: number;
  height: number;
  alt: string;
  /** From the placeholder or own-photo manifest; null for a photo neither lists. */
  blurDataURL: string | null;
}

export function sitePhoto(photo: PhotoView, locale: Locale): SitePhoto {
  return {
    src: photo.src,
    width: photo.width,
    height: photo.height,
    alt: localize(photo.alt, locale),
    blurDataURL: blurDataURLOf(photo.src),
  };
}

/** The property's own photos first (the cover leads), then each room type's, each photo once. */
export function galleryPhotos(detail: Pick<PropertyDetail, "photos" | "roomTypes">, locale: Locale): SitePhoto[] {
  const all = [...detail.photos, ...detail.roomTypes.flatMap((room) => room.photos)];
  const seen = new Set<string>();
  return all.filter((photo) => !seen.has(photo.src) && seen.add(photo.src)).map((photo) => sitePhoto(photo, locale));
}
