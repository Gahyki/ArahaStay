import { type HotelError, isHotelError, type Stay } from "@gahyki/thehotel";
import { formatDate } from "@gahyki/thehotel/client";
import { nightsBetween } from "@gahyki/thehotel/dates";
import { getPropertyDetail, type PropertySummary, type SearchResult, searchProperties } from "@gahyki/thehotel/search";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { StepIndicator } from "@/components/booking/StepIndicator";
import { searchBounds } from "@/components/search/bounds";
import { readSearch, type SearchIssue, searchHref } from "@/components/search/query";
import { ResultCard, UnavailableResult } from "@/components/search/ResultCard";
import { resultCard, unavailableCards } from "@/components/search/results";
import { SearchForm } from "@/components/search/SearchForm";
import { SearchSkeleton } from "@/components/search/SearchSkeleton";
import { StayCard } from "@/components/search/StayCard";
import { tierChoices } from "@/components/search/tiers";
import { Container } from "@/components/ui/Container";
import { errorMessage, localize } from "@/i18n/hotel";
import { redirect } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { buildingSearchHref } from "@/lib/site-mode";
import { withOwnCover } from "@/lib/site-photos";
import { occupancyOf, param, readStayQuery, type StayQuery } from "@/lib/stay-query";
import { hotel } from "@/server/hotel";
import { listing as propertyListing, siteMode } from "@/server/site-mode";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("search.meta");
  // Result pages are one per date range: keep them out of search engines.
  return { title: t("title"), robots: { index: false, follow: true } };
}

type Outcome =
  | { kind: "issues"; issues: SearchIssue[] }
  | { kind: "noDates" }
  | { kind: "results"; result: SearchResult }
  | { kind: "error"; message: string };

type Params = Awaited<PageProps<"/[locale]/search">["searchParams"]>;

export default async function SearchPage({ searchParams }: PageProps<"/[locale]/search">) {
  const params = await searchParams;
  const locale = (await getLocale()) as Locale;
  // One building: its page is the search (dates and rooms in one place), so nothing here would add to it. Decided
  // before anything is sent, so the answer is a 307: a loading.tsx here would stream first and redirect in the browser.
  const mode = await siteMode();
  if (mode.kind === "single") redirect({ href: buildingSearchHref(mode.slug, params), locale });
  // Keyed by the query, so every new search shows the skeleton at once, as the button press must answer.
  return (
    <Suspense key={JSON.stringify(params)} fallback={<SearchSkeleton />}>
      <SearchContent params={params} locale={locale} />
    </Suspense>
  );
}

async function SearchContent({ params, locale }: { params: Params; locale: Locale }) {
  const t = await getTranslations("search");
  const now = hotel.clock.now();
  const bounds = searchBounds(now, hotel.settings);

  // The stay needs no database to check, so the search runs beside the listing (regions, fallback cards).
  const stay = readStayQuery(params, { now, settings: hotel.settings });
  const [{ listing, tiers }, searched] = await Promise.all([
    propertyListing().then(async (listing) => {
      // The tier field offers the first building's own ladder; TheHotel matches other buildings by class.
      const first = listing.properties[0];
      return { listing, tiers: first ? (await getPropertyDetail(hotel, { id: first.id })).tiers : [] };
    }),
    stay.query.stay && stay.issues.length === 0 ? search(stay.query.stay, stay.query, param(params, "region")) : null,
  ]);
  const regions = regionsOf(listing.properties, locale);
  const { query, issues } = readSearch(
    params,
    stay,
    regions.map((region) => region.code),
  );
  const outcome: Outcome =
    issues.length > 0
      ? { kind: "issues", issues }
      : !searched
        ? { kind: "noDates" }
        : isHotelError(searched)
          ? fromError(searched, locale)
          : { kind: "results", result: searched };
  const listed = listing.properties
    .filter((property) => !query.region || property.region.code === query.region)
    .map((property) => withOwnCover(property));
  const stayQuery: StayQuery = { stay: query.stay, guests: query.guests, rooms: query.rooms, tier: query.tier };

  return (
    <>
      <div className="border-b border-sand-200 bg-sand-100">
        <Container className="py-6 md:py-8">
          <StepIndicator current={1} />
          <h1 className="mt-4 font-display text-[1.75rem] leading-tight text-balance text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]">
            {t("results.title")}
          </h1>
          <div className="mt-4">
            <SearchForm
              key={`${searchHref("/search", query)}|${outcome.kind === "issues" ? JSON.stringify(outcome.issues) : ""}`}
              action="/search"
              defaults={query}
              today={bounds.today}
              horizonDays={bounds.horizonDays}
              maxNights={bounds.maxNights}
              maxRooms={bounds.maxRooms}
              regions={regions}
              tiers={tierChoices(tiers, locale)}
              issues={outcome.kind === "issues" ? outcome.issues : []}
            />
          </div>
        </Container>
      </div>
      <Container className="py-8 md:py-10">
        {outcome.kind === "issues" && (
          <p className="rounded-2xl bg-sand-100 px-4 py-3 font-medium text-ink-900">{t("results.checkFields")}</p>
        )}
        {outcome.kind === "error" && (
          <p className="rounded-2xl bg-sand-100 px-4 py-3 font-medium text-ink-900">{outcome.message}</p>
        )}
        {outcome.kind === "noDates" && (
          <section aria-labelledby="pick-dates">
            <h2 id="pick-dates" className="font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem]">
              {t("results.pickDates")}
            </h2>
            <StayGrid properties={listed} query={stayQuery} cta={t("results.seeStay")} />
          </section>
        )}
        {outcome.kind === "results" && (
          <Results result={outcome.result} listed={listed} query={stayQuery} locale={locale} />
        )}
      </Container>
    </>
  );
}

async function Results({
  result,
  listed,
  query,
  locale,
}: {
  result: SearchResult;
  listed: PropertySummary[];
  query: StayQuery;
  locale: Locale;
}) {
  const t = await getTranslations("search.results");
  const cards = result.hits.map((hit) => resultCard(withOwnCover(hit), locale));
  const unavailable = unavailableCards(listed, cards, locale);
  const nights = nightsBetween(result.stay.checkIn, result.stay.checkOut);
  return (
    <section aria-labelledby="results-count" className="flex flex-col gap-6">
      <div>
        <h2 id="results-count" className="font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem]">
          {t("count", { count: cards.length })}
        </h2>
        <p className="text-ink-600" data-summary>
          {t("summary", {
            checkIn: formatDate(result.stay.checkIn, locale),
            checkOut: formatDate(result.stay.checkOut, locale),
            nights,
            guests: query.guests,
            rooms: query.rooms,
          })}
        </p>
      </div>
      {cards.length === 0 && <p className="text-ink-900">{t("none")}</p>}
      {cards.map((card, index) => (
        <ResultCard
          key={card.slug}
          first={index === 0}
          card={card}
          href={`${searchHref(`/stays/${card.slug}`, query)}#rooms`}
          nights={nights}
          guests={query.guests}
        />
      ))}
      {unavailable.length > 0 && (
        <div>
          <h2 className="font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem]">
            {t("unavailableTitle")}
          </h2>
          <ul className="mt-3 flex flex-col gap-3">
            {unavailable.map((card) => (
              <UnavailableResult
                key={card.slug}
                card={card}
                href={`${searchHref(`/stays/${card.slug}`, query)}#rooms`}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function StayGrid({ properties, query, cta }: { properties: PropertySummary[]; query: StayQuery; cta: string }) {
  return (
    <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {properties.map((property, index) => (
        <li key={property.slug}>
          <StayCard
            property={property}
            href={searchHref(`/stays/${property.slug}`, query)}
            cta={cta}
            first={index === 0}
            brief
          />
        </li>
      ))}
    </ul>
  );
}

async function search(stay: Stay, query: StayQuery, region: string | null): Promise<SearchResult | HotelError> {
  try {
    return await searchProperties(hotel, {
      stay,
      occupancy: occupancyOf(query),
      minTier: query.tier ?? undefined,
      region: region ?? undefined,
    });
  } catch (error) {
    if (isHotelError(error)) return error;
    throw error;
  }
}

function fromError(error: HotelError, locale: Locale): Outcome {
  const issues = error.details.issues ?? [];
  return issues.length > 0 ? { kind: "issues", issues } : { kind: "error", message: errorMessage(error.code, locale) };
}

function regionsOf(properties: readonly PropertySummary[], locale: Locale) {
  const regions = new Map<string, string>();
  for (const property of properties) regions.set(property.region.code, localize(property.region.name, locale));
  return [...regions].map(([code, name]) => ({ code, name }));
}
