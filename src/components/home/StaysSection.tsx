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
    <section aria-labelledby="stays-title" className="pt-28 md:pt-40">
      <Container>
        <h2
          id="stays-title"
          className="font-display text-[1.75rem] leading-tight text-ink-900 cjk:text-[1.375rem] md:text-[2.25rem] md:cjk:text-[1.75rem]"
        >
          {t("title")}
        </h2>
        <p className="lede mt-3 max-w-xl text-sm text-ink-600">{t("intro")}</p>
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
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
    <div aria-hidden="true" className="pt-28 md:pt-40">
      <Container>
        <div className="h-10 w-64 animate-pulse rounded bg-sand-100" />
        <div className="mt-10 aspect-[3/2] animate-pulse rounded bg-sand-100 lg:aspect-auto lg:h-[34rem]" />
      </Container>
    </div>
  );
}
