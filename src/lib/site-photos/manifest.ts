import type { LocalizedText } from "@gahyki/thehotel";

// The property's own photos live in public/photos/site/, which git ignores (both repos are public). Its
// manifest.json, written by `npm run photos:import`, says which photo fills which slot. This module reads that
// format; it imports nothing from the app, so the import script can use it too.

export const SITE_PHOTOS_DIR = "public/photos/site";
export const SITE_PHOTOS_URL = "/photos/site/";
// 2: alt text and captions keyed by BCP 47 tags (zh-CN, zh-TW), as TheHotel keys its texts. Version 1 (zhCN, zhTW)
// is still read, so a clone that imported its photos before builds without the originals.
export const MANIFEST_VERSION = 2;

const LOCALE_KEYS = ["en", "ja", "zh-CN", "zh-TW", "ko"] as const;

export interface OwnPhoto {
  src: string;
  width: number;
  height: number;
  blurDataURL: string;
  alt: LocalizedText;
}

/** A PNG with transparency, shown at its own aspect ratio (no blur: it sits on the page's plain background). */
export interface OwnLogo {
  src: string;
  width: number;
  height: number;
  alt: LocalizedText;
}

export interface PlacePhoto {
  photo: OwnPhoto;
  caption: LocalizedText;
}

export interface PropertyPhotos {
  /** Replaces the property's photos; the first is the cover. */
  gallery: OwnPhoto[];
  /** By room type code. */
  rooms: Record<string, OwnPhoto>;
  /** The neighborhood, shown with the map. */
  places: PlacePhoto[];
}

export interface SitePhotos {
  /** position is the photo's CSS object-position: which part stays in view where the hero crops it (phones). */
  hero: { photo: OwnPhoto; position: string } | null;
  /** By property slug. */
  properties: Record<string, PropertyPhotos>;
  all: OwnPhoto[];
  /** The site's logo: `full` in the footer, `wordmark` (without its small line) in the header. */
  logo: { full: OwnLogo; wordmark: OwnLogo } | null;
}

/** manifest.json as written: photos by id, and slots that name them. */
export interface ManifestFile {
  version: typeof MANIFEST_VERSION;
  photos: Record<string, OwnPhoto>;
  hero?: { photo: string; position?: string };
  properties: Record<
    string,
    { gallery?: string[]; rooms?: Record<string, string>; places?: { photo: string; caption: LocalizedText }[] }
  >;
  logo?: { full: OwnLogo; wordmark: OwnLogo };
}

export const NO_SITE_PHOTOS: SitePhotos = { hero: null, properties: {}, all: [], logo: null };

/** Checks the manifest and resolves its slots; throws on anything a page could not show. */
export function parseSitePhotos(raw: unknown): SitePhotos {
  const fail = (what: string): never => {
    throw new Error(`${SITE_PHOTOS_DIR}/manifest.json: ${what}; run npm run photos:import again`);
  };
  const input = isRecord(raw) && raw.version === 1 ? fromVersion1(raw) : raw;
  if (!isRecord(input) || input.version !== MANIFEST_VERSION) fail(`not a version ${MANIFEST_VERSION} manifest`);
  const file = input as unknown as ManifestFile;
  if (!isRecord(file.photos) || !isRecord(file.properties)) fail("photos or properties missing");

  const photos = new Map<string, OwnPhoto>();
  for (const [id, photo] of Object.entries(file.photos)) {
    if (!isPhoto(photo)) fail(`photo ${id} needs a src under ${SITE_PHOTOS_URL}, a size, a blur and alt text`);
    photos.set(id, photo);
  }
  const photo = (id: unknown): OwnPhoto => photos.get(String(id)) ?? fail(`unknown photo ${String(id)}`);
  const text = (value: unknown, what: string): LocalizedText =>
    isText(value) ? value : fail(`${what} in every locale`);

  const properties: Record<string, PropertyPhotos> = {};
  for (const [slug, slots] of Object.entries(file.properties)) {
    if (!isRecord(slots)) fail(`property ${slug}`);
    const { gallery = [], rooms = {}, places = [] } = slots;
    if (!Array.isArray(gallery) || !isRecord(rooms) || !Array.isArray(places)) fail(`property ${slug}'s slots`);
    properties[slug] = {
      gallery: gallery.map(photo),
      rooms: Object.fromEntries(Object.entries(rooms).map(([code, id]) => [code, photo(id)])),
      places: places.map((place) =>
        isRecord(place) ? { photo: photo(place.photo), caption: text(place.caption, `${slug}'s caption`) } : fail(slug),
      ),
    };
  }
  const { hero, logo } = file;
  if (hero !== undefined && (!isRecord(hero) || !/^(\d{1,3}% \d{1,3}%)?$/.test(hero.position ?? ""))) fail("hero");
  if (logo !== undefined && !(isRecord(logo) && isLogo(logo.full) && isLogo(logo.wordmark))) {
    fail(`the logo needs a full and a wordmark PNG under ${SITE_PHOTOS_URL}, each with a size and alt text`);
  }
  return {
    hero: hero === undefined ? null : { photo: photo(hero.photo), position: hero.position || "50% 50%" },
    properties,
    all: [...photos.values()],
    logo: logo ?? null,
  };
}

/** A version 1 manifest as version 2: its Chinese texts under zh-CN and zh-TW instead of zhCN and zhTW. */
function fromVersion1(raw: Record<string, unknown>): Record<string, unknown> {
  const text = (value: unknown) => {
    if (!isRecord(value)) return value;
    const { zhCN, zhTW, ...rest } = value;
    return { ...rest, "zh-CN": zhCN, "zh-TW": zhTW };
  };
  const each = (value: unknown, change: (entry: Record<string, unknown>) => unknown) =>
    isRecord(value)
      ? Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, isRecord(entry) ? change(entry) : entry]))
      : value;
  return {
    ...raw,
    version: MANIFEST_VERSION,
    photos: each(raw.photos, (photo) => ({ ...photo, alt: text(photo.alt) })),
    properties: each(raw.properties, (slots) =>
      Array.isArray(slots.places)
        ? {
            ...slots,
            places: slots.places.map((place: unknown) =>
              isRecord(place) ? { ...place, caption: text(place.caption) } : place,
            ),
          }
        : slots,
    ),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is LocalizedText {
  return isRecord(value) && LOCALE_KEYS.every((key) => typeof value[key] === "string" && value[key] !== "");
}

const isSize = (value: unknown) => Number.isInteger(value) && (value as number) > 0;

function isLogo(value: unknown): value is OwnLogo {
  return (
    isRecord(value) &&
    typeof value.src === "string" &&
    value.src.startsWith(SITE_PHOTOS_URL) &&
    value.src.endsWith(".png") &&
    !value.src.includes("..") &&
    isSize(value.width) &&
    isSize(value.height) &&
    isText(value.alt)
  );
}

function isPhoto(value: unknown): value is OwnPhoto {
  return (
    isRecord(value) &&
    typeof value.src === "string" &&
    value.src.startsWith(SITE_PHOTOS_URL) &&
    !value.src.includes("..") &&
    isSize(value.width) &&
    isSize(value.height) &&
    typeof value.blurDataURL === "string" &&
    value.blurDataURL.startsWith("data:image/") &&
    isText(value.alt)
  );
}
