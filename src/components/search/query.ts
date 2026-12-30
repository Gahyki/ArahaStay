import type { ErrorCode } from "@gahyki/thehotel/client";
import { type ReadStayQuery, type StayQuery, writeStayQuery } from "@/lib/stay-query";

// The search page's URL: the shared stay query (src/lib/stay-query.ts) plus an optional region code.

export interface SearchQuery extends StayQuery {
  /** A region code (Region.code); null for every region. */
  region: string | null;
}

/** DATE_MISSING: the parameter is absent, as opposed to DATE_INVALID, a date that does not exist. */
export interface SearchIssue {
  path: string;
  code: ErrorCode | "DATE_MISSING";
}

type Params = URLSearchParams | Readonly<Record<string, string | string[] | undefined>>;

/** The parameter's first value; null when absent or empty. */
export function param(source: Params, name: string): string | null {
  const value = source instanceof URLSearchParams ? source.get(name) : source[name];
  const one = Array.isArray(value) ? value[0] : value;
  return one === undefined || one === null || one === "" ? null : one;
}

/** `stay` is readStayQuery(source, …); `regions` are the codes that exist, any other is an issue on the region field. */
export function readSearch(
  source: Params,
  stay: ReadStayQuery,
  regions: readonly string[],
): { query: SearchQuery; issues: SearchIssue[] } {
  const issues: SearchIssue[] = stay.issues.map((issue) =>
    issue.code === "DATE_INVALID" && param(source, issue.path) === null
      ? { path: issue.path, code: "DATE_MISSING" }
      : issue,
  );
  const region = param(source, "region");
  const known = region !== null && regions.includes(region);
  if (region !== null && !known) issues.push({ path: "region", code: "VALIDATION_FAILED" });
  return { query: { ...stay.query, region: known ? region : null }, issues };
}

/** `action` is a path without the locale, e.g. "/search" or a property page. */
export function searchHref(action: string, query: SearchQuery | StayQuery): string {
  const params = writeStayQuery(query);
  if ("region" in query && query.region) params.set("region", query.region);
  return `${action}?${params}`;
}

export type SearchField = "dates" | "guests" | "rooms" | "tier" | "region";

// URL parameters, and the names TheHotel's searchProperties uses for the same fields.
const FIELDS: Record<string, SearchField> = {
  checkIn: "dates",
  checkOut: "dates",
  guests: "guests",
  adults: "guests",
  rooms: "rooms",
  tier: "tier",
  minTier: "tier",
  region: "region",
  area: "region",
};

export function issuesByField(issues: readonly SearchIssue[]): Partial<Record<SearchField, SearchIssue[]>> {
  const byField: Partial<Record<SearchField, SearchIssue[]>> = {};
  for (const issue of issues) {
    const field = FIELDS[issue.path];
    if (field) byField[field] = [...(byField[field] ?? []), issue];
  }
  return byField;
}

export type IssueMessage =
  | "checkInMissing"
  | "checkOutMissing"
  | "dateInvalid"
  | "checkOutNotAfterCheckIn"
  | "inPast"
  | "tooLong"
  | "tooFar"
  | "guestsInvalid"
  | "roomsInvalid"
  | "tierInvalid"
  | "regionInvalid"
  | "invalid";

/** The search.errors message for an issue on one of the form's fields. */
export function issueMessage(issue: SearchIssue): IssueMessage {
  switch (issue.code) {
    case "DATE_MISSING":
      return issue.path === "checkOut" ? "checkOutMissing" : "checkInMissing";
    case "DATE_INVALID":
      return "dateInvalid";
    case "STAY_CHECKOUT_NOT_AFTER_CHECKIN":
      return "checkOutNotAfterCheckIn";
    case "STAY_IN_PAST":
      return "inPast";
    case "STAY_TOO_LONG":
      return "tooLong";
    case "STAY_TOO_FAR_AHEAD":
      return "tooFar";
  }
  const field = FIELDS[issue.path];
  return field === "dates" ? "invalid" : field ? (`${field}Invalid` as const) : "invalid";
}
