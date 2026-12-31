import type { Locale } from "@gahyki/thehotel/client";
import { getLocale, getTranslations } from "next-intl/server";
import { roomCards } from "@/components/rooms/room-view";
import { Container } from "@/components/ui/Container";
import { Words } from "@/components/ui/Words";
import { localize } from "@/i18n/hotel";
import { withOwnPhotos } from "@/lib/site-photos";
import { type StayQuery, stayHref } from "@/lib/stay-query";
import { hotel } from "@/server/hotel";
import { propertyDetails } from "./data";
import { RoomShowcase } from "./RoomShowcase";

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
    <section aria-labelledby="stays-title" className="pt-28 md:pt-40">
      <Container>
        <div className="mb-10 flex flex-col gap-3 md:mb-14 md:flex-row md:items-end md:justify-between md:gap-16">
          <div>
            <p className="eyebrow text-ink-600">{localize(detail.name, locale)}</p>
            <h2
              id="stays-title"
              className="mt-2.5 font-display text-[1.75rem] leading-tight text-ink-900 cjk:text-[1.375rem] md:text-[2.25rem] md:cjk:text-[1.75rem]"
            >
              {t("roomsTitle")}
            </h2>
          </div>
          <p className="lede max-w-sm text-sm text-ink-600 md:pb-1">{t("roomsIntro")}</p>
        </div>
        <RoomShowcase
          see={t("roomsSee")}
          rooms={rooms.map((room) => ({
            id: room.id,
            anchor: room.anchor,
            name: <Words text={room.name} locale={locale} />,
            top: room.tier.top ? stays("tiers.top") : null,
            sleeps: room.sleeps,
            beds: room.beds,
            href: `${page}#${room.anchor}`,
            photo: room.photo,
          }))}
        />
      </Container>
    </section>
  );
}
