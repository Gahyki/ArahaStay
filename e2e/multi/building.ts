import type { IsoDate } from "@gahyki/thehotel";
import { addDays, localToInstant } from "@gahyki/thehotel/dates";
import { buildPropertyFixture, fixtureId, type PropertyFixture } from "@gahyki/thehotel/testing";
import { SITE_TIME_ZONE } from "../../src/i18n/hotel.ts";
import { buildSeed, type SeedData } from "../../src/seed/build.ts";
import { photoFields } from "../../src/seed/content.ts";
import { CONSUMPTION_TAX } from "../../src/seed/rates.ts";
import { t } from "../../src/seed/text.ts";

// A second, made-up building for the multi-building E2E project only: never part of `npm run seed`. With it the site
// lists both buildings (results, region filter, a rating across them), as it will once a real second one exists. Its
// address uses block number 0, which no real address has. Plain Node runs this file (e2e/multi/seed.ts).

export const SECOND = { slug: "miyakojima-test", region: "miyako", tierCount: 3 } as const;

/** Its ladder, top first, in other classes than Araha Stay's suites, so the minimum tier matches across by class. */
export const SECOND_TIERS = [
  {
    code: "ocean-suite",
    kind: "suite",
    name: t("Ocean Suite", "オーシャンスイート", "海景套房", "海景套房", "오션 스위트"),
  },
  {
    code: "deluxe-double",
    kind: "deluxe",
    name: t("Deluxe Double", "デラックスダブル", "豪华大床房", "豪華雙人房", "디럭스 더블"),
  },
  {
    code: "standard-twin",
    kind: "standard",
    name: t("Standard Twin", "スタンダードツイン", "标准双床房", "標準雙床房", "스탠다드 트윈"),
  },
] as const;

const UNITS = 3;

export const secondBuilding: PropertyFixture = buildPropertyFixture({
  n: 2,
  slug: SECOND.slug,
  region: {
    code: SECOND.region,
    name: t("Miyako Islands", "宮古諸島", "宫古群岛", "宮古群島", "미야코 제도"),
    sortOrder: 2,
  },
  area: { code: "miyakojima", name: t("Miyakojima", "宮古島市", "宫古岛市", "宮古島市", "미야코지마"), sortOrder: 1 },
  tiers: [...SECOND_TIERS],
  rules: [{ hoursBeforeCheckIn: 72, chargeBasisPoints: 0 }],
  roomTypes: {
    "ocean-suite": { name: SECOND_TIERS[0].name, queenBeds: 2, maxGuests: 4, sizeSqm: 60, nightlyRate: 30_000 },
    "deluxe-double": { name: SECOND_TIERS[1].name, queenBeds: 1, maxGuests: 2, sizeSqm: 36, nightlyRate: 20_000 },
    "standard-twin": { name: SECOND_TIERS[2].name, singleBeds: 2, maxGuests: 2, sizeSqm: 28, nightlyRate: 14_000 },
  },
  property: {
    name: t("Miyakojima Test Building", "宮古島テスト棟", "宫古岛测试楼", "宮古島測試棟", "미야코지마 테스트동"),
    tagline: t(
      "A made-up second building for the tests",
      "テスト用の架空の2棟目",
      "测试用的虚构第二栋楼",
      "測試用的虛構第二棟樓",
      "테스트용 가상의 두 번째 건물",
    ),
    description: t(
      "Exists only in the multi-building tests.",
      "複数棟のテストにだけ存在します。",
      "只存在于多栋楼测试中。",
      "只存在於多棟樓測試中。",
      "여러 건물 테스트에만 있습니다.",
    ),
    // Made up, in Japan as the real building is: its zone, yen and consumption tax in the prices.
    countryCode: "JP",
    postalCode: "906-0000",
    administrativeArea: "沖縄県",
    locality: "宮古島市",
    addressLine1: "平良0-2-7",
    addressLine2: null,
    addressForms: { en: "0-2-7 Hirara, Miyakojima, Okinawa 906-0000" },
    timezone: SITE_TIME_ZONE,
    currency: "JPY",
    taxName: CONSUMPTION_TAX.name,
    taxBasisPoints: CONSUMPTION_TAX.basisPoints,
    pricesIncludeTax: CONSUMPTION_TAX.included,
    taxRounding: CONSUMPTION_TAX.rounding,
    latitude: 24.8055,
    longitude: 125.2811,
    checkInTime: "16:00",
    checkOutTime: "10:00",
  },
});

const BODY_EN = "A sample review of the test building.";

/** Its sample reviews' ratings: the rating across both buildings is not Araha Stay's own. */
export const SECOND_RATINGS = [8, 7, 8, 9] as const;

/** The demo seed for `today` with the second building added: its rooms on sale every night the demo's are. */
export function multiSeed(today: IsoDate): SeedData {
  const seed = buildSeed(today);
  const { property, roomTypes } = secondBuilding;
  const body = t(
    BODY_EN,
    "テスト棟のサンプルレビューです。",
    "测试楼的范例评价。",
    "測試棟的範例評價。",
    "테스트동의 샘플 리뷰입니다.",
  );
  seed.properties.push(secondBuilding);
  seed.content.push({
    propertyId: property.id,
    amenityCodes: ["kitchen", "wifi", "free_parking"],
    photos: [
      { id: fixtureId("photo", 300), ...photoFields("miyakoIslandBeach") },
      ...roomTypes.map((room, index) => ({
        id: fixtureId("photo", 310 + index),
        roomTypeId: room.id,
        sortOrder: 0,
        ...photoFields("balconySeaViewSunset"),
      })),
    ],
    reviews: SECOND_RATINGS.map((rating, index) => ({
      id: fixtureId("review", 300 + index),
      source: "sample" as const,
      rating,
      locale: "en" as const,
      body: BODY_EN,
      bodyTranslations: body,
      authorDisplayName: `Test guest ${index + 1}`,
      authorCountry: "JP",
      stayedOn: addDays(today, -(index + 20)),
      publishedAt: localToInstant(addDays(today, -(index + 15)), "12:00", SITE_TIME_ZONE),
    })),
    nearby: [
      {
        id: fixtureId("nearby", 300),
        code: "beach",
        kind: "beach",
        name: t("A beach nearby", "近くのビーチ", "附近的海滩", "附近的海灘", "근처 해변"),
        latitude: 24.81,
        longitude: 125.28,
        minutes: 4,
        mode: "on_foot" as const,
      },
    ],
  });
  seed.inventory.push(
    ...roomTypes.map((room) => ({ roomTypeId: room.id, from: today, to: seed.plan.inventoryEnd, total: UNITS })),
  );
  return seed;
}
