import { existsSync, readFileSync } from "node:fs";
import { localize } from "@gahyki/thehotel/client";
import type { PhotoView, PropertyDetail } from "@gahyki/thehotel/search";
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { parseSitePhotos, SITE_PHOTOS_DIR, type SitePhotos } from "../../src/lib/site-photos/manifest";
import { apiDetail } from "../search/support";
import { text } from "../support/messages";
import { BUILDING } from "../support/plan";

// Shared by e2e/photos and e2e/multi. Either build: with the property's own photos in public/photos/site
// (git-ignored, so never in CI's main job) or without them, as a fresh clone builds. The folder must be as it was
// when the server was built.
const manifest = `${SITE_PHOTOS_DIR}/manifest.json`;
export const own: SitePhotos | null = existsSync(manifest)
  ? parseSitePhotos(JSON.parse(readFileSync(manifest, "utf8")))
  : null;
export const ownSlots = own?.properties[BUILDING];

/** The photo an <img> from next/image shows: its src's url parameter. */
export async function shown(img: Locator): Promise<string | null> {
  const src = await img.getAttribute("src");
  return src && new URL(src, "http://site").searchParams.get("url");
}

export async function shownAll(images: Locator): Promise<(string | null)[]> {
  return Promise.all((await images.all()).map(shown));
}

/** Every photo the site's optimizer was asked for while `visit` ran, in request order. */
export async function optimized(page: Page, visit: () => Promise<unknown>): Promise<string[]> {
  const asked: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/_next/image") asked.push(url.searchParams.get("url") ?? "");
  });
  await visit();
  await page.waitForLoadState("networkidle");
  return asked;
}

const dedupe = (list: PhotoView[]) => [...new Set(list.map((photo) => photo.src))];

/** What TheHotel stores: the seed's placeholders. */
export function storedGallery(detail: PropertyDetail): string[] {
  return dedupe([...detail.photos, ...detail.roomTypes.flatMap((room) => room.photos)]);
}

export async function galleryOf(page: Page, request: APIRequestContext, slug: string) {
  const detail = await apiDetail(request, slug);
  const label = text("en", "stays", "gallery.label", { name: localize(detail.name, "en") });
  return { detail, images: page.getByRole("region", { name: label, exact: true }).locator("img") };
}
