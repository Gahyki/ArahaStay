import type { LocalizedText } from "@gahyki/thehotel";
import { type AmenityFixture, fixtureId, type NearbyPlaceFixture } from "@gahyki/thehotel/testing";
import en from "../../messages/en/photos.json" with { type: "json" };
import ja from "../../messages/ja/photos.json" with { type: "json" };
import ko from "../../messages/ko/photos.json" with { type: "json" };
import zhCN from "../../messages/zh-CN/photos.json" with { type: "json" };
import zhTW from "../../messages/zh-TW/photos.json" with { type: "json" };
import { type PhotoId, photos } from "../lib/photos.ts";
import { SLUGS } from "./plan.ts";
import { t } from "./text.ts";

// Amenities, photos and nearby places. Photos are the site's placeholders (src/lib/photos.ts); icons are AmenityIcon names.

type Slug = (typeof SLUGS)[keyof typeof SLUGS];

export const amenities: AmenityFixture[] = (
  [
    ["kitchen", "kitchen", t("Full kitchen", "フルキッチン", "全套厨房", "完整廚房", "풀 키친")],
    ["kitchenette", "kitchen", t("Kitchenette", "ミニキッチン", "小厨房", "小廚房", "간이 주방")],
    ["washer_dryer", "washerDryer", t("Washer-dryer", "洗濯乾燥機", "洗烘一体机", "洗烘衣機", "세탁 건조기")],
    ["balcony", "balcony", t("Large balcony", "広いバルコニー", "宽敞阳台", "寬敞陽台", "넓은 발코니")],
    ["free_parking", "parking", t("Free parking", "無料駐車場", "免费停车", "免費停車", "무료 주차")],
    ["wifi", "wifi", t("Free Wi-Fi", "無料Wi-Fi", "免费 Wi-Fi", "免費 Wi-Fi", "무료 Wi-Fi")],
    ["air_conditioning", "airConditioning", t("Air conditioning", "エアコン", "空调", "冷氣", "에어컨")],
    ["bathtub", "bath", t("Bathtub", "バスタブ", "浴缸", "浴缸", "욕조")],
    ["living_room", "livingRoom", t("Separate living room", "独立したリビング", "独立客厅", "獨立客廳", "별도 거실")],
    ["sea_view", "beach", t("Sea view", "海が見える部屋", "海景", "海景", "바다 전망")],
  ] as const
).map(([code, icon, name], index) => ({ id: fixtureId("amenity", index + 1), code, icon, name, sortOrder: index }));

/** By tier code. */
export const roomAmenityCodes: Record<string, string[]> = {
  double_king: ["kitchen", "washer_dryer", "balcony", "living_room", "bathtub", "air_conditioning", "wifi"],
  family_suite: ["kitchen", "washer_dryer", "balcony", "living_room", "air_conditioning", "wifi"],
  junior_suite: ["kitchenette", "air_conditioning", "wifi"],
  deluxe_twin: ["balcony", "air_conditioning", "wifi"],
  deluxe_double: ["sea_view", "air_conditioning", "wifi"],
  superior_double: ["kitchenette", "air_conditioning", "wifi"],
  standard_twin: ["air_conditioning", "wifi"],
};

const alts = { en, ja, zhCN, zhTW, ko };

export function photoAlt(id: PhotoId): LocalizedText {
  return t(alts.en[id], alts.ja[id], alts.zhCN[id], alts.zhTW[id], alts.ko[id]);
}

export function photoFields(id: PhotoId) {
  const { src, width, height, credit } = photos[id];
  return { src, width, height, alt: photoAlt(id), credit: `${credit.creator}, ${credit.license}` };
}

type Nearby = Omit<NearbyPlaceFixture, "id" | "sortOrder">;

const place = (
  code: string,
  kind: "beach" | "supermarket" | "shopping" | "airport",
  name: LocalizedText,
  [latitude, longitude]: [number, number],
  minutes: number,
  mode: Nearby["mode"],
): Nearby => ({ code, kind, name, latitude, longitude, minutes, mode });

const supermarket = t("Supermarket", "スーパーマーケット", "超市", "超市", "슈퍼마켓");
const arahaBeach = t("Araha Beach", "アラハビーチ", "安良波海滩", "安良波海灘", "아라하 비치");
const americanVillage = t(
  "American Village",
  "美浜アメリカンビレッジ",
  "美滨美国村",
  "美濱美國村",
  "미하마 아메리칸 빌리지",
);
const nahaAirport = t("Naha Airport", "那覇空港", "那霸机场", "那霸機場", "나하 공항");

interface PropertyContentPlan {
  amenityCodes: string[];
  /** The first is the cover. */
  photos: PhotoId[];
  /** By tier code. */
  roomPhotos: Record<string, PhotoId>;
  nearby: Nearby[];
}

export const contentBySlug: Record<Slug, PropertyContentPlan> = {
  [SLUGS.arahaBeach]: {
    amenityCodes: ["kitchen", "washer_dryer", "balcony", "free_parking", "wifi", "air_conditioning"],
    photos: ["arahaBeach", "balconyFriendsDusk", "familyCooking", "beachStrollSunset"],
    roomPhotos: {
      double_king: "livingRoomWhite",
      family_suite: "familyBreakfast",
      deluxe_twin: "balconySeaViewSunset",
      standard_twin: "livingRoomTeal",
    },
    nearby: [
      place("supermarket", "supermarket", supermarket, [26.3063, 127.7611], 4, "on_foot"),
      place("araha-beach", "beach", arahaBeach, [26.3017, 127.7566], 9, "on_foot"),
      place("american-village", "shopping", americanVillage, [26.3164, 127.7573], 5, "drive"),
      place("naha-airport", "airport", nahaAirport, [26.2058, 127.6461], 40, "drive"),
    ],
  },
  [SLUGS.americanVillage]: {
    amenityCodes: ["kitchen", "washer_dryer", "wifi", "air_conditioning"],
    photos: ["chatanSeawall", "terraceFriendsSunset", "okinawaReefSunset", "familyBreakfast"],
    roomPhotos: {
      double_king: "livingRoomTeal",
      junior_suite: "livingRoomWhite",
      superior_double: "balconySeaViewSunset",
    },
    nearby: [
      place("american-village", "shopping", americanVillage, [26.3159, 127.7558], 3, "on_foot"),
      place(
        "sunset-beach",
        "beach",
        t("Sunset Beach", "サンセットビーチ", "日落海滩", "日落海灘", "선셋 비치"),
        [26.3171, 127.7538],
        5,
        "on_foot",
      ),
      place("supermarket", "supermarket", supermarket, [26.3149, 127.7601], 5, "on_foot"),
      place("araha-beach", "beach", arahaBeach, [26.3017, 127.7566], 6, "drive"),
      place("naha-airport", "airport", nahaAirport, [26.2058, 127.6461], 40, "drive"),
    ],
  },
  [SLUGS.miyakojima]: {
    amenityCodes: ["kitchen", "washer_dryer", "balcony", "free_parking", "wifi", "air_conditioning", "bathtub"],
    photos: ["miyakoIslandBeach", "okinawaReefSunset", "familyCooking", "balconyFriendsDusk"],
    roomPhotos: {
      double_king: "balconySeaViewSunset",
      deluxe_double: "livingRoomWhite",
      standard_twin: "livingRoomTeal",
    },
    nearby: [
      place("supermarket", "supermarket", supermarket, [24.8048, 125.2826], 5, "on_foot"),
      place(
        "sunayama-beach",
        "beach",
        t("Sunayama Beach", "砂山ビーチ", "砂山海滩", "砂山海灘", "스나야마 비치"),
        [24.8336, 125.2856],
        10,
        "drive",
      ),
      place(
        "yonaha-maehama-beach",
        "beach",
        t("Yonaha Maehama Beach", "与那覇前浜ビーチ", "与那霸前滨海滩", "與那霸前濱海灘", "요나하 마에하마 비치"),
        [24.7357, 125.262],
        20,
        "drive",
      ),
      place(
        "miyako-airport",
        "airport",
        t("Miyako Airport", "宮古空港", "宫古机场", "宮古機場", "미야코 공항"),
        [24.7828, 125.295],
        12,
        "drive",
      ),
    ],
  },
};
