"use client";

import { formatDate, type IsoDate, type Locale } from "@gahyki/thehotel/client";
import { addDays, nightsBetween } from "@gahyki/thehotel/dates";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  addMonths,
  choosingCheckOut,
  clampMonth,
  compareMonths,
  type DateRange,
  dayState,
  monthBounds,
  monthGrid,
  monthKey,
  monthOf,
  monthsShown,
  type PickerLimits,
  selectDay,
  shiftMonth,
  weekdayOrder,
  weekStartOf,
  type YearMonth,
} from "./calendar";
import { dateLines, dateWithoutYear } from "./date-lines";

type Props = {
  id: string;
  value: DateRange;
  onChange: (range: DateRange) => void;
  limits: PickerLimits;
  /** Ids of the error messages shown for the dates. */
  describedBy?: string;
  /** No box of its own: a cell of SearchForm's bar. */
  bare?: boolean;
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"] as const;
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const DESKTOP = "(min-width: 768px)";
const KEY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

export function panelIdOf(id: string): string {
  return `${id}-calendar`;
}

export function DateRangePicker({ id, value, onChange, limits, describedBy, bare = false }: Props) {
  const locale = useLocale() as Locale;
  const t = useTranslations("search");
  const panelId = panelIdOf(id);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const keyboardMove = useRef(false);
  const [open, setOpen] = useState(false);
  // Two months side by side on wide screens, one on phones; known once the calendar opens.
  const [wide, setWide] = useState(false);
  const [visible, setVisible] = useState<YearMonth>(() => clampMonth(monthOf(value.checkIn ?? limits.today), limits));
  const [focused, setFocused] = useState<IsoDate>(value.checkIn ?? limits.today);
  const { first, last } = monthBounds(limits);
  const latest = useRef({ start: value.checkIn, limits });
  useEffect(() => {
    latest.current = { start: value.checkIn, limits };
  });

  useEffect(() => {
    const panel = panelRef.current;
    const trigger = triggerRef.current;
    if (!panel || !trigger) return;
    let openedWide = false;
    const place = () => {
      if (window.matchMedia(DESKTOP).matches !== openedWide) {
        panel.hidePopover();
        return;
      }
      if (!openedWide) return;
      const anchor = trigger.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = panel;
      const below = anchor.bottom + 8;
      const top = below + height <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - 8 - height);
      panel.style.top = `${top}px`;
      panel.style.left = `${Math.max(16, Math.min(anchor.left, window.innerWidth - width - 16))}px`;
    };
    const unlisten = () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
    const beforeToggle = (event: Event) => {
      if ((event as ToggleEvent).newState !== "open") return;
      // Render the right months before the panel shows, so it opens on the chosen check-in.
      openedWide = window.matchMedia(DESKTOP).matches;
      const { start, limits } = latest.current;
      flushSync(() => {
        setWide(openedWide);
        if (start) {
          setVisible(clampMonth(monthOf(start), limits));
          setFocused(start);
        }
      });
      // A first guess while the panel is still hidden; corrected with its real size once it shows.
      place();
    };
    const toggle = (event: Event) => {
      const opened = (event as ToggleEvent).newState === "open";
      setOpen(opened);
      unlisten();
      if (!opened) return;
      place();
      window.addEventListener("resize", place);
      window.addEventListener("scroll", place, true);
      panel.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
    };
    panel.addEventListener("beforetoggle", beforeToggle);
    panel.addEventListener("toggle", toggle);
    return () => {
      panel.removeEventListener("beforetoggle", beforeToggle);
      panel.removeEventListener("toggle", toggle);
      unlisten();
    };
  }, []);

  useEffect(() => {
    if (!keyboardMove.current) return;
    keyboardMove.current = false;
    panelRef.current?.querySelector<HTMLButtonElement>(`button[data-date="${focused}"]`)?.focus();
  }, [focused]);

  const showMonth = (month: YearMonth) => setVisible(clampMonth(month, limits));

  const choose = (date: IsoDate) => {
    const next = selectDay(value, date, limits);
    if (next === value) return;
    setFocused(date);
    onChange(next);
    if (next.checkOut) {
      panelRef.current?.hidePopover();
      triggerRef.current?.focus();
    }
  };

  const shown = monthsShown(visible, limits, wide);
  const months = Array.from({ length: shown }, (_, i) => addMonths(visible, i)).filter(
    (month) => compareMonths(month, last) <= 0,
  );
  // The one day reachable with Tab: the last focused day while it is shown, else the first open day shown.
  const roving = months.some((month) => compareMonths(monthOf(focused), month) === 0)
    ? focused
    : firstOpenDay(visible, value, limits);

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      KEY_STEPS[event.key] ?? (event.key === "PageDown" ? "next" : event.key === "PageUp" ? "previous" : undefined);
    if (step === undefined) return;
    event.preventDefault();
    const target = typeof step === "number" ? addDays(roving, step) : shiftMonth(roving, step === "next" ? 1 : -1);
    const month = monthOf(target);
    if (compareMonths(month, first) < 0 || compareMonths(month, last) > 0) return;
    if (compareMonths(month, visible) < 0) showMonth(month);
    else if (compareMonths(month, addMonths(visible, shown - 1)) > 0) showMonth(addMonths(month, 1 - shown));
    keyboardMove.current = true;
    setFocused(target);
  };

  const nights = value.checkIn && value.checkOut ? nightsBetween(value.checkIn, value.checkOut) : null;
  const status = nights
    ? t("picker.nights", { count: nights })
    : choosingCheckOut(value)
      ? t("picker.chooseCheckOut", { max: limits.maxNights })
      : t("picker.chooseCheckIn");
  const weekStart = weekStartOf(locale);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        popoverTarget={panelId}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-describedby={describedBy}
        aria-invalid={describedBy ? true : undefined}
        className={`grid min-h-14 w-full grid-cols-2 text-left text-ink-900 transition-colors hover:bg-sand-50 ${bare ? `rounded-[1.4rem] md:rounded-full ${describedBy ? "ring-2 ring-ink-900 ring-inset" : ""}` : `rounded-xl border bg-white ${describedBy ? "border-2 border-ink-900" : "border-ink-400"}`}`}
      >
        {(["checkIn", "checkOut"] as const).map((end, index) => (
          <span
            key={end}
            className={`relative flex min-w-0 flex-col justify-center py-1.5 ${bare ? "px-4" : "px-2.5 sm:px-3"} ${index ? "before:absolute before:top-1/2 before:left-0 before:h-7 before:w-px before:-translate-y-1/2 before:bg-sand-200" : ""}`}
          >
            <span className="flex items-center gap-1.5 text-[0.6875rem] tracking-[0.12em] text-ink-600 uppercase">
              {index === 0 && (
                <CalendarDays aria-hidden="true" className="size-3.5 text-lagoon-700" strokeWidth={1.75} />
              )}
              {t(`form.${end}`)}
            </span>
            {/* halt: half-width forms of any full-width bracket, so the weekday fits beside the date. */}
            <span className="text-[0.9375rem] leading-snug [font-feature-settings:'halt']">
              {value[end] ? <DateText date={value[end]} locale={locale} short={bare} /> : t("form.addDate")}
            </span>
          </span>
        ))}
      </button>
      <div
        ref={panelRef}
        id={panelId}
        popover="auto"
        role="dialog"
        aria-label={t("picker.dialog")}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-[1.75rem] border border-sand-200 bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-ink-900 shadow-lift backdrop:bg-ink-900/25 md:inset-auto md:max-h-none md:w-auto md:rounded-3xl md:p-6"
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => showMonth(addMonths(visible, -1))}
            disabled={compareMonths(visible, first) <= 0}
            aria-label={t("picker.previous")}
            className="inline-flex size-11 items-center justify-center rounded-full text-lagoon-800 hover:bg-sand-100 disabled:invisible"
          >
            <ChevronLeft aria-hidden="true" className="size-5" strokeWidth={1.5} />
          </button>
          <p className="text-sm text-ink-600" aria-live="polite">
            {status}
          </p>
          <button
            type="button"
            onClick={() => showMonth(addMonths(visible, 1))}
            disabled={compareMonths(visible, last) >= 0}
            aria-label={t("picker.next")}
            className="inline-flex size-11 items-center justify-center rounded-full text-lagoon-800 hover:bg-sand-100 disabled:invisible"
          >
            <ChevronRight aria-hidden="true" className="size-5" strokeWidth={1.5} />
          </button>
        </div>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: arrow keys move between the day buttons inside */}
        <div className="mt-2 flex flex-col gap-8 md:flex-row" onKeyDown={onGridKey}>
          {months.map((month) => {
            const titleId = `${panelId}-${monthKey(month)}`;
            return (
              <div key={monthKey(month)} className="w-full md:w-72">
                <p id={titleId} className="text-center font-display text-lg">
                  {t("picker.month", {
                    year: month.year,
                    month: t(`picker.months.${MONTHS[month.month - 1] ?? "jan"}`),
                  })}
                </p>
                <table aria-labelledby={titleId} data-month={monthKey(month)} className="mt-2 w-full border-collapse">
                  <thead>
                    <tr>
                      {weekdayOrder(weekStart).map((weekday) => (
                        <th
                          key={weekday}
                          scope="col"
                          className="pb-1 text-[0.6875rem] font-normal tracking-wider text-ink-600"
                        >
                          {t(`picker.weekdays.${WEEKDAYS[weekday] ?? "sun"}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {monthGrid(month, weekStart).map((week) => (
                      <tr key={week.find(Boolean) ?? "empty"}>
                        {week.map((date, column) =>
                          date ? (
                            <td key={date} className="p-0 text-center">
                              <Day
                                date={date}
                                range={value}
                                limits={limits}
                                locale={locale}
                                focusable={roving === date}
                                onChoose={choose}
                                labels={{
                                  checkIn: t("form.checkIn"),
                                  checkOut: t("form.checkOut"),
                                  today: t("picker.today"),
                                }}
                              />
                            </td>
                          ) : (
                            // biome-ignore lint/suspicious/noArrayIndexKey: empty cells have only their position
                            <td key={`pad-${column}`} />
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-sand-200 pt-4">
          <p className="text-xs text-ink-600">{t("picker.note")}</p>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={() => {
                onChange({ checkIn: null, checkOut: null });
                setFocused(limits.today);
                showMonth(monthOf(limits.today));
              }}
              className="min-h-11 rounded-full px-4 font-medium text-lagoon-800 hover:bg-sand-100"
            >
              {t("picker.clear")}
            </button>
            <button
              type="button"
              popoverTarget={panelId}
              popoverTargetAction="hide"
              className="min-h-11 rounded-full bg-lagoon-700 px-6 font-medium text-white hover:bg-lagoon-800"
            >
              {t("picker.done")}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

// "2027年2月26日周五" wraps before the weekday, never inside the date or the weekday. `short` (the hero's bar): below sm
// the date without its year, on one line ("Mon, Feb 15"), so the bar keeps its height and "Check availability" stays
// above the phone's bottom bar; screen readers still hear the whole date.
function DateText({ date, locale, short = false }: { date: IsoDate; locale: Locale; short?: boolean }) {
  const [head, tail] = dateLines(date, locale);
  const whole =
    tail === undefined ? (
      head
    ) : (
      <>
        <span className="whitespace-nowrap">{head}</span>
        <wbr />
        <span className="whitespace-nowrap">{tail}</span>
      </>
    );
  if (!short) return whole;
  return (
    <>
      <span aria-hidden="true" data-short-date="" className="whitespace-nowrap sm:hidden">
        {dateWithoutYear(date, locale)}
      </span>
      <span className="sr-only sm:not-sr-only">{whole}</span>
    </>
  );
}

function firstOpenDay(month: YearMonth, range: DateRange, limits: PickerLimits): IsoDate {
  const days = monthGrid(month, 0)
    .flat()
    .filter((cell): cell is IsoDate => cell !== null);
  return days.find((date) => !dayState(date, range, limits).disabled) ?? (days[0] as IsoDate);
}

type DayProps = {
  date: IsoDate;
  range: DateRange;
  limits: PickerLimits;
  locale: Locale;
  focusable: boolean;
  onChoose: (date: IsoDate) => void;
  labels: { checkIn: string; checkOut: string; today: string };
};

function Day({ date, range, limits, locale, focusable, onChoose, labels }: DayProps) {
  const state = dayState(date, range, limits);
  const label = [
    formatDate(date, locale),
    state.role === "checkIn" ? labels.checkIn : state.role === "checkOut" ? labels.checkOut : null,
    state.today ? labels.today : null,
  ]
    .filter(Boolean)
    .join(", ");
  const ends = state.role === "checkIn" || state.role === "checkOut";
  const tone = ends
    ? "bg-lagoon-700 text-white"
    : state.role === "inside"
      ? "bg-lagoon-50 text-lagoon-800"
      : state.disabled
        ? "text-ink-400 line-through"
        : "text-ink-900 hover:bg-lagoon-50";
  return (
    <button
      type="button"
      data-date={date}
      tabIndex={focusable ? 0 : -1}
      aria-label={label}
      aria-disabled={state.disabled || undefined}
      aria-pressed={ends}
      aria-current={state.today ? "date" : undefined}
      onClick={() => !state.disabled && onChoose(date)}
      className={`relative mx-auto flex size-11 items-center justify-center rounded-full text-base tabular-nums md:size-10 ${tone} ${state.disabled ? "cursor-not-allowed" : ""} ${state.today ? "font-bold" : ""}`}
    >
      {Number(date.slice(8, 10))}
      {state.today && !ends && (
        <span aria-hidden="true" className="absolute bottom-1 size-1 rounded-full bg-lagoon-700" />
      )}
    </button>
  );
}
