import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { IsoDate } from "@gahyki/thehotel";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { routing } from "../../src/i18n/routing.ts";
import { parseSitePhotos } from "../../src/lib/site-photos/manifest.ts";
import { buildSeed } from "../../src/seed/build.ts";
import { t } from "../../src/seed/text.ts";
import { buildSitePhotos } from "./build.ts";
import { plan as ownPlan, type PhotoPlan } from "./plan.ts";

const alt = t("A photo", "写真", "照片", "照片", "사진");
const plan: PhotoPlan = {
  photos: { wide: { file: "wide.jpg", alt }, small: { file: "small.jpg", alt } },
  hero: { photo: "wide" },
  properties: { "araha-stay": { gallery: ["small", "wide"], rooms: { "royal-family-suite": "small" }, places: [] } },
};

let dir: string;
let originals: string;
let out: string;

async function jpeg(name: string, width: number, height: number) {
  const image = sharp({ create: { width, height, channels: 3, background: "#3aa" } })
    .withExif({ IFD0: { Copyright: "camera owner", Software: "test" } })
    .jpeg();
  await image.toFile(join(originals, name));
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "arahastay-photos-"));
  originals = join(dir, "originals");
  out = join(dir, "site");
  mkdirSync(originals);
  mkdirSync(out);
  writeFileSync(join(out, "old-photo.jpg"), "stale");
  await jpeg("wide.jpg", 3000, 1500);
  await jpeg("small.jpg", 800, 600);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("photos:import", () => {
  it("writes resized photos without metadata, named by content, and a manifest the site reads", async () => {
    const manifest = await buildSitePhotos({ originals, out, plan });
    const names = readdirSync(out).sort();
    expect(names).toHaveLength(3);
    expect(names).toContain("manifest.json");
    expect(names.filter((name) => /^(small|wide)-[0-9a-f]{10}\.jpg$/.test(name))).toHaveLength(2);

    expect((await sharp(join(originals, "wide.jpg")).metadata()).exif).toBeDefined();
    const read = parseSitePhotos(JSON.parse(readFileSync(join(out, "manifest.json"), "utf8")));
    expect(read.hero).toEqual({ photo: manifest.photos.wide, position: "50% 50%" });
    expect(manifest.photos.wide).toMatchObject({ width: 2048, height: 1024, alt });
    expect(manifest.photos.small).toMatchObject({ width: 800, height: 600 });
    for (const photo of read.all) {
      const file = join(out, photo.src.replace("/photos/site/", ""));
      const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
      expect(photo.src).toMatch(new RegExp(`-${hash.slice(0, 10)}\\.jpg$`));
      const meta = await sharp(file).metadata();
      expect([meta.width, meta.height, meta.exif]).toEqual([photo.width, photo.height, undefined]);
      expect((await sharp(Buffer.from(photo.blurDataURL.split(",")[1] ?? "", "base64")).metadata()).width).toBe(16);
    }
  });

  it("touches nothing when an original is missing or a slot names no photo", async () => {
    rmSync(join(originals, "small.jpg"));
    await expect(buildSitePhotos({ originals, out, plan })).rejects.toThrow(/small\.jpg/);
    await jpeg("small.jpg", 800, 600);
    await expect(buildSitePhotos({ originals, out, plan: { ...plan, hero: { photo: "pool" } } })).rejects.toThrow(
      /pool/,
    );
    expect(readdirSync(out)).toEqual(["old-photo.jpg"]);
  });

  it("writes the logo as two PNGs that keep its transparency: whole, and its wordmark from the planned row", async () => {
    const wordmarkAlt = t("Mark", "マーク", "标志", "標誌", "마크");
    await sharp({ create: { width: 1600, height: 500, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([
        { input: { create: { width: 1200, height: 400, channels: 4, background: "#19355b" } }, top: 100, left: 0 },
      ])
      .withExif({ IFD0: { Copyright: "brand owner" } })
      .png()
      .toFile(join(originals, "logo.png"));
    const logo = { file: "logo.png", alt, wordmark: { top: 100, alt: wordmarkAlt } };
    const manifest = await buildSitePhotos({ originals, out, plan: { ...plan, logo } });
    const read = parseSitePhotos(JSON.parse(readFileSync(join(out, "manifest.json"), "utf8")));
    expect(read.logo).toEqual(manifest.logo);
    expect(read.logo?.full).toMatchObject({ width: 1200, height: 375, alt });
    expect(read.logo?.wordmark).toMatchObject({ width: 1200, height: 300, alt: wordmarkAlt });
    for (const [id, one] of Object.entries(read.logo ?? {})) {
      const file = join(out, one.src.replace("/photos/site/", ""));
      const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
      expect(one.src, id).toMatch(new RegExp(`^/photos/site/logo(-wordmark)?-${hash.slice(0, 10)}\\.png$`));
      const meta = await sharp(file).metadata();
      expect([meta.format, meta.hasAlpha, meta.width, meta.height, meta.exif], id).toEqual([
        "png",
        true,
        one.width,
        one.height,
        undefined,
      ]);
    }
    // The wordmark starts at the planned row (its first row is the navy, not the band over it); the rest of the row
    // stays transparent.
    const wordmark = join(out, read.logo?.wordmark.src.replace("/photos/site/", "") ?? "");
    const { data } = await sharp(wordmark).extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer({
      resolveWithObject: true,
    });
    expect(data[3]).toBe(255);
    await expect(
      buildSitePhotos({ originals, out, plan: { ...plan, logo: { ...logo, wordmark: { top: 500, alt } } } }),
    ).rejects.toThrow(/row 500/);
  });

  it("has a plan whose slots each name one of its photos, each photo from its own file", () => {
    const files = Object.values(ownPlan.photos).map(({ file }) => file);
    expect(new Set(files).size).toBe(files.length);
    expect(() =>
      parseSitePhotos({
        version: 2,
        photos: Object.fromEntries(
          Object.entries(ownPlan.photos).map(([id, { alt }]) => [
            id,
            { src: `/photos/site/${id}.jpg`, width: 1, height: 1, blurDataURL: "data:image/jpeg;base64,", alt },
          ]),
        ),
        hero: ownPlan.hero,
        properties: ownPlan.properties,
      }),
    ).not.toThrow();
  });

  // The header's wordmark shows only the Latin name: its name in every language holds those words (label in name).
  it("names the logo's wordmark by the brand it shows, in every language", () => {
    const brand = (locale: string): string => JSON.parse(readFileSync(`messages/${locale}/common.json`, "utf8")).brand;
    expect(ownPlan.logo?.wordmark.alt).toEqual(Object.fromEntries(routing.locales.map((one) => [one, brand(one)])));
  });

  // A slot that names no seeded property or room type would quietly keep its placeholder.
  it("has a plan whose properties and room type codes are the seed's", () => {
    const seed = buildSeed("2026-12-30" as IsoDate);
    const planned = Object.entries(ownPlan.properties).flatMap(([slug, slots]) => [
      slug,
      ...Object.keys(slots.rooms).map((code) => `${slug} ${code}`),
    ]);
    const seeded = seed.properties.flatMap(({ property, roomTypes }) => [
      property.slug,
      ...roomTypes.map((room) => `${property.slug} ${room.code}`),
    ]);
    expect(planned.length).toBeGreaterThan(1);
    expect(planned.filter((slot) => !seeded.includes(slot))).toEqual([]);
  });
});
