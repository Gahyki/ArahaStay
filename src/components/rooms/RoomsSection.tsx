import { CalendarDays, CalendarX, TriangleAlert, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BookingNotice } from "./BookingNotice";
import { RoomCard } from "./RoomCard";
import type { NoRoomReason, RoomCardView } from "./room-view";

type Props = {
  rooms: RoomCardView[];
  /** The stay in words (TheHotel's JST dates, nights, guests); null before dates are chosen. */
  stay: string | null;
  /** Why nothing is on sale for the stay, or null. */
  unavailable: NoRoomReason | null;
  /**
   * Translated problems with the URL's dates or guests. Bad dates leave no stay, so no prices;
   * a bad count falls back to the default, which the stay summary shows.
   */
  issues: string[];
  holdMinutes: number;
  /** Filled when the parts are joined: StepIndicator, and SearchForm to change dates. */
  stepIndicator: ReactNode;
  searchForm: ReactNode;
};

export function RoomsSection({ rooms, stay, unavailable, issues, holdMinutes, stepIndicator, searchForm }: Props) {
  const t = useTranslations("stays.rooms");
  return (
    <section id="rooms" aria-labelledby="rooms-title" className="scroll-mt-20 space-y-6">
      <div>{stepIndicator}</div>
      <div className="space-y-4">
        <h2 id="rooms-title" className="text-3xl font-bold">
          {t("title")}
        </h2>
        <div id="dates" className="scroll-mt-24 space-y-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft">
          <p className="flex items-start gap-2 font-semibold" data-stay-summary="">
            <CalendarDays aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-lagoon-700" strokeWidth={1.75} />
            {stay ?? t("datesPrompt")}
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

      <div className="space-y-6">
        {rooms.map((room) => (
          <RoomCard key={room.id} room={room} />
        ))}
      </div>
    </section>
  );
}
