import { BedDouble, CalendarX, CircleCheck, Crown, DoorOpen, Info, Users } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { AmenityGlyph } from "@/components/property/AmenityList";
import { Badge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Parts } from "@/components/ui/Parts";
import { Price } from "@/components/ui/Price";
import { Words } from "@/components/ui/Words";
import { Link } from "@/i18n/navigation";
import { formatPrice } from "@/lib/price";
import { RatePlanOption } from "./RatePlanOption";
import type { RatePlanSummary } from "./rate-plan-view";
import type { RoomCardView } from "./room-view";

const SHOWN_AMENITIES = 5;

export function RoomCard({ room }: { room: RoomCardView }) {
  const t = useTranslations("stays.rooms");
  const locale = useLocale();
  const { availability } = room;
  const shown = room.amenities.slice(0, SHOWN_AMENITIES);
  const more = room.amenities.slice(SHOWN_AMENITIES);
  return (
    <article id={room.anchor} aria-labelledby={`${room.anchor}-name`} data-room={room.id} className="scroll-mt-24">
      <Card>
        <div className="md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="relative aspect-[4/3] bg-sand-100 md:aspect-auto md:min-h-72">
            {room.photo ? (
              <Image
                src={room.photo.src}
                alt={room.photo.alt}
                fill
                sizes="(min-width: 1152px) 435px, (min-width: 768px) 40vw, 100vw"
                placeholder={room.photo.blurDataURL ? "blur" : "empty"}
                blurDataURL={room.photo.blurDataURL ?? undefined}
                className="object-cover"
              />
            ) : (
              <BedDouble
                aria-hidden="true"
                className="absolute inset-0 m-auto size-16 text-ink-400"
                strokeWidth={1.25}
              />
            )}
            <div className="absolute top-3 left-3">
              <Badge tone={room.tier.top ? "lagoon" : "sand"}>
                {room.tier.top && <Crown aria-hidden="true" className="size-4" strokeWidth={2} />}
                {room.tier.badge}
              </Badge>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-4 p-4 md:p-6">
            <header>
              <h3
                id={`${room.anchor}-name`}
                className="font-display text-[1.75rem] leading-tight text-balance text-ink-900 cjk:text-[1.375rem]"
              >
                <Words text={room.name} locale={locale} />
              </h3>
              <p className="mt-1 text-pretty text-ink-600">{room.description}</p>
            </header>

            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-ink-900">
              <Fact icon={<BedDouble aria-hidden="true" className="size-5 text-lagoon-700" strokeWidth={1.75} />}>
                <Parts items={room.beds} />
              </Fact>
              <Fact icon={<Users aria-hidden="true" className="size-5 text-lagoon-700" strokeWidth={1.75} />}>
                {room.sleeps}
              </Fact>
            </ul>

            {room.amenities.length > 0 && (
              <div>
                <h4 className="sr-only">{t("amenities")}</h4>
                <ul className="flex flex-wrap gap-2">
                  {shown.map((amenity) => (
                    <AmenityChip key={amenity.code} icon={amenity.icon} name={amenity.name} />
                  ))}
                </ul>
                {more.length > 0 && (
                  <details className="mt-2">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-lagoon-800">
                      {t("moreAmenities", { count: more.length })}
                    </summary>
                    <ul className="flex flex-wrap gap-2">
                      {more.map((amenity) => (
                        <AmenityChip key={amenity.code} icon={amenity.icon} name={amenity.name} />
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-sand-200 p-4 md:px-6">
          {availability.kind === "open" && (
            <div className="space-y-3">
              {availability.scarcity && <Badge tone="coral">{availability.scarcity}</Badge>}
              <ul className="space-y-3">
                {availability.ratePlans.map((plan) => (
                  <RatePlan key={plan.id} plan={plan} room={room.name} />
                ))}
              </ul>
            </div>
          )}
          {availability.kind === "sold_out" && (
            <Unavailable icon={<CalendarX aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />}>
              {t("soldOut")}
            </Unavailable>
          )}
          {availability.kind === "fewer" && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Unavailable icon={<DoorOpen aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />}>
                {availability.text}
              </Unavailable>
              {availability.action && (
                <Link href={availability.action.href} className={buttonClass("secondary")} data-fewer-rooms="">
                  {availability.action.label}
                </Link>
              )}
            </div>
          )}
          {availability.kind === "too_small" && (
            <Unavailable icon={<Users aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />}>
              {availability.text}
            </Unavailable>
          )}
          {availability.kind === "no_dates" && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-ink-600">{t("noDates")}</p>
              <a href="#dates" className={buttonClass("secondary")}>
                {t("chooseDates")}
              </a>
            </div>
          )}
        </div>
      </Card>
    </article>
  );
}

function RatePlan({ plan, room }: { plan: RatePlanSummary; room: string }) {
  const t = useTranslations("stays.ratePlan");
  const locale = useLocale();
  return (
    <RatePlanOption
      id={plan.id}
      room={room}
      label={t("label", { room, plan: plan.name })}
      info={
        <>
          <span className="block font-semibold text-ink-900">{plan.name}</span>
          <span
            data-cancellation=""
            className={`mt-1 flex items-start gap-1.5 text-sm ${plan.freeNow ? "text-lagoon-800" : "text-ink-600"}`}
          >
            {plan.freeNow ? (
              <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
            ) : (
              <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
            )}
            {plan.cancellation}
          </span>
        </>
      }
      price={
        <>
          <span className="block" data-total={plan.total}>
            <Price amount={plan.total} currency={plan.currency} unit="total" size="lg" />
          </span>
          {plan.perNight !== null && (
            <span className="block text-sm text-ink-600" data-per-night={plan.perNight}>
              {plan.rooms > 1 ? (
                <>
                  <Price amount={plan.perNight} currency={plan.currency} /> ·{" "}
                  {t("perNightRooms", { rooms: plan.rooms })}
                </>
              ) : (
                <Price amount={plan.perNight} currency={plan.currency} unit="night" />
              )}
            </span>
          )}
          <span className="block text-sm text-ink-600">
            {t("stayLength", { nights: plan.nights, rooms: plan.rooms })}
          </span>
          {plan.fees > 0 && (
            <span className="block text-sm text-ink-600" data-fees={plan.fees}>
              {t("fees", { amount: formatPrice(plan.fees, plan.currency, locale) })}
            </span>
          )}
        </>
      }
      policy={
        <details className="mt-2 text-sm">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-lagoon-800">
            {t("policy")}
          </summary>
          <p className="whitespace-pre-line text-ink-600">{plan.policyText}</p>
        </details>
      }
    />
  );
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-2">
      {icon}
      <span>{children}</span>
    </li>
  );
}

function AmenityChip({ icon, name }: { icon: string; name: string }) {
  return (
    <li className="inline-flex min-h-9 items-center gap-2 rounded-full border border-sand-200 bg-white px-3 text-sm text-ink-900">
      <AmenityGlyph icon={icon} className="size-4" />
      {name}
    </li>
  );
}

function Unavailable({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p data-unavailable="" className="flex items-center gap-2 font-semibold text-ink-600">
      {icon}
      {children}
    </p>
  );
}
