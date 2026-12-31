import type { IsoDate, Stay } from "@gahyki/thehotel";
import type { PropertyDetail, PropertyList, ReviewView, SearchResult } from "@gahyki/thehotel/search";
import { type APIRequestContext, expect, type Locator } from "@playwright/test";
import { text } from "../support/messages";
import type { Locale } from "../support/plan";

// Helpers for e2e/home and e2e/search. The server runs on a freshly seeded database (src/seed).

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

/** Every review of a building, newest first (TheHotel's most per call, as the home page's "Read all reviews"). */
export function apiAllReviews(request: APIRequestContext, slug: string): Promise<ReviewView[]> {
  return data(request, `/api/hotel/properties/${slug}/reviews?order=newest&limit=100`);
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
