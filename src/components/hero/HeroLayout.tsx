import Image from "next/image";
import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";
import type { Photo } from "@/lib/photos";

type Props = {
  photo: Photo;
  alt: string;
  title: ReactNode;
  subtitle?: ReactNode;
  // The search panel: dates first, then the primary CTA. Anchored as #search for every "Book direct" link.
  datePicker: ReactNode;
  cta: ReactNode;
  socialProof: ReactNode;
};

export function HeroLayout({ photo, alt, title, subtitle, datePicker, cta, socialProof }: Props) {
  return (
    <section aria-labelledby="hero-title">
      <div className="relative isolate flex min-h-[36rem] items-end overflow-hidden md:min-h-[42rem]">
        <Image
          src={photo.src}
          alt={alt}
          fill
          preload
          sizes="100vw"
          placeholder="blur"
          blurDataURL={photo.blurDataURL}
          className="-z-10 object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-linear-to-t from-ink-900/90 via-ink-900/55 to-ink-900/10"
        />
        <Container className="on-dark pt-28 pb-8 text-white [text-shadow:0_1px_16px_rgb(29_43_47/0.45)] md:pb-12">
          <h1 id="hero-title" className="max-w-3xl text-4xl leading-tight font-bold text-balance md:text-6xl">
            {title}
          </h1>
          {subtitle && <p className="mt-4 max-w-2xl text-lg text-pretty text-white md:text-xl">{subtitle}</p>}
          <div
            id="search"
            className="mt-8 flex scroll-mt-24 [text-shadow:none] flex-col gap-3 rounded-3xl bg-white p-3 text-ink-900 shadow-lift [--color-focus:var(--color-lagoon-900)] md:flex-row md:items-center md:p-4"
          >
            <div className="min-w-0 flex-1">{datePicker}</div>
            <div className="shrink-0">{cta}</div>
          </div>
        </Container>
      </div>
      <div className="border-b border-sand-200 bg-white">
        <Container className="py-6">{socialProof}</Container>
      </div>
    </section>
  );
}
