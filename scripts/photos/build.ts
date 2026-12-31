import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import {
  MANIFEST_VERSION,
  type ManifestFile,
  type OwnLogo,
  type OwnPhoto,
  parseSitePhotos,
  SITE_PHOTOS_URL,
} from "../../src/lib/site-photos/manifest.ts";
import type { PhotoPlan } from "./plan.ts";

// The hero is full width; never enlarged, so the owner's web-sized originals keep their size.
const MAX_WIDTH = 2048;
const QUALITY = 82;
// Like the placeholders' blurs (src/lib/photos.ts): a 16 px wide JPEG.
const BLUR_WIDTH = 16;
// The logo: sharp on a phone at three times the footer's 256 px, and a PNG, so it keeps its transparency.
const LOGO_WIDTH = 1200;

/**
 * Rewrites `out`: one JPEG per planned photo (resized, re-encoded, metadata stripped, named by content so a
 * changed photo gets a new URL), the logo as two PNGs (whole, and its wordmark) and manifest.json. Touches `out` only once every photo and slot checks out.
 */
export async function buildSitePhotos(options: { originals: string; out: string; plan: PhotoPlan }) {
  const { originals, out, plan } = options;
  const named = [...Object.values(plan.photos).map(({ file }) => file), ...(plan.logo ? [plan.logo.file] : [])];
  const missing = named.filter((file) => !existsSync(join(originals, file)));
  if (missing.length > 0) throw new Error(`not in ${originals}: ${missing.join(", ")}`);

  const photos: Record<string, OwnPhoto> = {};
  const files = new Map<string, Buffer>();
  for (const [id, { file, alt }] of Object.entries(plan.photos)) {
    const input = readFileSync(join(originals, file));
    const { data, info } = await sharp(input)
      .rotate()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .jpeg({ quality: QUALITY, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    const blur = await sharp(input).rotate().resize({ width: BLUR_WIDTH }).jpeg({ quality: 50 }).toBuffer();
    const name = `${id}-${createHash("sha256").update(data).digest("hex").slice(0, 10)}.jpg`;
    files.set(name, data);
    photos[id] = {
      src: `${SITE_PHOTOS_URL}${name}`,
      width: info.width,
      height: info.height,
      blurDataURL: `data:image/jpeg;base64,${blur.toString("base64")}`,
      alt,
    };
  }
  let logo: ManifestFile["logo"];
  if (plan.logo) {
    const input = readFileSync(join(originals, plan.logo.file));
    const { width, height } = await sharp(input).metadata();
    const { top } = plan.logo.wordmark;
    if (!Number.isInteger(top) || top < 0 || top >= height) throw new Error(`logo: no row ${top} to crop at`);
    const png = async (id: string, image: ReturnType<typeof sharp>, alt: OwnLogo["alt"]): Promise<OwnLogo> => {
      const { data, info } = await image
        .resize({ width: LOGO_WIDTH, withoutEnlargement: true })
        .png({ palette: true, compressionLevel: 9, effort: 10 })
        .toBuffer({ resolveWithObject: true });
      const name = `${id}-${createHash("sha256").update(data).digest("hex").slice(0, 10)}.png`;
      files.set(name, data);
      return { src: `${SITE_PHOTOS_URL}${name}`, width: info.width, height: info.height, alt };
    };
    logo = {
      full: await png("logo", sharp(input), plan.logo.alt),
      wordmark: await png(
        "logo-wordmark",
        sharp(input).extract({ left: 0, top, width, height: height - top }),
        plan.logo.wordmark.alt,
      ),
    };
  }
  const manifest: ManifestFile = {
    version: MANIFEST_VERSION,
    photos,
    hero: plan.hero,
    properties: plan.properties,
    ...(logo ? { logo } : {}),
  };
  parseSitePhotos(manifest);

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [name, data] of files) writeFileSync(join(out, name), data);
  writeFileSync(join(out, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
