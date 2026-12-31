import Image from "next/image";
import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";
import { heroSizes } from "./sizes";

type Props = {
  /** position: CSS object-position, for a photo whose subject is off center. */
  photo: { src: string; width: number; height: number; blurDataURL: string; position?: string };
  alt: string;
  /** A short line over the headline: where the stay is. */
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  // The search (#search): the booking bar with its button, then the booking steps.
  search: ReactNode;
  steps?: ReactNode;
};

// One photo, then the words and the booking bar on the sand beneath it: no text over the photo, so no scrim, and the
// headline and the bar are always above the fold (the photo's box gives way on short screens).
export function HeroLayout({ photo, alt, eyebrow, title, subtitle, search, steps }: Props) {
  return (
    <section aria-labelledby="hero-title">
      <div className="relative h-[clamp(6rem,min(36svh,calc(100svh-29.5rem)),21rem)] overflow-hidden bg-sand-100 md:mx-6 md:mt-2 md:h-[clamp(18rem,calc(100svh-24rem),36rem)] md:rounded lg:mx-10">
        <Image
          src={photo.src}
          alt={alt}
          fill
          preload
          fetchPriority="high"
          sizes={heroSizes(photo)}
          placeholder="blur"
          blurDataURL={photo.blurDataURL}
          className="object-cover"
          style={photo.position ? { objectPosition: photo.position } : undefined}
        />
      </div>
      <Container className="pt-7 md:pt-12">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between md:gap-16">
          <div className="min-w-0">
            {eyebrow && <p className="eyebrow text-ink-600">{eyebrow}</p>}
            <h1
              id="hero-title"
              className="mt-2.5 max-w-2xl font-display text-[1.875rem] leading-[1.15] text-balance text-ink-900 cjk:text-[1.5rem] cjk:leading-snug md:mt-3 md:text-[2.875rem] md:cjk:text-[2.125rem]"
            >
              {title}
            </h1>
          </div>
          {subtitle && (
            <p className="lede max-w-sm shrink-0 text-sm text-ink-600 md:pb-1.5 md:text-[0.9375rem]">{subtitle}</p>
          )}
        </div>
        <div id="search" className="mt-6 scroll-mt-24 md:mt-10">
          {search}
          {steps && <div className="mt-4 flex justify-center md:justify-start md:px-6">{steps}</div>}
        </div>
      </Container>
    </section>
  );
}
