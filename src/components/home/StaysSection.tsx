import { getTranslations } from "next-intl/server";
import { searchHref } from "@/components/search/query";
import { StayCard } from "@/components/search/StayCard";
import { Container } from "@/components/ui/Container";
import { siteModeOf } from "@/lib/site-mode";
import { withOwnCover } from "@/lib/site-photos";
import type { StayQuery } from "@/lib/stay-query";
import { BuildingRooms } from "./BuildingRooms";
import { homeProperties } from "./data";

// Two or more buildings: one card each. One: its rooms, each leading to its card on the building's page.
export async function StaysSection({ query }: { query: StayQuery }) {
  const t = await getTranslations("home.stays");
  const properties = (await homeProperties())?.properties ?? [];
  if (properties.length === 0) return null;
  const mode = siteModeOf(properties);
  if (mode.kind === "single") return <BuildingRooms slug={mode.slug} query={query} />;
  return (
    <section aria-labelledby="stays-title" className="border-y border-sand-200 bg-sand-100 py-12 md:py-16">
      <Container>
        <h2 id="stays-title" className="text-2xl font-bold text-ink-900 md:text-3xl">
          {t("title")}
        </h2>
        <p className="mt-2 max-w-2xl text-ink-600">{t("intro")}</p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {properties.map((property) => (
            <li key={property.slug}>
              <StayCard
                property={withOwnCover(property)}
                href={searchHref(`/stays/${property.slug}`, query)}
                cta={t("see")}
              />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

export function SectionSkeleton() {
  return (
    <div aria-hidden="true" className="py-12 md:py-16">
      <Container>
        <div className="h-8 w-64 animate-pulse rounded-xl bg-sand-100" />
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <div className="aspect-[4/3] animate-pulse rounded-2xl bg-sand-100" />
          <div className="hidden aspect-[4/3] animate-pulse rounded-2xl bg-sand-100 sm:block" />
          <div className="hidden aspect-[4/3] animate-pulse rounded-2xl bg-sand-100 lg:block" />
        </div>
      </Container>
    </div>
  );
}
