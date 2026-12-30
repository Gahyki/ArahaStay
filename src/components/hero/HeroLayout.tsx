import Image from "next/image";
import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";

type Props = {
  /** position: CSS object-position, for a photo whose subject is off center. */
  photo: { src: string; blurDataURL: string; position?: string };
  alt: string;
  /** Darker higher up, for the property's own photo: its bright walls drop phone text below WCAG AA otherwise. */
  deepScrim?: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  // The search panel (#search): the booking steps, dates, then the primary CTA.
  steps?: ReactNode;
  datePicker: ReactNode;
  cta: ReactNode;
  socialProof: ReactNode;
};

export function HeroLayout({
  photo,
  alt,
  title,
  subtitle,
  steps,
  datePicker,
  cta,
  socialProof,
  deepScrim = false,
}: Props) {
  return (
    <section aria-labelledby="hero-title">
      <div className="relative isolate flex min-h-[36rem] items-end overflow-hidden md:min-h-[42rem]">
        <Image
          src={photo.src}
          alt={alt}
          fill
          preload
          fetchPriority="high"
          // Phones draw the photo wider than the screen; a file that wide costs more than it shows (docs/ui.md).
          sizes="100vw"
          placeholder="blur"
          blurDataURL={photo.blurDataURL}
          className="-z-10 object-cover"
          style={photo.position ? { objectPosition: photo.position } : undefined}
        />
        <div
          aria-hidden="true"
          data-scrim={deepScrim ? "deep" : "light"}
          className={`absolute inset-0 -z-10 bg-linear-to-t ${deepScrim ? "from-ink-900/90 via-ink-900/70 via-60% to-ink-900/40" : "from-ink-900/90 via-ink-900/55 to-ink-900/10"}`}
        />
        <Container className="on-dark pt-28 pb-8 text-white [text-shadow:0_1px_16px_rgb(29_43_47/0.45)] md:pb-12">
          <h1 id="hero-title" className="max-w-3xl text-4xl leading-tight font-bold text-balance md:text-6xl">
            {title}
          </h1>
          {subtitle && <p className="mt-4 max-w-2xl text-lg text-pretty text-white md:text-xl">{subtitle}</p>}
          <div
            id="search"
            className="mt-8 flex scroll-mt-24 [text-shadow:none] flex-col gap-3 rounded-3xl bg-white p-3 text-ink-900 shadow-lift [--color-focus:var(--color-lagoon-900)] md:p-4"
          >
            {steps && <div className="px-1 pt-1">{steps}</div>}
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">{datePicker}</div>
              <div className="shrink-0">{cta}</div>
            </div>
          </div>
        </Container>
      </div>
      <div className="border-b border-sand-200 bg-white">
        <Container className="py-6">{socialProof}</Container>
      </div>
    </section>
  );
}
