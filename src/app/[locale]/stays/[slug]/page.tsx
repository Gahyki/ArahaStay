import { listReviews, type RatingSummary } from "@gahyki/thehotel/search";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cache, Suspense } from "react";
import { StepIndicator } from "@/components/booking/StepIndicator";
import { LocationMap } from "@/components/location/LocationMap";
import { PlacePhotos } from "@/components/location/PlacePhotos";
import { AmenityList } from "@/components/property/AmenityList";
import { Gallery } from "@/components/property/Gallery";
import { PropertyFacts } from "@/components/property/PropertyFacts";
import { galleryPhotos } from "@/components/property/photo";
import { tierLadder } from "@/components/property/property-view";
import { TierLadder } from "@/components/property/TierLadder";
import { RatingBadge } from "@/components/reviews/RatingBadge";
import { ReviewList } from "@/components/reviews/ReviewList";
import { BookingSelection } from "@/components/rooms/BookingSelection";
import { holdStayOf } from "@/components/rooms/hold-request";
import { RoomsSection } from "@/components/rooms/RoomsSection";
import { defaultPlanId, noRoomReason, roomCards, selectablePlans } from "@/components/rooms/room-view";
import { StayBar } from "@/components/rooms/StayBar";
import { stayShortText, stayValues } from "@/components/rooms/stay-view";
import { ownMinTier, roomTypesFrom } from "@/components/rooms/tier-filter";
import { searchBounds } from "@/components/search/bounds";
import { searchHref } from "@/components/search/query";
import { SearchForm } from "@/components/search/SearchForm";
import { tierChoices } from "@/components/search/tiers";
import { Container } from "@/components/ui/Container";
import { MobileBottomBar } from "@/components/ui/MobileBottomBar";
import { errorMessage, localize } from "@/i18n/hotel";
import type { Locale } from "@/i18n/routing";
import { japaneseAddress } from "@/lib/address";
import { zonedTimeParts } from "@/lib/hotel-time";
import { placePhotos, withOwnPhotos } from "@/lib/site-photos";
import { occupancyOf, stayHref } from "@/lib/stay-query";
import { hotel } from "@/server/hotel";
import { loadStayPage } from "./load";

type Props = PageProps<"/[locale]/stays/[slug]">;
type Search = Awaited<Props["searchParams"]>;

// One read per request for the page and its metadata (cache keys on the slug and the query string).
const load = cache(async (slug: string, search: string) => {
  const page = (await loadStayPage(hotel, slug, search)) ?? notFound();
  return { ...page, detail: withOwnPhotos(page.detail) };
});

function queryString(search: Search): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(search)) for (const one of [value ?? []].flat()) params.append(name, one);
  return params.toString();
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const { detail } = await load(slug, queryString(await searchParams));
  const lang = locale as Locale;
  const name = localize(detail.name, lang);
  const brand = (await getTranslations({ locale: lang, namespace: "common" }))("brand");
  // The layout's template adds the brand; a name that starts with it already has it.
  return { title: name.startsWith(brand) ? { absolute: name } : name, description: localize(detail.tagline, lang) };
}

export default async function StayPage({ params, searchParams }: Props) {
  const { locale: param, slug } = await params;
  const locale = param as Locale;
  setRequestLocale(locale);
  const { now, query, issues, detail, units } = await load(slug, queryString(await searchParams));
  const t = await getTranslations("stays");

  // The building's own minimum tier, from its form or the URL: that tier and better (tier-filter.ts).
  const minTier = ownMinTier(detail.tiers, query.tier);
  const shown = roomTypesFrom(detail, minTier);
  const action = `/stays/${detail.slug}`;
  const rooms = roomCards(shown, {
    locale,
    t,
    now,
    occupancy: query.stay ? occupancyOf(query) : null,
    units,
    roomsHref: (count) => `${stayHref(action, { ...query, rooms: count })}#rooms`,
  });
  const unavailable = noRoomReason(rooms);
  const chosen = query.stay ? { ...query, stay: query.stay } : null;
  const name = localize(detail.name, locale);
  const bounds = searchBounds(now, hotel.settings);

  return (
    <BookingSelection plans={selectablePlans(rooms)} defaultPlanId={defaultPlanId(rooms)} stay={holdStayOf(query)}>
      <Container className="space-y-10 py-6 md:space-y-14 md:py-10">
        <header className="space-y-3">
          <p className="eyebrow text-ink-600">
            {t("header.place", {
              area: localize(detail.area.name, locale),
              region: localize(detail.region.name, locale),
            })}
          </p>
          <h1 className="font-display text-[2.25rem] leading-[1.1] text-balance text-ink-900 cjk:text-[1.75rem] cjk:leading-snug md:text-[3rem] md:cjk:text-[2.25rem]">
            {name}
          </h1>
          <p className="lede max-w-xl text-[0.9375rem] text-ink-600">{localize(detail.tagline, locale)}</p>
          <div className="max-w-sm">
            <RatingBadge rating={detail.rating} />
          </div>
        </header>

        <Gallery photos={galleryPhotos(detail, locale)} label={t("gallery.label", { name })} />

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
          <section aria-labelledby="about-title" className="space-y-8">
            <div className="space-y-3">
              <h2
                id="about-title"
                className="font-display text-[1.75rem] leading-tight text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]"
              >
                {t("about.title")}
              </h2>
              <p className="max-w-prose text-pretty text-ink-900">{localize(detail.description, locale)}</p>
            </div>
            <div className="space-y-4" id="amenities">
              <h3 className="eyebrow text-ink-600">{t("amenities.title")}</h3>
              <AmenityList
                amenities={detail.amenities.map((amenity) => ({
                  code: amenity.code,
                  icon: amenity.icon,
                  name: localize(amenity.name, locale),
                }))}
              />
            </div>
          </section>
          <div className="space-y-8">
            <section aria-labelledby="facts-title" className="space-y-4">
              <h2
                id="facts-title"
                className="font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem]"
              >
                {t("facts.title")}
              </h2>
              <PropertyFacts
                address={japaneseAddress(detail.address)}
                romanized={detail.address.forms?.en ?? null}
                checkIn={zonedTimeParts(detail.checkInTime, detail.timezone, locale)}
                checkOut={zonedTimeParts(detail.checkOutTime, detail.timezone, locale)}
              />
            </section>
            <section aria-labelledby="tiers-title" className="space-y-3">
              <div>
                <h2
                  id="tiers-title"
                  className="font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem]"
                >
                  {t("tiers.title")}
                </h2>
                <p className="mt-1 text-sm text-ink-600">{t("tiers.intro")}</p>
              </div>
              <TierLadder tiers={tierLadder(shown, locale)} />
            </section>
          </div>
        </div>

        <RoomsSection
          rooms={rooms}
          stay={
            chosen
              ? t.rich("rooms.stay", {
                  ...stayValues(chosen, locale),
                  date: (date) => <span className="whitespace-nowrap">{date}</span>,
                })
              : null
          }
          unavailable={unavailable}
          issues={[...new Set(issues)].map((code) => errorMessage(code, locale))}
          holdMinutes={hotel.settings.holdMinutes}
          filter={
            minTier && {
              tier: localize(minTier.name, locale),
              allHref: `${stayHref(action, { ...query, tier: null })}#rooms`,
            }
          }
          stepIndicator={<StepIndicator current={2} />}
          searchForm={
            <SearchForm
              key={searchHref(action, query)}
              action={action}
              defaults={query}
              today={bounds.today}
              horizonDays={bounds.horizonDays}
              maxNights={bounds.maxNights}
              maxRooms={bounds.maxRooms}
              tiers={tierChoices(detail.tiers, locale)}
            />
          }
        />

        <section aria-labelledby="location-title" className="space-y-4">
          <h2
            id="location-title"
            className="font-display text-[1.75rem] leading-tight text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]"
          >
            {t("location.title")}
          </h2>
          <PlacePhotos photos={placePhotos(detail.slug, locale)} />
          <LocationMap name={name} location={detail.location} places={detail.nearby} />
        </section>

        <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-20 space-y-4">
          <h2
            id="reviews-title"
            className="font-display text-[1.75rem] leading-tight text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]"
          >
            {t("reviews.title")}
          </h2>
          <Suspense fallback={<div aria-hidden="true" className="h-48 animate-pulse rounded-2xl bg-sand-100" />}>
            <PropertyReviews propertyId={detail.id} rating={detail.rating} />
          </Suspense>
        </section>
      </Container>

      <MobileBottomBar>
        <StayBar dates={chosen ? stayShortText(chosen, locale, t) : null} unavailable={unavailable} />
      </MobileBottomBar>
    </BookingSelection>
  );
}

const REVIEWS = 6;

// Streams in after the rooms: the page's prices never wait for reviews.
async function PropertyReviews({ propertyId, rating }: { propertyId: string; rating: RatingSummary | null }) {
  const reviews = await listReviews(hotel, propertyId, { order: "top", limit: REVIEWS });
  return <ReviewList reviews={reviews} rating={rating} labelledBy="reviews-title" />;
}
