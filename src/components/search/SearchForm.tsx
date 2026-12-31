"use client";

import { formatDate, type IsoDate, type Locale } from "@gahyki/thehotel/client";
import { addDays } from "@gahyki/thehotel/dates";
import { CircleAlert } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type CSSProperties, type FormEvent, type ReactNode, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useRouter } from "@/i18n/navigation";
import type { SearchTarget } from "@/lib/site-mode";
import type { StayQuery } from "@/lib/stay-query";
import { type DateRange, type PickerLimits, validRange } from "./calendar";
import { DateRangePicker, panelIdOf } from "./DateRangePicker";
import { issueMessage, issuesByField, type SearchField, type SearchIssue, searchHref } from "./query";

export type SearchFormProps = {
  /** The page that receives the search, without the locale: "/search", or a property page to change its dates. */
  action: string;
  /** Where that page opens, e.g. "rooms" for a property's rooms (searchTarget). */
  hash?: string | null;
  /**
   * Where the search goes once the server knows (searchTarget of the site's mode), streamed after the form: until it
   * resolves, and without JavaScript, `action` and `hash`.
   */
  target?: Promise<SearchTarget>;
  /** What the form starts with, e.g. the stay from the URL (readStayQuery). */
  defaults: StayQuery & { region?: string | null };
  /** Today in Asia/Tokyo, from the server's clock (searchBounds). */
  today: IsoDate;
  /** Check-in may be at most this many days after today (settings.bookingHorizonDays). */
  horizonDays: number;
  /** settings.maxStayNights */
  maxNights: number;
  /** settings.maxRoomsPerHold */
  maxRooms: number;
  /** Nights that cannot be stayed, e.g. a property's sold-out nights. */
  closedDates?: readonly IsoDate[];
  /** Destinations to choose from; the field shows with two or more. */
  regions?: readonly { code: string; name: string }[];
  /** Problems with the URL's values, shown on their fields. */
  issues?: readonly SearchIssue[];
  /** The form's id; its fields' ids start with it (`<id>-dates`). */
  id?: string;
  /** The button's words; "Search" by default. */
  submitLabel?: string;
  /**
   * `fields`: boxed fields, one row from lg up. `bar`: one white bar with the button at its end, one line from md up
   * and two rows on phones (dates, then guests, rooms and the button), as the home page's hero.
   */
  look?: "fields" | "bar";
  /**
   * A building's ladder for the minimum tier field, top first, by its own names (PropertyDetail.tiers). The field
   * shows with two or more; otherwise (a property page) the URL's tier passes on unchanged.
   */
  tiers?: readonly TierChoice[];
};

export type TierChoice = { id: string; name: string };

const MAX_GUESTS = 16;

export function SearchForm({
  action,
  hash = null,
  target,
  defaults,
  today,
  horizonDays,
  maxNights,
  maxRooms,
  closedDates,
  regions = [],
  issues = [],
  id,
  submitLabel,
  look = "fields",
  tiers = [],
}: SearchFormProps) {
  const locale = useLocale() as Locale;
  const t = useTranslations("search");
  const router = useRouter();
  const ownId = useId();
  const formId = id ?? `search-${ownId}`;
  const limits: PickerLimits = useMemo(
    () => ({ today, horizonDays, maxNights, closed: closedDates ? new Set(closedDates) : undefined }),
    [today, horizonDays, maxNights, closedDates],
  );
  const [range, setRange] = useState<DateRange>(() =>
    validRange({ checkIn: defaults.stay?.checkIn ?? null, checkOut: defaults.stay?.checkOut ?? null }, limits),
  );
  const [guests, setGuests] = useState(defaults.guests);
  const [rooms, setRooms] = useState(defaults.rooms);
  const [tier, setTier] = useState<string | null>(defaults.tier);
  const [region, setRegion] = useState<string | null>(defaults.region ?? null);
  const [shown, setShown] = useState<readonly SearchIssue[]>(issues);
  const errors = issuesByField(shown);
  const clear = (field: SearchField) => setShown((all) => all.filter((issue) => !issuesByField([issue])[field]));

  const message = (issue: SearchIssue): string => {
    const key = issueMessage(issue);
    if (key === "inPast") return t("errors.inPast", { today: formatDate(today, locale) });
    if (key === "tooFar") return t("errors.tooFar", { last: formatDate(addDays(today, horizonDays), locale) });
    if (key === "tooLong") return t("errors.tooLong", { max: maxNights });
    if (key === "roomsInvalid") return t("errors.roomsInvalid", { max: maxRooms });
    return t(`errors.${key}`);
  };
  const errorId = (field: SearchField) => (errors[field] ? `${formId}-${field}-error` : undefined);
  const fragment = hash ? `#${hash}` : "";

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!range.checkIn || !range.checkOut) {
      setShown([{ path: range.checkIn ? "checkOut" : "checkIn", code: "DATE_MISSING" }]);
      document.getElementById(panelIdOf(`${formId}-dates`))?.showPopover();
      return;
    }
    const query = { stay: { checkIn: range.checkIn, checkOut: range.checkOut }, guests, rooms, tier, region };
    const go = (to: SearchTarget) => router.push(`${searchHref(to.path, query)}${to.hash ? `#${to.hash}` : ""}`);
    const fallback = { path: action, hash };
    if (target) target.then(go, () => go(fallback));
    else go(fallback);
  };

  const guestOptions = range1(Math.max(MAX_GUESTS, guests));
  // The bottom tier "or better" is every room, so it is offered only when the URL already chose it.
  const tierOptions = tiers.filter((option, index) => index < tiers.length - 1 || option.id === tier);
  const withTier = tiers.length > 1;
  const withRegion = regions.length > 1;
  const bar = look === "bar";
  const cells = bar ? BAR_CELLS : withTier ? FIELD_CELLS_WITH_TIER : FIELD_CELLS;
  // One row (from lg up, or md up for the bar): a column per field shown, and the button's own.
  const columns = [
    withRegion && "minmax(0,1.4fr)",
    "minmax(0,2.8fr) minmax(0,0.7fr) minmax(0,0.7fr)",
    withTier && "minmax(0,1.3fr)",
    bar || withTier || withRegion ? "auto" : "minmax(0,1.3fr)",
  ]
    .filter(Boolean)
    .join(" ");
  const columnStyle = { "--search-columns": columns } as CSSProperties;

  const fields = (
    <>
      {withRegion && (
        <SelectField
          id={`${formId}-region`}
          name="region"
          label={t("form.region")}
          value={region ?? ""}
          onChange={(value) => {
            setRegion(value || null);
            clear("region");
          }}
          errorId={errorId("region")}
          look={look}
          className={cells.region}
        >
          <option value="">{t("form.anyRegion")}</option>
          {regions.map((option) => (
            <option key={option.code} value={option.code}>
              {option.name}
            </option>
          ))}
        </SelectField>
      )}
      <div className={cells.dates}>
        <DateRangePicker
          id={`${formId}-dates`}
          value={range}
          onChange={(next) => {
            setRange(next);
            clear("dates");
          }}
          limits={limits}
          describedBy={errorId("dates")}
          bare={bar}
        />
      </div>
      <SelectField
        id={`${formId}-guests`}
        name="guests"
        label={t("form.guests")}
        value={String(guests)}
        onChange={(value) => {
          const count = Number(value);
          setGuests(count);
          setRooms((current) => Math.min(current, count));
          clear("guests");
        }}
        errorId={errorId("guests")}
        look={look}
        className={cells.guests}
      >
        {guestOptions.map((count) => (
          <option key={count} value={count}>
            {count}
          </option>
        ))}
      </SelectField>
      <SelectField
        id={`${formId}-rooms`}
        name="rooms"
        label={t("form.rooms")}
        value={String(rooms)}
        onChange={(value) => {
          setRooms(Number(value));
          clear("rooms");
        }}
        errorId={errorId("rooms")}
        look={look}
        className={cells.rooms}
      >
        {range1(maxRooms).map((count) => (
          <option key={count} value={count} disabled={count > guests}>
            {count}
          </option>
        ))}
      </SelectField>
      {withTier && (
        <SelectField
          id={`${formId}-tier`}
          name="tier"
          label={t("form.tier")}
          value={tier ?? ""}
          onChange={(value) => {
            setTier(tiers.some((option) => option.id === value) ? value : null);
            clear("tier");
          }}
          errorId={errorId("tier")}
          look={look}
          className={cells.tier}
        >
          <option value="">{t("form.anyTier")}</option>
          {tierOptions.map((option, index) => (
            <option key={option.id} value={option.id}>
              {index === 0 ? option.name : t("form.tierAtLeast", { tier: option.name })}
            </option>
          ))}
        </SelectField>
      )}
      <Button type="submit" size={bar ? "md" : "lg"} className={cells.submit}>
        {submitLabel ?? t("form.submit")}
      </Button>
    </>
  );
  const problems = (Object.keys(errors) as SearchField[]).map((field) => (
    <ul key={field} id={errorId(field)} className="col-span-full flex flex-col gap-1">
      {errors[field]?.map((issue) => (
        <li
          key={`${issue.path}-${issue.code}`}
          className="flex items-start gap-2 rounded-xl border border-sand-200 bg-white px-3 py-2 text-sm text-ink-900"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-900" />
          <span>
            <span className="font-bold">
              {issue.path === "checkIn" || issue.path === "checkOut"
                ? t(`form.${issue.path}`)
                : t(`form.fieldNames.${field}`)}
            </span>{" "}
            · {message(issue)}
          </span>
        </li>
      ))}
    </ul>
  ));

  return (
    <form
      id={formId}
      action={`/${locale}${action}${fragment}`}
      method="get"
      noValidate
      onSubmit={onSubmit}
      aria-label={t("form.label")}
      className={bar ? "flex flex-col gap-2" : "grid grid-cols-4 gap-2 lg:grid-cols-(--search-columns)"}
      style={bar ? undefined : columnStyle}
    >
      {range.checkIn && range.checkOut && (
        <>
          <input type="hidden" name="checkIn" value={range.checkIn} />
          <input type="hidden" name="checkOut" value={range.checkOut} />
        </>
      )}
      {!withTier && tier && <input type="hidden" name="tier" value={tier} />}
      {bar ? (
        <div
          className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.9fr)] items-center rounded-[1.75rem] border border-sand-200 bg-white p-1 shadow-soft md:grid-cols-(--search-columns) md:rounded-full md:p-1.5"
          style={columnStyle}
        >
          {fields}
        </div>
      ) : (
        fields
      )}
      {problems}
    </form>
  );
}

type Cells = Record<"region" | "dates" | "guests" | "rooms" | "tier" | "submit", string>;

// Phones: the region and the dates on a row each, then guests and rooms, a half each, or a quarter each beside the
// tier field.
const FIELD_CELLS: Cells = {
  region: "col-span-4 lg:col-span-1",
  dates: "col-span-4 lg:col-span-1",
  guests: "col-span-2 lg:col-span-1",
  rooms: "col-span-2 lg:col-span-1",
  tier: "col-span-2 lg:col-span-1",
  submit: "col-span-4 lg:col-span-1 lg:self-stretch",
};
const FIELD_CELLS_WITH_TIER: Cells = { ...FIELD_CELLS, guests: "col-span-1", rooms: "col-span-1" };
// The bar: a short hairline between two cells (never across its rounded ends); on phones the region, the dates and
// the tier take a row each above guests, rooms and the button.
const BAR_ROW =
  "relative col-span-full border-b border-sand-200 md:col-span-1 md:border-b-0 md:before:absolute md:before:top-1/2 md:before:left-0 md:before:h-7 md:before:w-px md:before:-translate-y-1/2 md:before:bg-sand-200";
const BAR_CELLS: Cells = {
  region: BAR_ROW,
  dates: "col-span-full mb-1 border-b border-sand-200 pb-1 md:col-span-1 md:mb-0 md:border-b-0 md:pb-0",
  guests:
    "relative md:before:absolute md:before:top-1/2 md:before:left-0 md:before:h-7 md:before:w-px md:before:-translate-y-1/2 md:before:bg-sand-200",
  rooms:
    "relative before:absolute before:top-1/2 before:left-0 before:h-7 before:w-px before:-translate-y-1/2 before:bg-sand-200",
  tier: BAR_ROW,
  submit: "ml-1 h-12 whitespace-nowrap md:ml-1.5 md:h-13 md:px-8",
};

function range1(count: number): number[] {
  return Array.from({ length: count }, (_, i) => i + 1);
}

type SelectFieldProps = {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  errorId?: string;
  look: "fields" | "bar";
  className?: string;
  children: ReactNode;
};

const SELECT_LOOKS = {
  fields: {
    box: "rounded-xl border bg-white pl-3",
    label: "left-3",
    ok: "border-ink-400",
    invalid: "border-2 border-ink-900",
  },
  bar: {
    box: "rounded-[1.4rem] bg-transparent pl-4 md:rounded-full",
    label: "left-4",
    ok: "",
    invalid: "ring-2 ring-ink-900 ring-inset",
  },
};

function SelectField({ id, name, label, value, onChange, errorId, look, className = "", children }: SelectFieldProps) {
  const style = SELECT_LOOKS[look];
  return (
    <div className={`relative ${className}`}>
      <label
        htmlFor={id}
        className={`pointer-events-none absolute top-2 text-[0.6875rem] tracking-[0.12em] text-ink-600 uppercase ${style.label}`}
      >
        {label}
      </label>
      <select
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        className={`h-14 w-full appearance-none truncate pt-5 pr-8 pb-1 text-[0.9375rem] text-ink-900 transition-colors hover:bg-sand-50 ${style.box} ${errorId ? style.invalid : style.ok}`}
      >
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="pointer-events-none absolute right-3 bottom-3.5 size-3.5 fill-none stroke-lagoon-700 stroke-[1.5]"
      >
        <path d="M4 6l4 4 4-4" />
      </svg>
    </div>
  );
}
