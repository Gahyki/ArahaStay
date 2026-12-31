import type { PropertyDetail } from "@gahyki/thehotel/search";
import { photos } from "../../src/lib/photos";
import { apiDetail, apiProperties } from "../search/support";
import { text } from "../support/messages";
import { BUILDING } from "../support/plan";
import { expect, test } from "../support/test";
import { galleryOf, optimized, own, ownSlots, shown, shownAll, storedGallery } from "./support";

test.describe(own ? "with the property's own photos" : "with the placeholders only", () => {
  test("the home hero, fetched before any other photo, with no words over it", async ({ page }) => {
    const asked = await optimized(page, () => page.goto("/ja"));
    const section = page.locator("section[aria-labelledby='hero-title']");
    const hero = section.locator("img").first();
    const photo = own?.hero?.photo ?? photos.arahaBeach;
    expect(await shown(hero)).toBe(photo.src);
    await expect(hero).toHaveAttribute(
      "alt",
      own?.hero ? (own.hero.photo.alt.ja ?? "") : text("ja", "photos", "arahaBeach"),
    );
    await expect(hero).toHaveCSS("object-position", own?.hero?.position ?? "50% 50%");
    expect(asked[0]).toBe(photo.src);
    if (!own) expect(asked.filter((src) => src.startsWith("/photos/site/"))).toEqual([]);
    // The headline and the booking bar sit on the sand under the photo, so their contrast never depends on it.
    const photoBox = await hero.boundingBox();
    for (const words of [section.locator("h1"), section.locator("#search")]) {
      const box = await words.boundingBox();
      expect(box?.y ?? 0).toBeGreaterThanOrEqual((photoBox?.y ?? 0) + (photoBox?.height ?? 0));
    }
    // The hero's photo is not shown again among the neighborhood's, which stream in with the place list.
    await expect(page.locator("[data-places]")).toBeAttached();
    const places = await shownAll(page.locator("[data-place-photos] img"));
    expect(places).not.toContain(photo.src);
  });

  test("the home room cards: each unit's own photo where the manifest has one, else its placeholder", async ({
    page,
    request,
  }) => {
    const { properties } = await apiProperties(request);
    // A manifest slot for a property the site does not have would quietly leave that property its placeholders.
    if (own) {
      expect(ownSlots, `the manifest's slots for ${BUILDING}`).toBeDefined();
      const slugs = properties.map((property) => property.slug);
      expect(Object.keys(own.properties).filter((slug) => !slugs.includes(slug))).toEqual([]);
    }
    const detail = await apiDetail(request, BUILDING);
    await page.goto("/en");
    for (const room of detail.roomTypes) {
      const card = page.locator(`[data-room-teaser="room-${room.code}"] img`);
      expect(await shown(card), room.code).toBe(ownSlots?.rooms[room.code]?.src ?? room.photos[0]?.src);
    }
  });

  test("the real building's gallery, room cards and neighborhood", async ({ page, request }) => {
    await page.goto(`/en/stays/${BUILDING}`);
    const { detail, images } = await galleryOf(page, request, BUILDING);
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
      await expect(places.nth(index).locator("figcaption")).toHaveText(place.caption.en ?? "");
      await expect(places.nth(index).locator("img")).toHaveAttribute("alt", place.photo.alt.en ?? "");
    }
  });

  test("every photo is served as is and through the image optimizer", async ({ page, request }) => {
    const asked = await optimized(page, () => page.goto(`/en/stays/${BUILDING}`));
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
