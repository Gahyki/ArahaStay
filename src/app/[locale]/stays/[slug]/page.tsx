import { errorMessage, formatHotelTime, isHotelError, localize } from "@gahyki/thehotel/client";
import { getPropertyDetail } from "@gahyki/thehotel/search";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cache } from "react";
import { SlotPlaceholder } from "@/components/hero/SlotPlaceholder";
import { AmenityList } from "@/components/property/AmenityList";
import { Gallery } from "@/components/property/Gallery";
import { PropertyFacts } from "@/components/property/PropertyFacts";
import { galleryPhotos } from "@/components/property/photo";
import { japaneseAddress, tierLadder } from "@/components/property/property-view";
import { TierLadder } from "@/components/property/TierLadder";
import { BookingSelection } from "@/components/rooms/BookingSelection";
import { holdStayOf } from "@/components/rooms/hold-request";
import { RoomsSection } from "@/components/rooms/RoomsSection";
import { defaultPlanId, roomCards, selectablePlans } from "@/components/rooms/room-view";
import { StayBar } from "@/components/rooms/StayBar";
import { stayShortText, stayText } from "@/components/rooms/stay-view";
import { Container } from "@/components/ui/Container";
import { MobileBottomBar } from "@/components/ui/MobileBottomBar";
import type { Locale } from "@/i18n/routing";
import { occupancyOf, readStayQuery, type StayQuery } from "@/lib/stay-query";
import { hotel } from "@/server/hotel";

type Props = PageProps<"/[locale]/stays/[slug]">;
type Search = Awaited<Props["searchParams"]>;

// One read per request for the page and its metadata (cache keys on the slug and the query string).
// Dates and guests come from the URL, checked with the server's clock.
const load = cache(async (slug: string, search: string) => {
  const now = hotel.clock.now();
  const read = readStayQuery(new URLSearchParams(search), { now, settings: hotel.settings });
  let query: StayQuery = read.query;
  const issues = read.issues.map((issue) => issue.code);
  try {
    const options = query.stay ? { stay: query.stay, occupancy: occupancyOf(query) } : {};
    return { now, query, issues, detail: await getPropertyDetail(hotel, { slug }, options) };
  } catch (error) {
    if (!isHotelError(error)) throw error;
    if (error.code === "PROPERTY_NOT_FOUND") notFound();
    // A stay that turned invalid since the URL was read (midnight in Tokyo): show the property without prices.
    if (!query.stay || !error.details.issues?.length) throw error;
    issues.push(...error.details.issues.map((issue) => issue.code));
    query = { ...query, stay: null };
    return { now, query, issues, detail: await getPropertyDetail(hotel, { slug }) };
  }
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
  return { title: localize(detail.name, lang), description: localize(detail.tagline, lang) };
}

export default async function StayPage({ params, searchParams }: Props) {
  const { locale: param, slug } = await params;
  const locale = param as Locale;
  setRequestLocale(locale);
  const { now, query, issues, detail } = await load(slug, queryString(await searchParams));
  const t = await getTranslations("stays");

  const rooms = roomCards(detail, {
    locale,
    t,
    now,
    occupancy: query.stay ? occupancyOf(query) : null,
    scarcityThreshold: hotel.settings.scarcityThreshold,
  });
  const chosen = query.stay ? { ...query, stay: query.stay } : null;
  const name = localize(detail.name, locale);

  // Filled when the parts are joined.
  const slots = {
    stepIndicator: <SlotPlaceholder />,
    ratingBadge: <SlotPlaceholder />,
    searchForm: <SlotPlaceholder />,
    locationMap: <SlotPlaceholder lines={3} />,
    reviewList: <SlotPlaceholder lines={3} />,
  };

  return (
    <BookingSelection plans={selectablePlans(rooms)} defaultPlanId={defaultPlanId(rooms)} stay={holdStayOf(query)}>
      <Container className="space-y-10 py-6 md:space-y-14 md:py-10">
        <header className="space-y-3">
          <p className="text-sm font-semibold text-lagoon-800">
            {t("header.place", {
              area: localize(detail.area.name, locale),
              region: localize(detail.region.name, locale),
            })}
          </p>
          <h1 className="text-3xl leading-tight font-bold text-balance md:text-5xl">{name}</h1>
          <p className="text-lg text-pretty text-ink-600">{localize(detail.tagline, locale)}</p>
          <div className="max-w-sm">{slots.ratingBadge}</div>
        </header>

        <Gallery photos={galleryPhotos(detail, locale)} label={t("gallery.label", { name })} />

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
          <section aria-labelledby="about-title" className="space-y-8">
            <div className="space-y-3">
              <h2 id="about-title" className="text-2xl font-bold">
                {t("about.title")}
              </h2>
              <p className="max-w-prose text-lg text-pretty">{localize(detail.description, locale)}</p>
            </div>
            <div className="space-y-4" id="amenities">
              <h3 className="text-xl font-bold">{t("amenities.title")}</h3>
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
              <h2 id="facts-title" className="text-xl font-bold">
                {t("facts.title")}
              </h2>
              <PropertyFacts
                address={japaneseAddress(detail.address)}
                romanized={detail.address.romanized}
                checkIn={formatHotelTime(detail.checkInTime, locale)}
                checkOut={formatHotelTime(detail.checkOutTime, locale)}
              />
            </section>
            <section aria-labelledby="tiers-title" className="space-y-3">
              <div>
                <h2 id="tiers-title" className="text-xl font-bold">
                  {t("tiers.title")}
                </h2>
                <p className="text-ink-600">{t("tiers.intro")}</p>
              </div>
              <TierLadder tiers={tierLadder(detail, locale)} />
            </section>
          </div>
        </div>

        <RoomsSection
          rooms={rooms}
          stay={chosen ? stayText(chosen, locale, t) : null}
          issues={[...new Set(issues)].map((code) => errorMessage(code, locale))}
          holdMinutes={hotel.settings.holdMinutes}
          stepIndicator={slots.stepIndicator}
          searchForm={slots.searchForm}
        />

        <section aria-labelledby="location-title" className="space-y-4">
          <h2 id="location-title" className="text-2xl font-bold">
            {t("location.title")}
          </h2>
          {slots.locationMap}
        </section>

        <section aria-labelledby="reviews-title" className="space-y-4">
          <h2 id="reviews-title" className="text-2xl font-bold">
            {t("reviews.title")}
          </h2>
          {slots.reviewList}
        </section>
      </Container>

      <MobileBottomBar>
        <StayBar dates={chosen ? stayShortText(chosen, locale, t) : null} />
      </MobileBottomBar>
    </BookingSelection>
  );
}
