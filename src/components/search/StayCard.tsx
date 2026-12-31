import type { Locale } from "@gahyki/thehotel/client";
import type { PropertySummary } from "@gahyki/thehotel/search";
import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { RatingBadge } from "@/components/reviews/RatingBadge";
import { localize } from "@/i18n/hotel";
import { Link } from "@/i18n/navigation";
import { CardPhoto } from "./ResultCard";
import { placeOf } from "./results";

export const STAY_CARD_SIZES = "(min-width: 1024px) 352px, (min-width: 640px) 50vw, 100vw";

/** A building before dates are chosen: photo, name, place, tagline, rating and a link to its page. */
export function StayCard({
  property,
  href,
  cta,
  first = false,
  brief = false,
}: {
  property: PropertySummary;
  href: string;
  cta: string;
  first?: boolean;
  /** Only the photo, name and link, on /search: choosing shows no location and no reviews. */
  brief?: boolean;
}) {
  const locale = useLocale() as Locale;
  const t = useTranslations("stays");
  return (
    <article
      data-stay={property.slug}
      className="group relative flex flex-col overflow-hidden rounded-xl border border-sand-200 bg-white"
    >
      <CardPhoto photo={property.photo} sizes={STAY_CARD_SIZES} className="aspect-[4/3]" first={first} />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div>
          <h3 className="font-display text-[1.5rem] leading-tight text-ink-900 cjk:text-[1.25rem]">
            <Link href={href} className="after:absolute after:inset-0 after:content-['']">
              {localize(property.name, locale)}
            </Link>
          </h3>
          {!brief && (
            <p className="text-sm text-ink-600">{t("header.place", placeOf(property.area, property.region, locale))}</p>
          )}
        </div>
        {!brief && <p className="text-ink-600">{localize(property.tagline, locale)}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
          {!brief && <RatingBadge rating={property.rating} />}
          <span className="inline-flex items-center gap-2 text-sm text-lagoon-800 group-hover:underline group-hover:underline-offset-4">
            {cta}
            <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={1.5} />
          </span>
        </div>
      </div>
    </article>
  );
}
