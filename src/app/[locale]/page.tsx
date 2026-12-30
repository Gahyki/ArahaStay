import { type Locale, localize } from "@gahyki/thehotel/client";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";
import { HeroLayout } from "@/components/hero/HeroLayout";
import { DirectPerks } from "@/components/home/DirectPerks";
import { LocationStory } from "@/components/home/LocationStory";
import { SocialProof, SocialProofSkeleton } from "@/components/home/SocialProof";
import { SectionSkeleton, StaysSection } from "@/components/home/StaysSection";
import { searchBounds } from "@/components/search/bounds";
import { SearchForm } from "@/components/search/SearchForm";
import { Button } from "@/components/ui/Button";
import { ClientMessages } from "@/i18n/ClientMessages";
import { photos } from "@/lib/photos";
import { sitePhotos } from "@/lib/site-photos";
import { readStayQuery } from "@/lib/stay-query";
import { hotel } from "@/server/hotel";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home.meta");
  return { title: { absolute: t("title") }, description: t("description") };
}

const HERO_FORM = "hero-search";

// <w>…</w> in a headline keeps a phrase on one line (Japanese has no spaces to break at).
const phrase = (chunks: ReactNode) => <span className="inline-block">{chunks}</span>;

// The hero and its date picker need no database, so they paint first; the rest streams in.
export default async function HomePage({ searchParams }: PageProps<"/[locale]">) {
  const t = await getTranslations("home.hero");
  const alt = await getTranslations("photos");
  const own = sitePhotos.hero;
  const locale = (await getLocale()) as Locale;
  const now = hotel.clock.now();
  const bounds = searchBounds(now, hotel.settings);
  // A stay in the URL (e.g. after switching language) fills the form; anything invalid is just left out.
  const { query } = readStayQuery(await searchParams, { now, settings: hotel.settings });
  return (
    <>
      <HeroLayout
        photo={own ? { ...own.photo, position: own.position } : photos.arahaBeach}
        alt={own ? localize(own.photo.alt, locale) : alt("arahaBeach")}
        deepScrim={own !== null}
        title={t.rich("title", { w: phrase })}
        subtitle={t.rich("subtitle", { w: phrase })}
        datePicker={
          <ClientMessages areas={["search"]}>
            <SearchForm
              id={HERO_FORM}
              submit="outside"
              action="/search"
              defaults={query}
              today={bounds.today}
              horizonDays={bounds.horizonDays}
              maxNights={bounds.maxNights}
              maxRooms={bounds.maxRooms}
            />
          </ClientMessages>
        }
        cta={
          <Button type="submit" form={HERO_FORM} size="lg" className="w-full md:w-auto">
            {t("checkAvailability")}
          </Button>
        }
        socialProof={
          <Suspense fallback={<SocialProofSkeleton />}>
            <SocialProof />
          </Suspense>
        }
      />
      <DirectPerks />
      <Suspense fallback={<SectionSkeleton />}>
        <StaysSection query={query} />
      </Suspense>
      <Suspense fallback={<SectionSkeleton />}>
        <LocationStory />
      </Suspense>
    </>
  );
}
