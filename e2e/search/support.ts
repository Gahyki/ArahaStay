import { readFileSync } from "node:fs";
import type { IsoDate, Stay } from "@gahyki/thehotel";
import type { PropertyDetail, PropertyList, ReviewView, SearchResult } from "@gahyki/thehotel/search";
import { type APIRequestContext, expect, type Locator, type Page } from "@playwright/test";
import { createTranslator, type MessageKeys, type Messages, type NestedKeyOf } from "next-intl";
import { mapTiles } from "../../src/lib/map-tiles.ts";
import { seedPlan, seedToday } from "../../src/seed/plan.ts";

// Helpers for e2e/home and e2e/search. The server runs on a freshly seeded database (src/seed).

export const locales = ["en", "zh-CN", "zh-TW", "ja", "ko"] as const;
export type Locale = (typeof locales)[number];

export const plan = seedPlan(seedToday());

type Area = "home" | "search" | "common";
export function messages<A extends Area>(locale: Locale, area: A): Messages[A] {
  return JSON.parse(readFileSync(`messages/${locale}/${area}.json`, "utf8"));
}

type AreaMessages = Pick<Messages, Area>;

/** A message by its path in the area, formatted by next-intl as the app does; throws when it is missing. */
export function text<A extends Area>(
  locale: Locale,
  area: A,
  path: MessageKeys<Messages[A], NestedKeyOf<Messages[A]>>,
  values: Record<string, string | number> = {},
): string {
  const all: AreaMessages = {
    home: messages(locale, "home"),
    search: messages(locale, "search"),
    common: messages(locale, "common"),
  };
  const t = createTranslator({
    locale,
    messages: all,
    timeZone: "Asia/Tokyo",
    onError: (error) => {
      throw error;
    },
  });
  return t(`${area}.${path}` as MessageKeys<AreaMessages, NestedKeyOf<AreaMessages>>, values);
}

/** CSP violations, console errors and page errors, as the smoke test collects them. */
export async function watchForErrors(page: Page): Promise<string[]> {
  const errors: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

const TILE_ORIGIN = mapTiles().origin;
const tileRequests = new RegExp(`^${TILE_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/`);
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN89+7dfwAJLwPkBGbzVAAAAABJRU5ErkJggg==",
  "base64",
);

/**
 * Answers every map tile with a blank image (tests never reach the real tile server), after failing the first
 * `fail` requests; returns the request count.
 */
export async function serveTiles(page: Page, fail = 0): Promise<() => number> {
  let count = 0;
  await page.route(tileRequests, (route) => {
    count += 1;
    if (count <= fail) return route.abort("failed");
    return route.fulfill({ status: 200, contentType: "image/png", body: PNG });
  });
  return () => count;
}

/** As on a network that cannot reach the tile server. */
export async function blockTiles(page: Page): Promise<void> {
  await page.route(tileRequests, (route) => route.abort("blockedbyclient"));
}

export function isTileError(message: string): boolean {
  return /ERR_BLOCKED_BY_CLIENT|Failed to load resource/.test(message);
}

export function query(stay: Stay, extra = ""): string {
  return `checkIn=${stay.checkIn}&checkOut=${stay.checkOut}${extra}`;
}

async function data<T>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(path);
  expect(response.ok(), path).toBe(true);
  return ((await response.json()) as { data: T }).data;
}

export function apiSearch(request: APIRequestContext, stay: Stay, extra = ""): Promise<SearchResult> {
  return data(request, `/api/hotel/search?${query(stay, extra)}`);
}

export function apiProperties(request: APIRequestContext): Promise<PropertyList> {
  return data(request, "/api/hotel/properties");
}

export function apiDetail(request: APIRequestContext, slug: string): Promise<PropertyDetail> {
  return data(request, `/api/hotel/properties/${slug}`);
}

export function apiReviews(request: APIRequestContext, slug: string): Promise<ReviewView[]> {
  return data(request, `/api/hotel/properties/${slug}/reviews?order=top&limit=6`);
}

/** Pages the open calendar until the month of `date` is shown. */
export async function showMonth(calendar: Locator, locale: Locale, month: string): Promise<void> {
  const next = calendar.getByRole("button", { name: text(locale, "search", "picker.next"), exact: true });
  for (let i = 0; i < 24 && !(await calendar.locator(`table[data-month="${month}"]`).isVisible()); i++) {
    await next.click();
  }
  await expect(calendar.locator(`table[data-month="${month}"]`)).toBeVisible();
}

export async function pickDay(calendar: Locator, locale: Locale, date: IsoDate | string): Promise<void> {
  await showMonth(calendar, locale, date.slice(0, 7));
  await calendar.locator(`[data-date="${date}"]`).click();
}
