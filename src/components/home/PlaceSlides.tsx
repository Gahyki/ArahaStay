import Image from "next/image";
import { Slides } from "@/components/ui/Slides";
import type { PlacePhotoView } from "@/lib/site-photos";

type Props = { photos: PlacePhotoView[]; label: string; previous: string; next: string };

// The home page's neighborhood, one photo at a time (the building's page shows them in a row: PlacePhotos). Only a
// build with the property's own photos has any; otherwise this renders nothing.
export function PlaceSlides({ photos, label, previous, next }: Props) {
  if (photos.length === 0) return null;
  return (
    <div data-place-photos>
      <Slides
        label={label}
        previous={previous}
        next={next}
        items={photos.map((photo) => ({
          id: photo.src,
          node: (
            <figure>
              <div className="relative aspect-[3/2] overflow-hidden rounded bg-sand-100 md:aspect-[21/9]">
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes="(min-width: 1152px) 1120px, 100vw"
                  placeholder={photo.blurDataURL ? "blur" : "empty"}
                  blurDataURL={photo.blurDataURL ?? undefined}
                  className="object-cover"
                />
              </div>
              <figcaption className="mt-3 text-center text-xs tracking-wide text-ink-600">{photo.caption}</figcaption>
            </figure>
          ),
        }))}
      />
    </div>
  );
}
