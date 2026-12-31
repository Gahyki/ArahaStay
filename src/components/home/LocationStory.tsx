import type { Locale } from "@gahyki/thehotel/client";
import { getLocale, getTranslations } from "next-intl/server";
import { LocationMap } from "@/components/location/LocationMap";
import { Container } from "@/components/ui/Container";
import { localize } from "@/i18n/hotel";
import { mapTiles } from "@/lib/map-tiles";
import { placePhotos } from "@/lib/site-photos";
import { propertyDetails } from "./data";
import { LocationTabs } from "./LocationTabs";
import { PlaceSlides } from "./PlaceSlides";

// "Live like a local": what is near each apartment, with travel times, and a map that loads when reached. `hide`: a
// photo already on the page (the hero's), left out of the neighborhood's.
export async function LocationStory({ hide = null }: { hide?: string | null }) {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("home.location");
  const details = (await propertyDetails()) ?? [];
  if (details.length === 0) return null;
  const tiles = mapTiles();
  return (
    <section aria-labelledby="location-title" className="pt-28 md:pt-40">
      <Container>
        <h2
          id="location-title"
          className="font-display text-[1.75rem] leading-tight text-ink-900 cjk:text-[1.375rem] md:text-[2.25rem] md:cjk:text-[1.75rem]"
        >
          {t("title")}
        </h2>
        <p className="lede mt-3 max-w-xl text-sm text-ink-600">{t("intro")}</p>
        <div className="mt-10 md:mt-14">
          <LocationTabs
            label={t("tabsLabel")}
            tabs={details.map((detail) => ({ id: detail.slug, label: localize(detail.name, locale) }))}
            panels={details.map((detail) => (
              <div key={detail.slug} className="flex flex-col gap-8">
                <p className="eyebrow text-ink-600">
                  {localize(detail.area.name, locale)} · {localize(detail.region.name, locale)}
                  <span className="lede mt-1 block text-xs tracking-normal normal-case">
                    {localize(detail.tagline, locale)}
                  </span>
                </p>
                <PlaceSlides
                  photos={placePhotos(detail.slug, locale).filter((photo) => photo.src !== hide)}
                  label={t("photosLabel", { name: localize(detail.name, locale) })}
                  previous={t("previousPhoto")}
                  next={t("nextPhoto")}
                />
                <LocationMap
                  name={localize(detail.name, locale)}
                  location={detail.location}
                  places={detail.nearby}
                  tiles={tiles}
                />
              </div>
            ))}
          />
        </div>
      </Container>
    </section>
  );
}
