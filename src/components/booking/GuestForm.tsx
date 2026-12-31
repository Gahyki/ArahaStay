"use client";

import type { ErrorCode, Locale } from "@gahyki/thehotel/client";
import { CircleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import {
  type FieldErrors,
  fieldErrorKey,
  type GuestField,
  type GuestFields,
  latinNeeded,
  nameOrder,
  SPECIAL_REQUESTS_MAX,
} from "./guest-form";
import type { PhoneCountry } from "./phone-countries";

export const fieldId = (field: string) => `guest-${field}`;

const inputClass =
  "block min-h-12 w-full rounded-xl border bg-white px-4 py-2 text-base text-ink-900 disabled:bg-sand-50 disabled:text-ink-600";
const borderFor = (invalid: boolean) => (invalid ? "border-2 border-ink-900" : "border-ink-400");

export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-2 flex items-start gap-1.5 text-sm font-semibold text-ink-900">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2.25} />
      <span>{children}</span>
    </p>
  );
}

type FieldProps = {
  field: GuestField;
  label: string;
  hint?: string;
  optional?: string;
  error?: ErrorCode;
  className?: string;
  children: (props: {
    id: string;
    "aria-invalid": boolean;
    "aria-describedby"?: string;
    className: string;
  }) => ReactNode;
};

function Field({ field, label, hint, optional, error, className = "", children }: FieldProps) {
  const t = useTranslations("booking.fields.errors");
  const id = fieldId(field);
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <div className={className}>
      <label htmlFor={id} className="block font-semibold text-ink-900">
        {label}
        {optional && <span className="ml-2 text-sm font-normal text-ink-600">({optional})</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-ink-600">
          {hint}
        </p>
      )}
      <div className="mt-2">
        {children({
          id,
          "aria-invalid": Boolean(error),
          ...(describedBy ? { "aria-describedby": describedBy } : {}),
          className: `${inputClass} ${borderFor(Boolean(error))}`,
        })}
      </div>
      {error && <FieldError id={`${id}-error`}>{t(fieldErrorKey(field, error))}</FieldError>}
    </div>
  );
}

type Props = {
  locale: Locale;
  fields: GuestFields;
  errors: FieldErrors;
  countries: { priority: PhoneCountry[]; others: PhoneCountry[] };
  /** The site sends emails (src/email/transport.ts sendsEmail): only then does the hint promise one. */
  emails: boolean;
  disabled: boolean;
  onChange: <F extends GuestField>(field: F, value: GuestFields[F]) => void;
};

const countryLabel = (country: PhoneCountry) => `${country.name} +${country.dial}`;

export function GuestForm({ locale, fields, errors, countries, emails, disabled, onChange }: Props) {
  const t = useTranslations("booking.fields");
  const latin = latinNeeded(fields);
  const text = (field: GuestField): Pick<ComponentProps<"input">, "value" | "onChange" | "disabled"> => ({
    value: fields[field] as string,
    disabled,
    onChange: (event) => onChange(field, event.target.value),
  });
  const order = nameOrder(locale);
  const latinOf = { givenName: "givenNameLatin", familyName: "familyNameLatin" } as const;
  const autocomplete = { givenName: "given-name", familyName: "family-name" } as const;

  return (
    <section aria-labelledby="guest-heading" className="space-y-6">
      <div>
        <h2 id="guest-heading" className="font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem]">
          {t("heading")}
        </h2>
        <p className="mt-1 text-ink-600">{t("intro")}</p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {order.map((part) => (
          <Field key={part} field={part} label={t(part)} error={errors[part]}>
            {(props) => (
              <input {...props} {...text(part)} type="text" autoComplete={autocomplete[part]} maxLength={100} />
            )}
          </Field>
        ))}
      </div>

      {latin.any && (
        <div className="border-l-4 border-lagoon-300 pl-4">
          <p className="text-sm text-ink-900">{t("latinIntro")}</p>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            {order.map((part) => (
              <Field
                key={part}
                field={latinOf[part]}
                label={t(latinOf[part])}
                error={errors[latinOf[part]]}
                optional={latin[part] ? undefined : t("optional")}
              >
                {(props) => (
                  <input
                    {...props}
                    {...text(latinOf[part])}
                    type="text"
                    lang="en"
                    autoComplete="off"
                    autoCapitalize="words"
                    spellCheck={false}
                    maxLength={100}
                  />
                )}
              </Field>
            ))}
          </div>
        </div>
      )}

      <Field field="email" label={t("email")} hint={t(emails ? "emailHint" : "emailHintDemo")} error={errors.email}>
        {(props) => (
          <input
            {...props}
            {...text("email")}
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={254}
          />
        )}
      </Field>

      <div className="grid gap-5 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] sm:gap-3">
        <Field field="phoneCountry" label={t("phoneCountry")} error={errors.phoneCountry}>
          {(props) => (
            <select
              {...props}
              value={fields.phoneCountry}
              disabled={disabled}
              onChange={(event) => onChange("phoneCountry", event.target.value)}
            >
              <option value="">{t("phoneCountryPlaceholder")}</option>
              <optgroup label={t("mainCountries")}>
                {countries.priority.map((country) => (
                  <option key={country.code} value={country.code}>
                    {countryLabel(country)}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t("allCountries")}>
                {countries.others.map((country) => (
                  <option key={country.code} value={country.code}>
                    {countryLabel(country)}
                  </option>
                ))}
              </optgroup>
            </select>
          )}
        </Field>
        <Field field="phone" label={t("phone")} error={errors.phone}>
          {(props) => (
            <input {...props} {...text("phone")} type="tel" inputMode="tel" autoComplete="tel" maxLength={32} />
          )}
        </Field>
      </div>
      <p className="-mt-3 text-sm text-ink-600">{t("phoneHint")}</p>

      <Field
        field="specialRequests"
        label={t("specialRequests")}
        optional={t("optional")}
        hint={t("specialRequestsHint")}
        error={errors.specialRequests}
      >
        {({ className, ...props }) => (
          <textarea
            {...props}
            className={`${className} min-h-28`}
            value={fields.specialRequests}
            disabled={disabled}
            maxLength={SPECIAL_REQUESTS_MAX}
            rows={3}
            onChange={(event) => onChange("specialRequests", event.target.value)}
          />
        )}
      </Field>

      <Checkbox
        id={fieldId("marketingEmailConsent")}
        checked={fields.marketingEmailConsent}
        disabled={disabled}
        onChange={(checked) => onChange("marketingEmailConsent", checked)}
      >
        {t("marketing")}
      </Checkbox>
    </section>
  );
}

type CheckboxProps = {
  id: string;
  checked: boolean;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  onChange: (checked: boolean) => void;
  children: ReactNode;
};

export function Checkbox({ id, checked, disabled, invalid, describedBy, onChange, children }: CheckboxProps) {
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-ink-900">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-6 shrink-0 accent-lagoon-700"
      />
      <span>{children}</span>
    </label>
  );
}
