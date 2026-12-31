import type { Locale } from "@gahyki/thehotel/client";
import type { PhotoView } from "@gahyki/thehotel/search";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { RatingBadge } from "@/components/reviews/RatingBadge";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Price } from "@/components/ui/Price";
import { localize } from "@/i18n/hotel";
import { blurDataURLOf } from "@/lib/site-photos";
import type { ResultCard as Card, UnavailableCard } from "./results";

// Two fifths of the card from md up; the container stops growing at 72rem.
export const CARD_IMAGE_SIZES = "(min-width: 1152px) 436px, (min-width: 768px) 40vw, 100vw";

export function CardPhoto({
  photo,
  sizes,
  className = "",
  first = false,
}: {
  photo: PhotoView | null;
  sizes: string;
  className?: string;
  /** The page's first card: its photo is usually the largest thing on a phone's first screen. */
  first?: boolean;
}) {
  const locale = useLocale() as Locale;
  if (!photo) return <div aria-hidden="true" className={`bg-sand-100 ${className}`} />;
  const blur = blurDataURLOf(photo.src) ?? undefined;
  return (
    <div className={`relative overflow-hidden bg-sand-100 ${className}`}>
      <Image
        src={photo.src}
        alt={localize(photo.alt, locale)}
        fill
        sizes={sizes}
        preload={first}
        fetchPriority={first ? "high" : undefined}
        placeholder={blur ? "blur" : "empty"}
        blurDataURL={blur}
        className="object-cover"
      />
    </div>
  );
}

type Props = { card: Card; href: string; nights: number; guests: number; first?: boolean };

export function ResultCard({ card, href, nights, guests, first = false }: Props) {
  const t = useTranslations("search.results");
  const stays = useTranslations("stays");
  return (
    <article
      aria-labelledby={`result-${card.slug}`}
      data-result={card.slug}
      className="grid overflow-hidden rounded-xl border border-sand-200 bg-white md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
    >
      <CardPhoto
        photo={card.photo}
        sizes={CARD_IMAGE_SIZES}
        className="aspect-[16/10] md:aspect-auto md:min-h-64"
        first={first}
      />
      <div className="flex flex-col gap-4 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3
              id={`result-${card.slug}`}
              className="font-display text-[1.5rem] leading-tight text-ink-900 cjk:text-[1.25rem]"
            >
              {card.name}
            </h3>
            <p className="text-sm text-ink-600">{stays("header.place", card.place)}</p>
          </div>
          <RatingBadge rating={card.rating} />
        </div>
        <p className="text-ink-600">{card.tagline}</p>
        <ul aria-label={t("tiersLabel")} className="flex flex-col gap-2" data-tiers>
          {card.tiers.map((tier) => (
            <li key={tier.code} className="flex flex-wrap items-center gap-x-3 gap-y-1" data-tier={tier.code}>
              {tier.rank === 0 ? (
                <Badge tone="lagoon">{tier.name}</Badge>
              ) : (
                <span className="font-semibold text-ink-900">{tier.name}</span>
              )}
              <span className="inline-flex flex-wrap items-baseline gap-x-1 text-sm text-ink-600">
                {t.rich("tierFrom", {
                  price: () => <Price amount={tier.fromTotal} currency={card.currency} unit="total" />,
                })}
              </span>
              {tier.roomsLeft !== null && <Badge tone="coral">{t("onlyLeft", { count: tier.roomsLeft })}</Badge>}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex flex-col gap-3 border-t border-sand-200 pt-4 sm:flex-row sm:items-end sm:justify-between">
          <div data-total>
            <p className="text-sm text-ink-600">{t("totalFor", { nights, guests })}</p>
            <Price amount={card.total} currency={card.currency} unit="total" size="lg" />
          </div>
          <ButtonLink href={href} size="lg" className="w-full sm:w-auto">
            {t("seeRooms")}
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}

export function UnavailableResult({ card, href }: { card: UnavailableCard; href: string }) {
  const t = useTranslations("search.results");
  const stays = useTranslations("stays");
  return (
    <li
      data-unavailable={card.slug}
      className="flex flex-col gap-2 rounded-2xl border border-sand-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <p className="font-semibold text-ink-900">{card.name}</p>
        <p className="text-sm text-ink-600">{stays("header.place", card.place)}</p>
      </div>
      <ButtonLink href={href} variant="secondary" className="shrink-0">
        {t("seeStay")}
      </ButtonLink>
    </li>
  );
}
