import { type BedMix, buildPropertyFixture, type PropertyFixture, type TierOption } from "@gahyki/thehotel/testing";
import { SITE_TIME_ZONE } from "../i18n/hotel.ts";
import { SLUGS } from "./plan.ts";
import { CONSUMPTION_TAX, SITE_PRICES } from "./rates.ts";
import { t } from "./text.ts";

// The one building, Araha Stay in Kitamae, Chatan: the facts its own site gives (name, address, check-in and
// check-out, units, beds, guests, seasonal prices, cancellation) in our own words, and what TheHotel needs to know of
// a building in Japan: its zone, yen and consumption tax. Room sizes are not published, so the site does not show
// them (TheHotel needs a positive number: SIZE_NOT_PUBLISHED).

const SIZE_NOT_PUBLISHED = 1;

const places = {
  okinawa: {
    code: "okinawa",
    name: t("Okinawa Island", "沖縄本島", "冲绳本岛", "沖繩本島", "오키나와 본섬"),
    sortOrder: 1,
  },
  chatan: { code: "chatan", name: t("Chatan", "北谷町", "北谷町", "北谷町", "차탄"), sortOrder: 1 },
};

/** Top first. Each tier is one listing; the class (all suites) only lines it up with later buildings. */
export const TIERS = [
  {
    code: "royal-family-suite",
    kind: "suite",
    name: t("Royal Family Suite", "ロイヤルファミリースイート", "皇家家庭套房", "皇家家庭套房", "로열 패밀리 스위트"),
  },
  {
    code: "large-family-suite",
    kind: "suite",
    name: t("Large Family Suite", "ラージファミリースイート", "大型家庭套房", "大型家庭套房", "라지 패밀리 스위트"),
  },
  {
    code: "family-suite",
    kind: "suite",
    name: t("Family Suite", "ファミリースイート", "家庭套房", "家庭套房", "패밀리 스위트"),
  },
] as const satisfies readonly Required<TierOption>[];

export type TierCode = (typeof TIERS)[number]["code"];

/** Units for sale each night, by tier code: 501 and 502 together, 402 and 602, and 601. */
export const UNITS: Record<TierCode, number> = {
  "royal-family-suite": 1,
  "large-family-suite": 2,
  "family-suite": 1,
};

/** Every bed kind spelled out: the fixture's defaults (king beds on top, singles below) are not this building's. */
const beds = ({ double = 0, sofa = 0 }: { double?: number; sofa?: number }): BedMix => ({
  kingBeds: 0,
  queenBeds: 0,
  doubleBeds: double,
  singleBeds: 0,
  sofaBeds: sofa,
});

const rooms = {
  "royal-family-suite": {
    description: t(
      "Apartments 501 and 502, connected and booked together: four bedrooms with seven double beds and a sofa bed, and in each apartment its own kitchen, living room and balcony.",
      "コネクティングルームでつながった501号室と502号室をまとめてご利用いただけます。寝室は4室で、ダブルベッド7台とソファベッド1台。それぞれの部屋にキッチン、リビング、ベランダがあります。",
      "501和502两套相通的公寓一起预订：四间卧室共有七张双人床和一张沙发床，每套公寓各有厨房、客厅和阳台。",
      "501和502兩間相通的公寓一起預訂：四間臥室共有七張雙人床和一張沙發床，每間公寓各有廚房、客廳和陽台。",
      "서로 연결된 501호와 502호를 함께 이용합니다. 침실 4개에 더블 침대 7개와 소파 베드 1개가 있고, 호실마다 주방, 거실, 발코니가 따로 있습니다.",
    ),
    ...beds({ double: 7, sofa: 1 }),
    maxGuests: 15,
  },
  // One listing for two units whose beds differ: the count is 602's four doubles, the bed line says "double or
  // semi-double" (src/components/rooms/room-view.ts) and the description which is which.
  "large-family-suite": {
    description: t(
      "Apartment 402 or 602: two bedrooms, a kitchen, a living room and a balcony. 602 has four double beds; 402 has three double beds and a semi-double.",
      "402号室または602号室。寝室2室、キッチン、リビング、ベランダ付き。602号室はダブルベッド4台、402号室はダブルベッド3台とセミダブルベッド1台です。",
      "402或602号公寓：两间卧室，带厨房、客厅和阳台。602有四张双人床；402有三张双人床和一张小双人床（semi-double）。",
      "402或602號公寓：兩間臥室，附廚房、客廳和陽台。602有四張雙人床；402有三張雙人床和一張小雙人床（semi-double）。",
      "402호 또는 602호: 침실 2개와 주방, 거실, 발코니. 602호는 더블 침대 4개, 402호는 더블 침대 3개와 세미더블 침대 1개입니다.",
    ),
    ...beds({ double: 4 }),
    maxGuests: 8,
  },
  "family-suite": {
    description: t(
      "Apartment 601: one bedroom with three double beds, a kitchen, a living room and a balcony.",
      "601号室。ダブルベッド3台の寝室に、キッチン、リビング、ベランダ付き。",
      "601号公寓：一间有三张双人床的卧室，带厨房、客厅和阳台。",
      "601號公寓：一間有三張雙人床的臥室，附廚房、客廳和陽台。",
      "601호: 더블 침대 3개가 있는 침실과 주방, 거실, 발코니.",
    ),
    ...beds({ double: 3 }),
    maxGuests: 6,
  },
} satisfies Record<TierCode, object>;

const ratePlanName = t("Standard rate", "スタンダードプラン", "标准价", "標準價", "기본 요금");

// The site's "14日前100%" (no-shows included), read by the calendar as Japanese terms are: the whole 14th day before
// the check-in date costs 100%. So cancelling is free until 00:00 JST that day, 14 days and 15 hours before 15:00.
export const FREE_UNTIL_HOURS = 14 * 24 + 15;
const policyName = t(
  "Free cancellation up to 15 days before the check-in date; from 14 days before, and for a no-show, 100% of the total",
  "チェックイン日の15日前まで無料。14日前からのキャンセルと無断不泊は合計金額の100%",
  "截至入住日前15天可免费取消；自入住日前14天起取消或未入住，收取总价的100%",
  "截至入住日前15天可免費取消；自入住日前14天起取消或未入住，收取總價的100%",
  "체크인 15일 전까지 무료 취소, 체크인 14일 전부터 취소 및 노쇼는 총 금액의 100%",
);

function build(): PropertyFixture {
  const fixture = buildPropertyFixture({
    n: 1,
    slug: SLUGS.arahaStay,
    region: places.okinawa,
    area: places.chatan,
    tiers: [...TIERS],
    rules: [{ hoursBeforeCheckIn: FREE_UNTIL_HOURS, chargeBasisPoints: 0 }],
    // A plan's own rate is the shoulder season's, the most common; rate days (build.ts) set the off and top ones.
    roomTypes: Object.fromEntries(
      TIERS.map(({ code, name }) => [
        code,
        {
          ...rooms[code],
          name,
          sizeSqm: SIZE_NOT_PUBLISHED,
          nightlyRate: SITE_PRICES[code].shoulder,
        },
      ]),
    ),
    property: {
      name: t("Araha Stay", "アラハステイ", "Araha Stay", "Araha Stay", "Araha Stay"),
      tagline: t(
        "Apartments for families and groups in Chatan, Okinawa",
        "沖縄・北谷で、家族やグループでゆったり泊まれるアパートメント",
        "冲绳北谷，适合家庭和结伴出游的宽敞公寓",
        "沖繩北谷，適合家庭和結伴出遊的寬敞公寓",
        "가족과 일행이 함께 머물기 좋은 오키나와 차탄의 아파트",
      ),
      description: t(
        "Apartments for six to fifteen guests on Route 58 in Kitamae, each with a full kitchen, a washer and a dryer. Free parking, a lift and a rooftop terrace, with Araha Beach about five minutes away by car.",
        "北前の国道58号線沿いにある、6名様から15名様まで泊まれるアパートメント。どの部屋にもフルキッチンと洗濯機、乾燥機があります。無料駐車場、エレベーター、屋上テラス付きで、アラハビーチまでは車で約5分です。",
        "位于北前58号国道旁的公寓，可住6至15人，每套都有全套厨房、洗衣机和烘干机。设有免费停车场、电梯和屋顶露台，开车约5分钟即到安良波海滩。",
        "位於北前58號國道旁的公寓，可住6至15人，每間都有完整廚房、洗衣機和烘乾機。設有免費停車場、電梯和屋頂露台，開車約5分鐘即到安良波海灘。",
        "기타마에 58번 국도변에 있는 6~15명용 아파트로, 모든 호실에 풀 키친과 세탁기, 건조기가 있습니다. 무료 주차장, 엘리베이터, 옥상 테라스가 있고 아라하 비치까지 차로 약 5분입니다.",
      ),
      // A public business address, as the building's own site gives it, and in Latin letters for guests who read
      // no Japanese (Korean guests read it too, through the fallback chain: src/i18n/hotel.ts).
      countryCode: "JP",
      postalCode: "904-0117",
      administrativeArea: "沖縄県",
      locality: "中頭郡北谷町",
      addressLine1: "北前1丁目12-1",
      addressLine2: null,
      addressForms: { en: "1-12-1 Kitamae, Chatan, Nakagami District, Okinawa 904-0117" },
      // Where the building's own site puts it on its map.
      latitude: 26.2979,
      longitude: 127.7581,
      checkInTime: "15:00",
      checkOutTime: "11:00",
      timezone: SITE_TIME_ZONE,
      currency: "JPY",
      taxName: CONSUMPTION_TAX.name,
      taxBasisPoints: CONSUMPTION_TAX.basisPoints,
      pricesIncludeTax: CONSUMPTION_TAX.included,
      taxRounding: CONSUMPTION_TAX.rounding,
    },
  });
  // One plan per unit, as on the site. Room type codes are the tier codes.
  const tierCode = (tierId: string) => fixture.tiers.find((tier) => tier.id === tierId)?.code;
  return {
    ...fixture,
    roomTypes: fixture.roomTypes.map((room) => ({ ...room, code: tierCode(room.tierId) ?? room.code })),
    policy: { ...fixture.policy, code: "full-from-14-days-before", name: policyName },
    ratePlans: fixture.ratePlans
      .filter((plan) => plan.refundable)
      .map((plan) => ({ ...plan, code: "standard", name: ratePlanName })),
    fees: [],
  };
}

export const building: PropertyFixture = build();

/** A tier's fixture rows: the tier, its room type and the room type's one rate plan. */
export function roomOf(code: TierCode) {
  const tier = building.tiers.find((entry) => entry.code === code);
  const roomType = building.roomTypes.find((room) => room.tierId === tier?.id);
  const ratePlan = building.ratePlans.find((plan) => plan.roomTypeId === roomType?.id);
  if (!tier || !roomType || !ratePlan) throw new Error(`no ${code} at ${building.property.slug}`);
  return { tier, roomType, ratePlan };
}
