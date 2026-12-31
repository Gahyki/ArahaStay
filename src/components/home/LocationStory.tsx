import type { Locale } from "@gahyki/thehotel/client";
import { getLocale, getTranslations } from "next-intl/server";
import { LocationMap } from "@/components/location/LocationMap";
import { PlacePhotos } from "@/components/location/PlacePhotos";
import { Container } from "@/components/ui/Container";
import { localize } from "@/i18n/hotel";
import { mapTiles } from "@/lib/map-tiles";
import { placePhotos } from "@/lib/site-photos";
import { propertyDetails } from "./data";
import { LocationTabs } from "./LocationTabs";

// "Live like a local": what is near each apartment, with travel times, and a map that loads when reached.
export async function LocationStory() {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("home.location");
  const details = (await propertyDetails()) ?? [];
  if (details.length === 0) return null;
  const tiles = mapTiles();
  return (
    <section aria-labelledby="location-title" className="py-12 md:py-16">
      <Container>
        <h2 id="location-title" className="text-2xl font-bold text-ink-900 md:text-3xl">
          {t("title")}
        </h2>
        <p className="mt-2 max-w-2xl text-ink-600">{t("intro")}</p>
        <div className="mt-8">
          <LocationTabs
            label={t("tabsLabel")}
            tabs={details.map((detail) => ({ id: detail.slug, label: localize(detail.name, locale) }))}
            panels={details.map((detail) => (
              <div key={detail.slug} className="flex flex-col gap-4">
                <p className="text-ink-600">
                  {localize(detail.area.name, locale)} · {localize(detail.region.name, locale)} —{" "}
                  {localize(detail.tagline, locale)}
                </p>
                <PlacePhotos photos={placePhotos(detail.slug, locale)} />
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
