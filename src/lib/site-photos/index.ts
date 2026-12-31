import type { Locale } from "@gahyki/thehotel/client";
import type { PhotoView, PropertyDetail } from "@gahyki/thehotel/search";
import manifest from "site-photos-manifest";
import type { SitePhoto } from "@/components/property/photo";
import { localize } from "@/i18n/hotel";
import { photos } from "@/lib/photos";
import { type OwnPhoto, parseSitePhotos, type SitePhotos } from "./manifest";

// Server only: the manifest is bundled into whatever imports this.

/** The property's own photos when this build had public/photos/site (npm run photos:import), else none. */
export const sitePhotos: SitePhotos = parseSitePhotos(manifest);

const view = ({ src, width, height, alt }: OwnPhoto): PhotoView => ({ src, width, height, alt });

/** A listed or found property with its own cover (its gallery's first photo) when the build has one. */
export function withOwnCover<T extends { slug: string; photo: PhotoView | null }>(property: T, own = sitePhotos): T {
  const cover = own.properties[property.slug]?.gallery[0];
  return cover ? { ...property, photo: view(cover) } : property;
}

/** The property's own gallery and room photos where the build has them; every other slot keeps TheHotel's. */
export function withOwnPhotos<T extends Pick<PropertyDetail, "slug" | "photos" | "roomTypes">>(
  detail: T,
  own = sitePhotos,
): T {
  const slots = own.properties[detail.slug];
  if (!slots) return detail;
  return {
    ...detail,
    photos: slots.gallery.length > 0 ? slots.gallery.map(view) : detail.photos,
    roomTypes: detail.roomTypes.map((room) => {
      const photo = slots.rooms[room.code];
      return photo ? { ...room, photos: [view(photo)] } : room;
    }),
  };
}

export type PlacePhotoView = SitePhoto & { caption: string };

/** The neighborhood photos shown with a property's map; none for a property without its own. */
export function placePhotos(slug: string, locale: Locale, own = sitePhotos): PlacePhotoView[] {
  return (own.properties[slug]?.places ?? []).map(({ photo, caption }) => ({
    src: photo.src,
    width: photo.width,
    height: photo.height,
    alt: localize(photo.alt, locale),
    blurDataURL: photo.blurDataURL,
    caption: localize(caption, locale),
  }));
}

const placeholderBlur = new Map(Object.values(photos).map((photo) => [photo.src, photo.blurDataURL]));

/** The blur of a photo the site ships (a placeholder or the property's own); null for any other. */
export function blurDataURLOf(src: string, own = sitePhotos): string | null {
  return placeholderBlur.get(src) ?? own.all.find((photo) => photo.src === src)?.blurDataURL ?? null;
}
