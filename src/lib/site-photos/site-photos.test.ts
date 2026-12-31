import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PhotoView } from "@gahyki/thehotel/search";
import { describe, expect, it } from "vitest";
import { roomType, text } from "@/components/rooms/test-data";
import { photos } from "@/lib/photos";
import { blurDataURLOf, placePhotos, sitePhotos, withOwnCover, withOwnPhotos } from ".";
import { type ManifestFile, NO_SITE_PHOTOS, parseSitePhotos } from "./manifest";

const own = (id: string) => ({
  src: `/photos/site/${id}-0123456789.jpg`,
  width: 1400,
  height: 850,
  blurDataURL: `data:image/jpeg;base64,${id}`,
  alt: text(`The ${id}`, `${id}の写真`),
});

const shot = { living: own("living"), kitchen: own("kitchen"), bedroom: own("bedroom"), beach: own("beach") };
const file: ManifestFile = {
  version: 2,
  photos: shot,
  hero: { photo: "living", position: "80% 40%" },
  properties: {
    "araha-stay": {
      gallery: ["living", "kitchen"],
      rooms: { royal_room: "bedroom" },
      places: [{ photo: "beach", caption: text("Araha Beach", "アラハビーチ") }],
    },
  },
};
const logo = {
  full: { src: "/photos/site/logo-0123456789.png", width: 1200, height: 374, alt: text("Araha Stay, a resort") },
  wordmark: { src: "/photos/site/logo-wordmark-0123456789.png", width: 1200, height: 300, alt: text("Araha Stay") },
};
const withPhotos = parseSitePhotos(file);
const none = parseSitePhotos(JSON.parse(readFileSync("src/lib/site-photos/none.json", "utf8")));

const placeholder = (src: string): PhotoView => ({ src, width: 2048, height: 1536, alt: text("A placeholder") });
const detail = (slug: string) => ({
  slug,
  photos: [placeholder(photos.arahaBeach.src), placeholder(photos.familyCooking.src)],
  roomTypes: [
    roomType("royal", { photos: [placeholder(photos.livingRoomWhite.src)] }),
    roomType("standard", { photos: [placeholder(photos.livingRoomTeal.src)] }),
  ],
});

describe("the own-photo manifest", () => {
  it("is empty without the folder, and tests never see this clone's own photos", () => {
    expect(none).toEqual(NO_SITE_PHOTOS);
    expect(sitePhotos).toEqual(NO_SITE_PHOTOS);
  });

  it("resolves each slot to its photo", () => {
    expect(withPhotos.hero).toEqual({ photo: shot.living, position: "80% 40%" });
    expect(parseSitePhotos({ ...file, hero: { photo: "living" } }).hero?.position).toBe("50% 50%");
    expect(withPhotos.properties["araha-stay"]).toEqual({
      gallery: [shot.living, shot.kitchen],
      rooms: { royal_room: shot.bedroom },
      places: [{ photo: shot.beach, caption: text("Araha Beach", "アラハビーチ") }],
    });
    expect(withPhotos.all).toHaveLength(4);
    expect(withPhotos.logo).toBeNull();
    // The logo is neither a photo nor in `all`: the slots and the image checks leave it out.
    const branded = parseSitePhotos({ ...file, logo });
    expect(branded.logo).toEqual(logo);
    expect(branded.all).toEqual(withPhotos.all);
  });

  it("reads a version 1 manifest, which keyed the Chinese texts zhCN and zhTW, as version 2", () => {
    // Simplified and Traditional texts that differ, so neither can stand in for the other.
    const zh = (value: Record<string, string>) => ({ ...value, "zh-CN": `${value.en} 简`, "zh-TW": `${value.en} 繁` });
    const v1 = (value: Record<string, string>) => {
      const { "zh-CN": zhCN, "zh-TW": zhTW, ...rest } = value;
      return { ...rest, zhCN, zhTW };
    };
    const caption = zh(text("Araha Beach", "アラハビーチ"));
    const modern: ManifestFile = {
      ...file,
      photos: Object.fromEntries(Object.entries(shot).map(([id, photo]) => [id, { ...photo, alt: zh(photo.alt) }])),
      properties: { "araha-stay": { ...file.properties["araha-stay"], places: [{ photo: "beach", caption }] } },
    };
    const legacy = {
      ...modern,
      version: 1,
      photos: Object.fromEntries(
        Object.entries(modern.photos).map(([id, photo]) => [id, { ...photo, alt: v1(photo.alt) }]),
      ),
      properties: {
        "araha-stay": { ...modern.properties["araha-stay"], places: [{ photo: "beach", caption: v1(caption) }] },
      },
    };
    expect(parseSitePhotos(legacy)).toEqual(parseSitePhotos(modern));
    expect(parseSitePhotos(legacy).all[0]?.alt["zh-TW"]).toBe("The living 繁");
    // Version 1 with only the new keys is still missing its Chinese texts.
    expect(() => parseSitePhotos({ ...file, version: 1 })).toThrow(/alt text/);
  });

  it.each([
    ["another version", { ...file, version: 3 }],
    ["a slot naming no photo", { ...file, hero: { photo: "pool" } }],
    ["a hero position that is not two percentages", { ...file, hero: { photo: "living", position: "url(x)" } }],
    [
      "alt text missing a locale",
      { ...file, photos: { ...file.photos, living: { ...own("living"), alt: { en: "x" } } } },
    ],
    [
      "a src outside the folder",
      { ...file, photos: { ...file.photos, living: { ...own("x"), src: "/photos/a.jpg" } } },
    ],
    [
      "a src that climbs out",
      { ...file, photos: { ...file.photos, living: { ...own("x"), src: "/photos/site/../a" } } },
    ],
    ["a caption missing a locale", { ...file, properties: { a: { places: [{ photo: "beach", caption: {} }] } } }],
    ["a logo without its wordmark", { ...file, logo: { full: logo.full } }],
    ["a logo that is not a PNG", { ...file, logo: { ...logo, full: { ...logo.full, src: "/photos/site/logo.jpg" } } }],
    ["a logo outside the folder", { ...file, logo: { ...logo, wordmark: { ...logo.wordmark, src: "/logo.png" } } }],
    ["a logo missing alt text", { ...file, logo: { ...logo, full: { ...logo.full, alt: { en: "Araha Stay" } } } }],
  ])("refuses %s", (_, broken) => {
    expect(() => parseSitePhotos(broken)).toThrow(/manifest\.json: .*run npm run photos:import again/);
  });
});

describe("slots without the property's own photos", () => {
  it("keep every placeholder", () => {
    const araha = detail("araha-stay");
    expect(withOwnPhotos(araha, none)).toBe(araha);
    const summary = { slug: "araha-stay", photo: placeholder(photos.arahaBeach.src) };
    expect(withOwnCover(summary, none)).toBe(summary);
    expect(placePhotos("araha-stay", "en", none)).toEqual([]);
  });

  it("find only the placeholders' blurs", () => {
    expect(blurDataURLOf(photos.arahaBeach.src, none)).toBe(photos.arahaBeach.blurDataURL);
    expect(blurDataURLOf(shot.living.src, none)).toBeNull();
  });
});

describe("slots with the property's own photos", () => {
  it("replace its gallery and the rooms the manifest names; other rooms keep theirs", () => {
    const araha = detail("araha-stay");
    const shown = withOwnPhotos(araha, withPhotos);
    expect(shown.photos.map((photo) => photo.src)).toEqual([shot.living.src, shot.kitchen.src]);
    expect(shown.photos[0]).toEqual({ src: own("living").src, width: 1400, height: 850, alt: own("living").alt });
    expect(shown.roomTypes.map((room) => room.photos.map((photo) => photo.src))).toEqual([
      [shot.bedroom.src],
      [photos.livingRoomTeal.src],
    ]);
  });

  it("leave a property the manifest does not name as it is", () => {
    const village = detail("second-building");
    expect(withOwnPhotos(village, withPhotos)).toBe(village);
    const summary = { slug: "second-building", photo: placeholder(photos.chatanSeawall.src) };
    expect(withOwnCover(summary, withPhotos)).toBe(summary);
    expect(placePhotos("second-building", "en", withPhotos)).toEqual([]);
  });

  it("make the gallery's first photo the cover on cards", () => {
    const summary = { slug: "araha-stay", photo: placeholder(photos.arahaBeach.src) };
    expect(withOwnCover(summary, withPhotos).photo?.src).toBe(shot.living.src);
    const bare: { slug: string; photo: PhotoView | null } = { slug: "araha-stay", photo: null };
    expect(withOwnCover(bare, withPhotos).photo?.src).toBe(shot.living.src);
  });

  it("show the neighborhood with the alt text and caption in the page's language", () => {
    expect(placePhotos("araha-stay", "ja", withPhotos)).toEqual([
      {
        src: shot.beach.src,
        width: 1400,
        height: 850,
        alt: "beachの写真",
        blurDataURL: shot.beach.blurDataURL,
        caption: "アラハビーチ",
      },
    ]);
  });

  it("find the blurs of both kinds", () => {
    expect(blurDataURLOf(shot.living.src, withPhotos)).toBe(shot.living.blurDataURL);
    expect(blurDataURLOf(photos.arahaBeach.src, withPhotos)).toBe(photos.arahaBeach.blurDataURL);
    expect(blurDataURLOf("/photos/site/other.jpg", withPhotos)).toBeNull();
  });
});

describe("the folder", () => {
  // Matches each ignore file on its own, with git's rules (Vercel's CLI reads .vercelignore the same way).
  function ignores(ignoreFile: string, path: string): boolean {
    const repo = mkdtempSync(join(tmpdir(), "arahastay-ignore-"));
    try {
      execFileSync("git", ["init", "-q", repo]);
      copyFileSync(ignoreFile, join(repo, ".gitignore"));
      const { status } = spawnSync("git", ["-C", repo, "check-ignore", "-q", "--no-index", path]);
      if (status !== 0 && status !== 1) throw new Error(`git check-ignore failed (${status})`);
      return status === 0;
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  }
  const paths = ["public/photos/site/manifest.json", "public/photos/site/living-0123456789.jpg"];

  it.each(paths)("keeps %s out of git", (path) => expect(ignores(".gitignore", path)).toBe(true));
  it.each(paths)("lets vercel deploy upload %s", (path) => expect(ignores(".vercelignore", path)).toBe(false));
  it("ignores nothing else under public/photos", () => {
    expect(ignores(".gitignore", "public/photos/araha-beach.jpg")).toBe(false);
  });
});
