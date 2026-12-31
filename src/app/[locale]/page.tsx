import type { Locale } from "@gahyki/thehotel/client";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";
import { StepIndicator } from "@/components/booking/StepIndicator";
import { HeroLayout } from "@/components/hero/HeroLayout";
import { LocationStory } from "@/components/home/LocationStory";
import { SocialProof, SocialProofSkeleton } from "@/components/home/SocialProof";
import { SectionSkeleton, StaysSection } from "@/components/home/StaysSection";
import { searchBounds } from "@/components/search/bounds";
import { SearchForm } from "@/components/search/SearchForm";
import { ClientMessages } from "@/i18n/ClientMessages";
import { localize } from "@/i18n/hotel";
import { photos } from "@/lib/photos";
import { MULTI, searchTarget } from "@/lib/site-mode";
import { sitePhotos } from "@/lib/site-photos";
import { readStayQuery } from "@/lib/stay-query";
import { hotel } from "@/server/hotel";
import { siteMode } from "@/server/site-mode";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("home.meta");
  return { title: { absolute: t("title") }, description: t("description") };
}

const HERO_FORM = "hero-search";

// <w>…</w> in a headline keeps a phrase on one line (Japanese has no spaces to break at).
const phrase = (chunks: ReactNode) => <span className="inline-block">{chunks}</span>;

// The hero and its date picker need no database, so they paint first; then the rooms (or buildings), the reviews and
// the neighborhood stream in, each in its own place. Where the form leads (the building's rooms, or the search) streams
// in once the listing is read: until then, and if it fails, the search.
export default async function HomePage({ searchParams }: PageProps<"/[locale]">) {
  const t = await getTranslations("home.hero");
  const alt = await getTranslations("photos");
  const own = sitePhotos.hero;
  const locale = (await getLocale()) as Locale;
  const now = hotel.clock.now();
  const bounds = searchBounds(now, hotel.settings);
  // A stay in the URL (e.g. after switching language) fills the form; anything invalid is just left out.
  const { query } = readStayQuery(await searchParams, { now, settings: hotel.settings });
  const fallback = searchTarget(MULTI);
  return (
    <>
      <HeroLayout
        photo={own ? { ...own.photo, position: own.position } : photos.arahaBeach}
        alt={own ? localize(own.photo.alt, locale) : alt("arahaBeach")}
        eyebrow={t("eyebrow")}
        title={t.rich("title", { w: phrase })}
        subtitle={t.rich("subtitle", { w: phrase })}
        search={
          <ClientMessages areas={["search"]}>
            <SearchForm
              id={HERO_FORM}
              look="bar"
              submitLabel={t("checkAvailability")}
              action={fallback.path}
              hash={fallback.hash}
              target={siteMode().then(searchTarget)}
              defaults={query}
              today={bounds.today}
              horizonDays={bounds.horizonDays}
              maxNights={bounds.maxNights}
              maxRooms={bounds.maxRooms}
            />
          </ClientMessages>
        }
        steps={<StepIndicator current={1} />}
      />
      <Suspense fallback={<SectionSkeleton />}>
        <StaysSection query={query} />
      </Suspense>
      <Suspense fallback={<SocialProofSkeleton />}>
        <SocialProof />
      </Suspense>
      <Suspense fallback={<SectionSkeleton />}>
        {/* The hero's photo is not shown again among the neighborhood's. */}
        <LocationStory hide={own?.photo.src ?? null} />
      </Suspense>
    </>
  );
}
