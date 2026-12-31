import { CalendarDays, CalendarX, DoorOpen, ListFilter, TriangleAlert, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { BookingNotice } from "./BookingNotice";
import { RoomCard } from "./RoomCard";
import type { NoRoomReason, RoomCardView } from "./room-view";

type Props = {
  rooms: RoomCardView[];
  /** The stay in words (rooms.stay: dates at the building, nights, guests); null before dates are chosen. */
  stay: ReactNode | null;
  /** Why nothing is on sale for the stay, or null. */
  unavailable: NoRoomReason | null;
  /**
   * Translated problems with the URL's dates or guests. Bad dates leave no stay, so no prices;
   * a bad count falls back to the default, which the stay summary shows.
   */
  issues: string[];
  holdMinutes: number;
  /** The building's own minimum tier, when one is chosen: its name, and the same stay with every room. */
  filter?: { tier: string; allHref: string } | null;
  /** Filled when the parts are joined: StepIndicator, and SearchForm to change dates. */
  stepIndicator: ReactNode;
  searchForm: ReactNode;
};

export function RoomsSection({
  rooms,
  stay,
  unavailable,
  issues,
  holdMinutes,
  filter = null,
  stepIndicator,
  searchForm,
}: Props) {
  const t = useTranslations("stays.rooms");
  return (
    <section id="rooms" aria-labelledby="rooms-title" className="scroll-mt-20 space-y-6">
      <div>{stepIndicator}</div>
      <div className="space-y-4">
        <h2
          id="rooms-title"
          className="font-display text-[1.75rem] leading-tight text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]"
        >
          {t("title")}
        </h2>
        <div id="dates" className="scroll-mt-24 space-y-3 rounded-xl border border-sand-200 bg-white p-4">
          <p className="flex items-start gap-2 font-semibold" data-stay-summary="">
            <CalendarDays aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-lagoon-700" strokeWidth={1.75} />
            {/* One inline run, so the line wraps between its parts (each date is kept whole) and not into flex items. */}
            <span>{stay ?? t("datesPrompt")}</span>
          </p>
          {searchForm}
        </div>
      </div>

      {issues.length > 0 && (
        <div
          role="alert"
          data-issues=""
          className="flex items-start gap-3 rounded-2xl border border-sand-200 bg-sand-100 p-4"
        >
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-6 shrink-0" strokeWidth={1.75} />
          <ul className="space-y-1">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}
      {unavailable === "sold_out" && (
        <div data-sold-out="" className="flex items-start gap-3 rounded-2xl border border-sand-200 bg-sand-100 p-4">
          <CalendarX aria-hidden="true" className="mt-0.5 size-6 shrink-0" strokeWidth={1.75} />
          <div>
            <p className="font-semibold">{t("soldOutAll")}</p>
            <p>{t("soldOutAllHint")}</p>
          </div>
        </div>
      )}
      {unavailable === "fewer" && (
        <div data-fewer="" className="flex items-start gap-3 rounded-2xl border border-sand-200 bg-sand-100 p-4">
          <DoorOpen aria-hidden="true" className="mt-0.5 size-6 shrink-0" strokeWidth={1.75} />
          <div>
            <p className="font-semibold">{t("fewerAll")}</p>
            <p>{t("fewerAllHint")}</p>
          </div>
        </div>
      )}
      {unavailable === "too_small" && (
        <div data-too-small="" className="flex items-start gap-3 rounded-2xl border border-sand-200 bg-sand-100 p-4">
          <Users aria-hidden="true" className="mt-0.5 size-6 shrink-0" strokeWidth={1.75} />
          <div>
            <p className="font-semibold">{t("tooSmallAll")}</p>
            <p>{t("tooSmallAllHint")}</p>
          </div>
        </div>
      )}
      <BookingNotice holdMinutes={holdMinutes} />
      {filter && (
        <p data-tier-filter="" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-900">
          <ListFilter aria-hidden="true" className="size-5 shrink-0 text-lagoon-700" strokeWidth={1.75} />
          <span>{t("tierFilter", { tier: filter.tier })}</span>
          <Link
            href={filter.allHref}
            className="inline-flex min-h-11 items-center font-semibold text-lagoon-800 underline-offset-2 hover:underline"
          >
            {t("showAll")}
          </Link>
        </p>
      )}

      <div className="space-y-6">
        {rooms.map((room) => (
          <RoomCard key={room.id} room={room} />
        ))}
      </div>
    </section>
  );
}
