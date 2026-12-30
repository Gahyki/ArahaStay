import type { LocalizedText } from "@gahyki/thehotel";
import { type AmenityFixture, fixtureId, type NearbyPlaceFixture } from "@gahyki/thehotel/testing";
import en from "../../messages/en/photos.json" with { type: "json" };
import ja from "../../messages/ja/photos.json" with { type: "json" };
import ko from "../../messages/ko/photos.json" with { type: "json" };
import zhCN from "../../messages/zh-CN/photos.json" with { type: "json" };
import zhTW from "../../messages/zh-TW/photos.json" with { type: "json" };
import { type PhotoId, photos } from "../lib/photos.ts";
import { SLUGS } from "./plan.ts";
import type { TierCode } from "./properties.ts";
import { t } from "./text.ts";

// Amenities, photos and nearby places. Amenities and travel times are the building's own site's (araha-stay.jp,
// 2026-12-30). Photos are the site's openly licensed placeholders (src/lib/photos.ts); the building's own replace
// them where a clone has them (scripts/photos/plan.ts). Icons are AmenityIcon names.

type Slug = (typeof SLUGS)[keyof typeof SLUGS];

export const amenities: AmenityFixture[] = (
  [
    ["kitchen", "kitchen", t("Full kitchen", "フルキッチン", "全套厨房", "完整廚房", "풀 키친")],
    [
      "washer_dryer",
      "washerDryer",
      t("Washer and dryer", "洗濯機・乾燥機", "洗衣机和烘干机", "洗衣機和烘乾機", "세탁기와 건조기"),
    ],
    ["living_room", "livingRoom", t("Living room", "リビング", "客厅", "客廳", "거실")],
    ["balcony", "balcony", t("Balcony", "ベランダ", "阳台", "陽台", "발코니")],
    ["bathtub", "bath", t("Bathtub", "バスタブ", "浴缸", "浴缸", "욕조")],
    [
      "air_conditioning",
      "airConditioning",
      t("Air conditioning and heating", "冷暖房", "冷暖空调", "冷暖氣", "냉난방"),
    ],
    ["wifi", "wifi", t("Free Wi-Fi", "無料Wi-Fi", "免费 Wi-Fi", "免費 Wi-Fi", "무료 Wi-Fi")],
    ["tv", "tv", t("TV", "テレビ", "电视", "電視", "TV")],
    [
      "toiletries",
      "toiletries",
      t("Towels and toiletries", "タオル・アメニティ", "毛巾和洗浴用品", "毛巾和盥洗用品", "수건과 세면용품"),
    ],
    ["free_parking", "parking", t("Free parking", "無料駐車場", "免费停车", "免費停車", "무료 주차")],
    ["elevator", "elevator", t("Lift", "エレベーター", "电梯", "電梯", "엘리베이터")],
    ["rooftop_terrace", "rooftopTerrace", t("Rooftop terrace", "屋上テラス", "屋顶露台", "屋頂露台", "옥상 테라스")],
    ["self_check_in", "selfCheckIn", t("Self check-in", "セルフチェックイン", "自助入住", "自助入住", "셀프 체크인")],
    [
      "welcome_drinks",
      "welcomeDrinks",
      t(
        "Free welcome drinks and snacks",
        "無料のウェルカムドリンクと軽食",
        "免费迎宾饮料和零食",
        "免費迎賓飲料和點心",
        "무료 웰컴 드링크와 간식",
      ),
    ],
    [
      "baby_chairs",
      "babyChair",
      t("Baby chairs to borrow", "ベビーチェアの貸し出し", "可借用儿童餐椅", "可借用兒童餐椅", "아기 의자 대여"),
    ],
  ] as const
).map(([code, icon, name], index) => ({ id: fixtureId("amenity", index + 1), code, icon, name, sortOrder: index }));

const IN_EVERY_UNIT = [
  "kitchen",
  "washer_dryer",
  "living_room",
  "balcony",
  "air_conditioning",
  "wifi",
  "tv",
  "toiletries",
] as const;

/** By tier code. A bathtub only where the site's photos show one: none for 602, so none for its listing. */
export const roomAmenityCodes: Record<TierCode, string[]> = {
  "royal-family-suite": [...IN_EVERY_UNIT, "bathtub"],
  "large-family-suite": [...IN_EVERY_UNIT],
  "family-suite": [...IN_EVERY_UNIT, "bathtub"],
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
  kind: "beach" | "convenience_store" | "shopping" | "bus_stop" | "airport",
  name: LocalizedText,
  [latitude, longitude]: [number, number],
  minutes: number,
  mode: Nearby["mode"],
): Nearby => ({ code, kind, name, latitude, longitude, minutes, mode });

interface PropertyContentPlan {
  amenityCodes: string[];
  /** The first is the cover. */
  photos: PhotoId[];
  /** By tier code. */
  roomPhotos: Record<string, PhotoId>;
  nearby: Nearby[];
}

// Minutes are the site's, the longer end of a range (the convenience store is the nearer of its two); the
// coordinates are OpenStreetMap's.
export const contentBySlug: Record<Slug, PropertyContentPlan> = {
  [SLUGS.arahaStay]: {
    amenityCodes: [
      "kitchen",
      "washer_dryer",
      "free_parking",
      "elevator",
      "rooftop_terrace",
      "wifi",
      "self_check_in",
      "welcome_drinks",
      "baby_chairs",
    ],
    photos: ["arahaBeach", "familyCooking", "terraceFriendsSunset", "beachStrollSunset"],
    roomPhotos: {
      "royal-family-suite": "livingRoomWhite",
      "large-family-suite": "livingRoomTeal",
      "family-suite": "familyBreakfast",
    },
    nearby: [
      place(
        "convenience-store",
        "convenience_store",
        t("Convenience store", "コンビニエンスストア", "便利店", "便利商店", "편의점"),
        [26.2963, 127.7603],
        3,
        "on_foot",
      ),
      place(
        "kitamae-bus-stop",
        "bus_stop",
        t(
          "Kitamae bus stop (bus 120 from Naha Airport)",
          "北前バス停（那覇空港から120番バス）",
          "北前公交站（从那霸机场乘120路）",
          "北前公車站（從那霸機場搭120號）",
          "기타마에 버스 정류장(나하 공항에서 120번 버스)",
        ),
        [26.2982, 127.7601],
        3,
        "on_foot",
      ),
      place(
        "hamby-town",
        "shopping",
        t("San-A Hamby Town", "サンエー ハンビータウン", "San-A Hamby Town", "San-A Hamby Town", "산에이 함비 타운"),
        [26.3016, 127.7602],
        3,
        "drive",
      ),
      place(
        "araha-beach",
        "beach",
        t("Araha Beach", "アラハビーチ", "安良波海滩", "安良波海灘", "아라하 비치"),
        [26.3043, 127.7585],
        5,
        "drive",
      ),
      place(
        "american-village",
        "shopping",
        t("American Village", "美浜アメリカンビレッジ", "美滨美国村", "美濱美國村", "미하마 아메리칸 빌리지"),
        [26.3165, 127.756],
        8,
        "drive",
      ),
      place(
        "naha-airport",
        "airport",
        t("Naha Airport", "那覇空港", "那霸机场", "那霸機場", "나하 공항"),
        [26.2065, 127.651],
        45,
        "drive",
      ),
    ],
  },
};
