import type { Locale } from "@gahyki/thehotel/client";
import { ArrowRight, BedDouble, Crown, Users } from "lucide-react";
import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { roomCards } from "@/components/rooms/room-view";
import { STAY_CARD_SIZES } from "@/components/search/StayCard";
import { Badge } from "@/components/ui/Badge";
import { Container } from "@/components/ui/Container";
import { Words } from "@/components/ui/Words";
import { localize } from "@/i18n/hotel";
import { Link } from "@/i18n/navigation";
import { withOwnPhotos } from "@/lib/site-photos";
import { type StayQuery, stayHref } from "@/lib/stay-query";
import { hotel } from "@/server/hotel";
import { propertyDetails } from "./data";

/** The one building's rooms, top tier first, each leading to its card on the building's page with the stay. */
export async function BuildingRooms({ slug, query }: { slug: string; query: StayQuery }) {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("home.stays");
  const stays = await getTranslations("stays");
  const found = (await propertyDetails())?.find((detail) => detail.slug === slug);
  if (!found) return null;
  const detail = withOwnPhotos(found);
  const rooms = roomCards(detail, { locale, t: stays, now: hotel.clock.now(), occupancy: null });
  const page = stayHref(`/stays/${slug}`, query);
  return (
    <section aria-labelledby="stays-title" className="border-y border-sand-200 bg-sand-100 py-12 md:py-16">
      <Container>
        <h2 id="stays-title" className="text-2xl font-bold text-ink-900 md:text-3xl">
          {t("roomsTitle")}
        </h2>
        <p className="mt-2 max-w-2xl text-ink-600">{t("roomsIntro", { name: localize(detail.name, locale) })}</p>
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((room) => (
            <li key={room.id}>
              <article
                data-room-teaser={room.anchor}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-soft"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-sand-100">
                  {room.photo && (
                    <Image
                      src={room.photo.src}
                      alt={room.photo.alt}
                      fill
                      sizes={STAY_CARD_SIZES}
                      placeholder={room.photo.blurDataURL ? "blur" : "empty"}
                      blurDataURL={room.photo.blurDataURL ?? undefined}
                      className="object-cover"
                    />
                  )}
                  {room.tier.top && (
                    <div className="absolute top-3 left-3">
                      <Badge>
                        <Crown aria-hidden="true" className="size-4" strokeWidth={2} />
                        {stays("tiers.top")}
                      </Badge>
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <h3 className="text-lg font-bold text-ink-900">
                    <Link href={`${page}#${room.anchor}`} className="after:absolute after:inset-0 after:content-['']">
                      <Words text={room.name} locale={locale} />
                    </Link>
                  </h3>
                  <ul className="flex flex-col gap-1 text-ink-600">
                    <li className="flex items-start gap-2">
                      <Users aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-lagoon-700" strokeWidth={1.75} />
                      {room.sleeps}
                    </li>
                    <li className="flex items-start gap-2">
                      <BedDouble
                        aria-hidden="true"
                        className="mt-0.5 size-5 shrink-0 text-lagoon-700"
                        strokeWidth={1.75}
                      />
                      {room.beds}
                    </li>
                  </ul>
                  <span className="mt-auto inline-flex items-center gap-1 font-semibold text-lagoon-800 group-hover:underline">
                    {t("roomsSee")}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </span>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
