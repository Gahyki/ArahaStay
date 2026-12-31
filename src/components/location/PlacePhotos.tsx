import Image from "next/image";
import type { PlacePhotoView } from "@/lib/site-photos";

// The neighborhood in the property's own photos, above its map: phones swipe through them, md up shows a row.
// Only a build with the property's own photos has any (src/lib/site-photos); otherwise this renders nothing.
export function PlacePhotos({ photos }: { photos: PlacePhotoView[] }) {
  if (photos.length === 0) return null;
  return (
    <ul
      // biome-ignore lint/a11y/noNoninteractiveTabindex: the phone strip scrolls, and browsers that do not focus scrollers themselves leave keyboards out
      tabIndex={0}
      data-place-photos
      className="scroller -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0"
    >
      {photos.map((photo) => (
        <li key={photo.src} className="w-[75%] shrink-0 snap-start only:w-full md:w-auto">
          <figure>
            <div className="relative aspect-[3/2] overflow-hidden rounded bg-sand-100">
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                sizes="(min-width: 1152px) 355px, (min-width: 768px) 33vw, 75vw"
                placeholder={photo.blurDataURL ? "blur" : "empty"}
                blurDataURL={photo.blurDataURL ?? undefined}
                className="object-cover"
              />
            </div>
            <figcaption className="mt-3 text-xs tracking-wide text-ink-600">{photo.caption}</figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
