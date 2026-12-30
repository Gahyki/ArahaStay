import {
  detectNameScript,
  type ErrorCode,
  type FieldIssue,
  type GuestInput,
  type Locale,
  normalizeEmail,
} from "@gahyki/thehotel/client";
import { writesFamilyNameFirst } from "@/lib/names";

export interface GuestFields {
  givenName: string;
  familyName: string;
  givenNameLatin: string;
  familyNameLatin: string;
  email: string;
  phoneCountry: string;
  phone: string;
  specialRequests: string;
  marketingEmailConsent: boolean;
  acceptTerms: boolean;
}

export type GuestField = keyof GuestFields;
/** Inputs a server issue or a local check can point at; `method` is the payment method picker. */
export type FormField = GuestField | "method";
export type FieldErrors = Partial<Record<FormField, ErrorCode>>;

export const SPECIAL_REQUESTS_MAX = 1000;

export function emptyGuestFields(phoneCountry: string): GuestFields {
  return {
    givenName: "",
    familyName: "",
    givenNameLatin: "",
    familyNameLatin: "",
    email: "",
    phoneCountry,
    phone: "",
    specialRequests: "",
    // Off until the guest ticks it.
    marketingEmailConsent: false,
    acceptTerms: false,
  };
}

const DRAFT_FIELDS = [
  "givenName",
  "familyName",
  "givenNameLatin",
  "familyNameLatin",
  "email",
  "phoneCountry",
  "phone",
  "specialRequests",
] as const;

/** What the tab keeps of the form while the guest switches language: the typed details, never a consent. */
export function guestDraft(fields: GuestFields): string {
  return JSON.stringify(Object.fromEntries(DRAFT_FIELDS.map((field) => [field, fields[field]])));
}

/** A kept draft back in the form; anything else is ignored. */
export function withGuestDraft(fields: GuestFields, draft: string | null): GuestFields {
  let parsed: unknown;
  try {
    parsed = JSON.parse(draft ?? "");
  } catch {
    return fields;
  }
  if (typeof parsed !== "object" || parsed === null) return fields;
  const next = { ...fields };
  for (const field of DRAFT_FIELDS) {
    const value = (parsed as Record<string, unknown>)[field];
    if (typeof value === "string") next[field] = value;
  }
  return next;
}

type NamePart = "givenName" | "familyName";

/** Family name first where that is how names are written: Japanese, Chinese and Korean. */
export function nameOrder(locale: Locale): readonly [NamePart, NamePart] {
  return locale === "en" ? ["givenName", "familyName"] : ["familyName", "givenName"];
}

/** A name part needs a Latin-script form, as on a passport, when it has letters of another script. */
export function needsLatin(name: string): boolean {
  return name.trim() !== "" && detectNameScript(name) !== "latin";
}

export function latinNeeded(fields: Pick<GuestFields, NamePart>): Record<NamePart, boolean> & { any: boolean } {
  const givenName = needsLatin(fields.givenName);
  const familyName = needsLatin(fields.familyName);
  return { givenName, familyName, any: givenName || familyName };
}

const trimmedOrNull = (value: string) => (value.trim() === "" ? null : value.trim());

/** What POST /bookings gets as `guest`. Latin forms go only while the Latin fields are shown. */
export function toGuestInput(fields: GuestFields, locale: Locale): GuestInput {
  const latin = latinNeeded(fields);
  return {
    givenName: fields.givenName.trim(),
    familyName: fields.familyName.trim(),
    givenNameLatin: latin.any ? trimmedOrNull(fields.givenNameLatin) : null,
    familyNameLatin: latin.any ? trimmedOrNull(fields.familyNameLatin) : null,
    email: fields.email.trim(),
    phone: fields.phone.trim(),
    phoneCountry: fields.phoneCountry === "" ? null : fields.phoneCountry,
    locale,
    marketingEmailConsent: fields.marketingEmailConsent,
    specialRequests: trimmedOrNull(fields.specialRequests),
  };
}

const LETTER = /\p{L}/u;
// TheHotel refuses < and > in names.
const MARKUP = /[<>]/;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Quick checks before sending; TheHotel validates everything again and its issues win.
 * Codes are TheHotel's, so local and server errors read the same.
 */
export function checkGuestFields(fields: GuestFields): FieldErrors {
  const errors: FieldErrors = {};
  const latin = latinNeeded(fields);
  for (const part of ["givenName", "familyName"] as const) {
    const name = fields[part];
    if (!LETTER.test(name) || MARKUP.test(name)) errors[part] = "NAME_INVALID";
    const latinField = part === "givenName" ? "givenNameLatin" : "familyNameLatin";
    // Sent only while the Latin fields show. TheHotel checks the Latin form NFKC-folded (＜ is <), and without one
    // takes the name itself, so the error goes on the field the guest can see.
    const value = latin.any ? fields[latinField].trim() : "";
    const folded = (value || name).normalize("NFKC");
    if (latin[part] && value === "") errors[latinField] = "NAME_ROMANIZATION_REQUIRED";
    else if (MARKUP.test(folded)) errors[value === "" ? part : latinField] = "NAME_INVALID";
    else if (value !== "" && detectNameScript(folded) !== "latin") errors[latinField] = "NAME_ROMANIZATION_REQUIRED";
  }
  // Full-width forms folded first, as TheHotel does (a Japanese IME may be on).
  if (!EMAIL_SHAPE.test(normalizeEmail(fields.email))) errors.email = "EMAIL_INVALID";
  const phone = fields.phone.normalize("NFKC").trim();
  if (!/\d/.test(phone)) errors.phone = "PHONE_INVALID";
  else if (fields.phoneCountry === "" && !phone.startsWith("+")) errors.phoneCountry = "PHONE_INVALID";
  if ([...fields.specialRequests.trim()].length > SPECIAL_REQUESTS_MAX) errors.specialRequests = "VALIDATION_FAILED";
  if (!fields.acceptTerms) errors.acceptTerms = "VALIDATION_FAILED";
  return errors;
}

const ISSUE_FIELDS: Readonly<Record<string, FormField>> = {
  "guest.givenName": "givenName",
  "guest.familyName": "familyName",
  "guest.givenNameLatin": "givenNameLatin",
  "guest.familyNameLatin": "familyNameLatin",
  "guest.email": "email",
  "guest.phone": "phone",
  "guest.phoneCountry": "phoneCountry",
  "guest.specialRequests": "specialRequests",
  "guest.marketingEmailConsent": "marketingEmailConsent",
  acceptTerms: "acceptTerms",
  "payment.method": "method",
  "payment.token": "method",
};

/** VALIDATION_FAILED issues by form field; issues no field shows (e.g. `holdId`) are left out. */
export function errorsFromIssues(issues: readonly FieldIssue[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const field = ISSUE_FIELDS[issue.path];
    if (field && !errors[field]) errors[field] = issue.code;
  }
  return errors;
}

/** Fields in the order the form shows them, to focus the first one with an error. */
export function fieldOrder(locale: Locale): FormField[] {
  const [first, second] = nameOrder(locale);
  const latinOf = (part: NamePart) => (part === "givenName" ? "givenNameLatin" : "familyNameLatin");
  return [
    first,
    second,
    latinOf(first),
    latinOf(second),
    "email",
    "phoneCountry",
    "phone",
    "specialRequests",
    "method",
    "acceptTerms",
  ];
}

export type FieldErrorKey =
  | "givenName"
  | "familyName"
  | "latinRequired"
  | "latinInvalid"
  | "email"
  | "phone"
  | "phoneCountry"
  | "specialRequests"
  | "acceptTerms"
  | "general";

/** The message key under booking.fields.errors for a field and a TheHotel code. */
export function fieldErrorKey(field: FormField, code: ErrorCode): FieldErrorKey {
  switch (field) {
    case "givenName":
    case "familyName":
      return field;
    case "givenNameLatin":
    case "familyNameLatin":
      return code === "NAME_INVALID" ? "latinInvalid" : "latinRequired";
    case "email":
      return "email";
    case "phone":
      return "phone";
    case "phoneCountry":
      return "phoneCountry";
    case "specialRequests":
      return "specialRequests";
    case "acceptTerms":
      return "acceptTerms";
    case "method":
    case "marketingEmailConsent":
      return "general";
  }
}

/**
 * The guest's name as people write it, in the email's order: family name first for a Han, kana or Hangul name (no
 * space in Chinese or Korean), else given name first.
 */
export function displayName(name: Pick<GuestFields, NamePart>, locale: Locale): string {
  const given = name.givenName.trim();
  const family = name.familyName.trim();
  if (writesFamilyNameFirst(family, given)) {
    const kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(given + family);
    return [family, given].filter(Boolean).join(locale === "ja" || kana ? " " : "");
  }
  return [given, family].filter(Boolean).join(" ");
}
