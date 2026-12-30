"use client";

import { formatHotelDate, type IsoDate, type Locale } from "@gahyki/thehotel/client";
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
  /** The form's id. With `submit="outside"` a button elsewhere submits it: `<button type="submit" form={id}>`. */
  id?: string;
  submit?: "inside" | "outside";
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
  submit = "inside",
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
    if (key === "inPast") return t("errors.inPast", { today: formatHotelDate(today, locale) });
    if (key === "tooFar") return t("errors.tooFar", { last: formatHotelDate(addDays(today, horizonDays), locale) });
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
  // Phones: guests and rooms share the second row with the tier field, or take half of it each.
  const countClass = withTier ? "col-span-1" : "col-span-2 lg:col-span-1";
  // From lg up, one row: a column per field shown, and the button's own when it is inside.
  const columns = [
    withRegion && "minmax(0,1.4fr)",
    "minmax(0,2.8fr) minmax(0,0.7fr) minmax(0,0.7fr)",
    withTier && "minmax(0,1.3fr)",
    submit === "inside" && (withTier || withRegion ? "auto" : "minmax(0,1.3fr)"),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <form
      id={formId}
      action={`/${locale}${action}${fragment}`}
      method="get"
      noValidate
      onSubmit={onSubmit}
      aria-label={t("form.label")}
      className="grid grid-cols-4 gap-2 lg:grid-cols-(--search-columns)"
      style={{ "--search-columns": columns } as CSSProperties}
    >
      {range.checkIn && range.checkOut && (
        <>
          <input type="hidden" name="checkIn" value={range.checkIn} />
          <input type="hidden" name="checkOut" value={range.checkOut} />
        </>
      )}
      {!withTier && tier && <input type="hidden" name="tier" value={tier} />}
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
          className="col-span-4 lg:col-span-1"
        >
          <option value="">{t("form.anyRegion")}</option>
          {regions.map((option) => (
            <option key={option.code} value={option.code}>
              {option.name}
            </option>
          ))}
        </SelectField>
      )}
      <div className="col-span-4 lg:col-span-1">
        <DateRangePicker
          id={`${formId}-dates`}
          value={range}
          onChange={(next) => {
            setRange(next);
            clear("dates");
          }}
          limits={limits}
          describedBy={errorId("dates")}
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
        className={countClass}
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
        className={countClass}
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
          className="col-span-2 lg:col-span-1"
        >
          <option value="">{t("form.anyTier")}</option>
          {tierOptions.map((option, index) => (
            <option key={option.id} value={option.id}>
              {index === 0 ? option.name : t("form.tierAtLeast", { tier: option.name })}
            </option>
          ))}
        </SelectField>
      )}
      {submit === "inside" && (
        <Button type="submit" size="lg" className="col-span-4 lg:col-span-1 lg:self-stretch">
          {t("form.submit")}
        </Button>
      )}
      {(Object.keys(errors) as SearchField[]).map((field) => (
        <ul key={field} id={errorId(field)} className="col-span-4 flex flex-col gap-1 lg:col-span-full">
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
      ))}
    </form>
  );
}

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
  className?: string;
  children: ReactNode;
};

function SelectField({ id, name, label, value, onChange, errorId, className = "", children }: SelectFieldProps) {
  return (
    <div className={`relative ${className}`}>
      <label htmlFor={id} className="pointer-events-none absolute top-1.5 left-3 text-xs font-semibold text-ink-600">
        {label}
      </label>
      <select
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        className={`h-14 w-full appearance-none truncate rounded-2xl border bg-white pt-5 pr-8 pb-1 pl-3 text-sm font-semibold text-ink-900 hover:bg-sand-50 ${errorId ? "border-2 border-ink-900" : "border-ink-400"}`}
      >
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="pointer-events-none absolute right-3 bottom-3.5 size-4 fill-none stroke-lagoon-700 stroke-2"
      >
        <path d="M4 6l4 4 4-4" />
      </svg>
    </div>
  );
}
