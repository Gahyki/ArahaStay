import { type ParamSource, param, STAY_PARAMS, type StayQuery, stayHref } from "./stay-query";

// The site's shape follows the buildings TheHotel lists, never a flag. With one, step 1 (dates) leads straight to
// its page: no results list, no region filter. With two or more, the search lists them; it switches on by itself.

export type SiteMode = { kind: "single"; slug: string } | { kind: "multi" };

export const MULTI: SiteMode = { kind: "multi" };

/** `properties` are TheHotel's listed ones. None is multi too: the search then says that nothing is free. */
export function siteModeOf(properties: readonly { slug: string }[]): SiteMode {
  const [only, ...others] = properties;
  return only && others.length === 0 ? { kind: "single", slug: only.slug } : MULTI;
}

/** Where the dates lead, without the locale: the building's rooms, or the search. */
export interface SearchTarget {
  path: string;
  hash: string | null;
}

export function searchTarget(mode: SiteMode): SearchTarget {
  return mode.kind === "single"
    ? { path: `/stays/${encodeURIComponent(mode.slug)}`, hash: "rooms" }
    : { path: "/search", hash: null };
}

export function targetHref(target: SearchTarget, query: StayQuery): string {
  return `${stayHref(target.path, query)}${target.hash ? `#${target.hash}` : ""}`;
}

/**
 * /search on a one-building site: the building's rooms with the URL's stay parameters exactly as given, so its page
 * shows any error on them; the region and everything else are dropped.
 */
export function buildingSearchHref(slug: string, source: ParamSource): string {
  const kept = new URLSearchParams();
  for (const name of STAY_PARAMS) {
    const value = param(source, name);
    if (value !== null) kept.set(name, value);
  }
  const { path, hash } = searchTarget({ kind: "single", slug });
  return `${path}${kept.size > 0 ? `?${kept}` : ""}#${hash}`;
}
