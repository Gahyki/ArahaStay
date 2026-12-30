import { existsSync, readFileSync } from "node:fs";
import { localize } from "@gahyki/thehotel/client";
import type { PhotoView, PropertyDetail } from "@gahyki/thehotel/search";
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { photos } from "../../src/lib/photos";
import { parseSitePhotos, SITE_PHOTOS_DIR, type SitePhotos } from "../../src/lib/site-photos/manifest";
import { apiDetail, apiProperties, query } from "../search/support";
import { text } from "../support/messages";
import { openStay, SLUGS } from "../support/plan";
import { expect, test } from "../support/test";

// Either build: with the property's own photos in public/photos/site (git-ignored, so never in CI) or without
// them, as a fresh clone builds. The folder must be as it was when the server was built.
const manifest = `${SITE_PHOTOS_DIR}/manifest.json`;
const own: SitePhotos | null = existsSync(manifest)
  ? parseSitePhotos(JSON.parse(readFileSync(manifest, "utf8")))
  : null;
const ownSlots = own?.properties[SLUGS.arahaBeach];

/** The photo an <img> from next/image shows: its src's url parameter. */
async function shown(img: Locator): Promise<string | null> {
  const src = await img.getAttribute("src");
  return src && new URL(src, "http://site").searchParams.get("url");
}

async function shownAll(images: Locator): Promise<(string | null)[]> {
  return Promise.all((await images.all()).map(shown));
}

/** Every photo the site's optimizer was asked for while `visit` ran, in request order. */
async function optimized(page: Page, visit: () => Promise<unknown>): Promise<string[]> {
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
function storedGallery(detail: PropertyDetail): string[] {
  return dedupe([...detail.photos, ...detail.roomTypes.flatMap((room) => room.photos)]);
}

async function galleryOf(page: Page, request: APIRequestContext, slug: string) {
  const detail = await apiDetail(request, slug);
  const label = text("en", "stays", "gallery.label", { name: localize(detail.name, "en") });
  return { detail, images: page.getByRole("region", { name: label, exact: true }).locator("img") };
}

test.describe(own ? "with the property's own photos" : "with the placeholders only", () => {
  test("the home hero, fetched before any other photo, behind its scrim", async ({ page }) => {
    const asked = await optimized(page, () => page.goto("/ja"));
    const section = page.locator("section[aria-labelledby='hero-title']");
    const hero = section.locator("img").first();
    const photo = own?.hero?.photo ?? photos.arahaBeach;
    expect(await shown(hero)).toBe(photo.src);
    await expect(hero).toHaveAttribute("alt", own?.hero ? own.hero.photo.alt.ja : text("ja", "photos", "arahaBeach"));
    await expect(hero).toHaveCSS("object-position", own?.hero?.position ?? "50% 50%");
    expect(asked[0]).toBe(photo.src);
    if (!own) expect(asked.filter((src) => src.startsWith("/photos/site/"))).toEqual([]);
    // The owner's photo is brighter behind the text, so it gets the deeper scrim (docs/ui.md, HeroLayout).
    const scrim = section.locator("[data-scrim]");
    await expect(scrim).toHaveAttribute("data-scrim", own?.hero ? "deep" : "light");
    // The stops ui.md's contrast figures were measured with.
    await expect(scrim).toHaveCSS(
      "background-image",
      own?.hero
        ? /\/ 0\.9\) 0%, .*\/ 0\.7\) 60%, .*\/ 0\.4\) 100%\)$/
        : /\/ 0\.9\) 0%, .*\/ 0\.55\) 50%, .*\/ 0\.1\) 100%\)$/,
    );
  });

  test("the home stay cards: the real building's cover, the fictional ones' placeholders", async ({
    page,
    request,
  }) => {
    const { properties } = await apiProperties(request);
    // A manifest slot for a property the site does not have would quietly leave that property its placeholders.
    if (own) {
      expect(ownSlots, `the manifest's slots for ${SLUGS.arahaBeach}`).toBeDefined();
      const slugs = properties.map((property) => property.slug);
      expect(Object.keys(own.properties).filter((slug) => !slugs.includes(slug))).toEqual([]);
    }
    await page.goto("/en");
    for (const property of properties) {
      const card = page.locator(`[data-stay="${property.slug}"] img`);
      const expected = property.slug === SLUGS.arahaBeach && ownSlots ? ownSlots.gallery[0]?.src : property.photo?.src;
      expect(await shown(card), property.slug).toBe(expected);
    }
  });

  test("search results and listings use the same covers", async ({ page, request }, testInfo) => {
    const cover = ownSlots?.gallery[0]?.src ?? photos.arahaBeach.src;
    await page.goto(`/en/search?${query(openStay("search", 0, testInfo))}`);
    expect(await shown(page.locator(`[data-result="${SLUGS.arahaBeach}"] img`))).toBe(cover);
    await page.goto("/en/search");
    expect(await shown(page.locator(`[data-stay="${SLUGS.arahaBeach}"] img`))).toBe(cover);
    const { properties } = await apiProperties(request);
    const village = properties.find((property) => property.slug === SLUGS.americanVillage);
    expect(await shown(page.locator(`[data-stay="${SLUGS.americanVillage}"] img`))).toBe(village?.photo?.src);
  });

  test("the real building's gallery, room cards and neighborhood", async ({ page, request }) => {
    await page.goto(`/en/stays/${SLUGS.arahaBeach}`);
    const { detail, images } = await galleryOf(page, request, SLUGS.arahaBeach);
    const rooms = ownSlots?.rooms ?? {};
    const codes = detail.roomTypes.map((room) => room.code);
    expect(Object.keys(rooms).filter((code) => !codes.includes(code))).toEqual([]);
    const roomPhoto = (room: PropertyDetail["roomTypes"][number]) => rooms[room.code]?.src ?? room.photos[0]?.src;
    const expected = ownSlots
      ? [...new Set([...ownSlots.gallery.map((photo) => photo.src), ...detail.roomTypes.map(roomPhoto)])]
      : storedGallery(detail);
    expect(await shownAll(images)).toEqual(expected);
    for (const room of detail.roomTypes) {
      expect(await shown(page.locator(`[data-room="${room.id}"] img`)), room.code).toBe(roomPhoto(room));
    }
    const places = page.locator("[data-place-photos] figure");
    await expect(places).toHaveCount(ownSlots?.places.length ?? 0);
    for (const [index, place] of (ownSlots?.places ?? []).entries()) {
      await expect(places.nth(index).locator("figcaption")).toHaveText(place.caption.en);
      await expect(places.nth(index).locator("img")).toHaveAttribute("alt", place.photo.alt.en);
    }
  });

  test("a fictional property keeps its placeholders", async ({ page, request }) => {
    await page.goto(`/en/stays/${SLUGS.miyakojima}`);
    const { detail, images } = await galleryOf(page, request, SLUGS.miyakojima);
    expect(await shownAll(images)).toEqual(storedGallery(detail));
    await expect(page.locator("[data-place-photos]")).toHaveCount(0);
  });

  test("every photo is served as is and through the image optimizer", async ({ page, request }) => {
    const asked = await optimized(page, () => page.goto(`/en/stays/${SLUGS.arahaBeach}`));
    const all = [...new Set([...asked, ...(own?.all.map((photo) => photo.src) ?? [])])];
    expect(asked.length).toBeGreaterThan(0);
    for (const src of all) {
      const file = await request.get(src);
      expect([file.status(), file.headers()["content-type"]], src).toEqual([200, "image/jpeg"]);
      const resized = await request.get(`/_next/image?url=${encodeURIComponent(src)}&w=640&q=75`, {
        headers: { accept: "image/avif,image/webp,*/*" },
      });
      expect([resized.status(), resized.headers()["content-type"]], src).toEqual([200, "image/avif"]);
    }
    if (!own) expect((await request.get("/photos/site/manifest.json")).status()).toBe(404);
  });

  test("the credits page credits the placeholders and says whose the other photos are", async ({ page }) => {
    await page.goto("/en/credits");
    const intro = page.locator("main p").first();
    await expect(intro).toContainText(text("en", "common", own ? "credits.ownPhotos" : "credits.intro"));
    await expect(page.locator("main li")).toHaveCount(Object.keys(photos).length);
  });
});
