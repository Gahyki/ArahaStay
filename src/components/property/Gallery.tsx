import Image from "next/image";
import type { SitePhoto } from "./photo";

// Phones swipe through every photo; from md up a grid shows the first 5 (or 3, or 1) with the cover large.
const layouts = {
  5: {
    grid: "md:grid-cols-4 md:grid-rows-2",
    first: "md:col-span-2 md:row-span-2",
    sizes: [
      "(min-width: 1152px) 544px, (min-width: 768px) 50vw, 85vw",
      "(min-width: 1152px) 272px, (min-width: 768px) 25vw, 85vw",
    ],
  },
  3: {
    grid: "md:grid-cols-3 md:grid-rows-2",
    first: "md:col-span-2 md:row-span-2",
    sizes: [
      "(min-width: 1152px) 725px, (min-width: 768px) 67vw, 85vw",
      "(min-width: 1152px) 363px, (min-width: 768px) 33vw, 85vw",
    ],
  },
  1: { grid: "md:grid-cols-1 md:grid-rows-1", first: "", sizes: ["(min-width: 1152px) 1088px, 100vw", "85vw"] },
} as const;

export function Gallery({ photos, label }: { photos: SitePhoto[]; label: string }) {
  if (photos.length === 0) return null;
  const shown = photos.length >= 5 ? 5 : photos.length >= 3 ? 3 : 1;
  const layout = layouts[shown];
  return (
    <section aria-label={label}>
      <ul
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the phone strip scrolls, and browsers that do not focus scrollers themselves leave keyboards out
        tabIndex={0}
        className={`-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:px-6 md:mx-0 md:grid md:h-[28rem] md:overflow-visible md:px-0 ${layout.grid}`}
      >
        {photos.map((photo, index) => (
          <li
            key={photo.src}
            className={`relative aspect-[4/3] w-[85%] shrink-0 snap-start overflow-hidden rounded-2xl bg-sand-100 only:w-full md:aspect-auto md:w-auto ${index === 0 ? layout.first : ""} ${index >= shown ? "md:hidden" : ""}`}
          >
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              preload={index === 0}
              fetchPriority={index === 0 ? "high" : undefined}
              sizes={layout.sizes[index === 0 ? 0 : 1]}
              placeholder={photo.blurDataURL ? "blur" : "empty"}
              blurDataURL={photo.blurDataURL ?? undefined}
              className="object-cover"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
