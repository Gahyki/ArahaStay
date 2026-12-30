import type { CancellationRule, LocalizedText } from "@gahyki/thehotel";
import {
  buildPropertyFixture,
  type PropertyFixture,
  type PropertyFixtureOptions,
  type TierOption,
} from "@gahyki/thehotel/testing";
import { SLUGS } from "./plan.ts";
import { t } from "./text.ts";

// The demo's properties: structure and names in all five languages. SAMPLE data, not a real listing.
// Addresses use block number 0, which no real address has.

const places = {
  okinawa: {
    code: "okinawa",
    name: t("Okinawa Island", "沖縄本島", "冲绳本岛", "沖繩本島", "오키나와 본섬"),
    sortOrder: 1,
  },
  miyako: {
    code: "miyako",
    name: t("Miyako Islands", "宮古諸島", "宫古群岛", "宮古群島", "미야코 제도"),
    sortOrder: 2,
  },
  chatan: { code: "chatan", name: t("Chatan", "北谷町", "北谷町", "北谷町", "차탄"), sortOrder: 1 },
  miyakojima: {
    code: "miyakojima",
    name: t("Miyakojima", "宮古島市", "宫古岛市", "宮古島市", "미야코지마"),
    sortOrder: 1,
  },
};

const doubleKing = t("Double King", "ダブルキング", "双特大床房", "雙特大床房", "더블 킹");
const tiers = {
  familySuite: {
    code: "family_suite",
    kind: "suite",
    name: t("Family Suite", "ファミリースイート", "家庭套房", "家庭套房", "패밀리 스위트"),
  },
  juniorSuite: {
    code: "junior_suite",
    kind: "suite",
    name: t("Junior Suite", "ジュニアスイート", "小型套房", "小型套房", "주니어 스위트"),
  },
  deluxeTwin: {
    code: "deluxe_twin",
    kind: "deluxe",
    name: t("Deluxe Twin", "デラックスツイン", "豪华双床房", "豪華雙床房", "디럭스 트윈"),
  },
  deluxeDouble: {
    code: "deluxe_double",
    kind: "deluxe",
    name: t("Deluxe Double", "デラックスダブル", "豪华大床房", "豪華雙人房", "디럭스 더블"),
  },
  superiorDouble: {
    code: "superior_double",
    kind: "superior",
    name: t("Superior Double", "スーペリアダブル", "高级大床房", "高級雙人房", "슈페리어 더블"),
  },
  standardTwin: {
    code: "standard_twin",
    kind: "standard",
    name: t("Standard Twin", "スタンダードツイン", "标准双床房", "標準雙床房", "스탠다드 트윈"),
  },
} satisfies Record<string, Required<TierOption>>;

const rooms = {
  double_king: {
    name: doubleKing,
    description: t(
      "Two king-size beds, a full kitchen, a washer-dryer and a large balcony.",
      "キングサイズベッド2台、フルキッチン、洗濯乾燥機、広いバルコニー付き。",
      "两张特大床，配备完整厨房、洗烘一体机和宽敞阳台。",
      "兩張特大床，配備完整廚房、洗烘衣機和寬敞陽台。",
      "킹사이즈 침대 2개, 풀 키친, 세탁 건조기, 넓은 발코니.",
    ),
    kingBeds: 2,
    sofaBeds: 1,
    maxGuests: 5,
    sizeSqm: 82,
  },
  family_suite: {
    name: tiers.familySuite.name,
    description: t(
      "A king bed and two singles in two bedrooms, with a kitchen for family meals.",
      "2つの寝室にキングベッド1台とシングルベッド2台。家族の食事に便利なキッチン付き。",
      "两间卧室，一张特大床和两张单人床，厨房方便全家做饭。",
      "兩間臥室，一張特大床和兩張單人床，廚房方便全家下廚。",
      "침실 2개에 킹 침대 1개와 싱글 침대 2개, 가족 식사를 위한 주방.",
    ),
    kingBeds: 1,
    singleBeds: 2,
    maxGuests: 4,
    sizeSqm: 65,
  },
  junior_suite: {
    name: tiers.juniorSuite.name,
    description: t(
      "A queen bed and a sofa bed in one open room with a kitchenette.",
      "クイーンベッドとソファベッドのある開放的な一室。簡易キッチン付き。",
      "开放式房间，一张加大双人床和一张沙发床，带小厨房。",
      "開放式房間，一張加大雙人床和一張沙發床，附小廚房。",
      "퀸 침대와 소파 베드가 있는 오픈형 객실, 간이 주방 포함.",
    ),
    queenBeds: 1,
    sofaBeds: 1,
    maxGuests: 3,
    sizeSqm: 48,
  },
  deluxe_twin: {
    name: tiers.deluxeTwin.name,
    description: t(
      "Two single beds, a sitting area and a balcony.",
      "シングルベッド2台、くつろぎスペース、バルコニー付き。",
      "两张单人床，带休息区和阳台。",
      "兩張單人床，附休息區和陽台。",
      "싱글 침대 2개, 휴식 공간, 발코니.",
    ),
    singleBeds: 2,
    maxGuests: 2,
    sizeSqm: 40,
  },
  deluxe_double: {
    name: tiers.deluxeDouble.name,
    description: t(
      "A queen bed, a sitting area and a sea-facing window.",
      "クイーンベッド、くつろぎスペース、海側の窓。",
      "一张加大双人床，带休息区和面海的窗户。",
      "一張加大雙人床，附休息區和面海的窗戶。",
      "퀸 침대, 휴식 공간, 바다 쪽 창.",
    ),
    singleBeds: 0,
    queenBeds: 1,
    maxGuests: 2,
    sizeSqm: 38,
  },
  superior_double: {
    name: tiers.superiorDouble.name,
    description: t(
      "A double bed and a compact kitchen.",
      "ダブルベッドとコンパクトなキッチン。",
      "一张双人床和一个小厨房。",
      "一張雙人床和一個小廚房。",
      "더블 침대와 소형 주방.",
    ),
    singleBeds: 0,
    doubleBeds: 1,
    maxGuests: 2,
    sizeSqm: 32,
  },
  standard_twin: {
    name: tiers.standardTwin.name,
    description: t(
      "Two single beds and everything you need for a short stay.",
      "シングルベッド2台。短い滞在に必要なものがそろっています。",
      "两张单人床，短住所需一应俱全。",
      "兩張單人床，短住所需一應俱全。",
      "싱글 침대 2개, 짧은 숙박에 필요한 모든 것.",
    ),
    singleBeds: 2,
    maxGuests: 2,
    sizeSqm: 28,
  },
};

const ratePlanNames = {
  flex: t("Flexible", "フレキシブル", "灵活取消", "彈性取消", "유연한 요금"),
  nonref: t("Non-refundable", "返金不可", "不可退款", "不可退款", "환불 불가"),
};
const cleaningFee = t("Cleaning fee", "清掃料", "清洁费", "清潔費", "청소비");

interface PropertyInput {
  n: number;
  slug: string;
  /** Tax-exclusive flexible rate per tier code; the non-refundable plan is 10% less. */
  rates: Record<string, number>;
  region: typeof places.okinawa;
  area: typeof places.chatan;
  lowerTiers: Required<TierOption>[];
  rules: CancellationRule[];
  policyName: LocalizedText;
  property: PropertyFixtureOptions["property"];
}

function build(input: PropertyInput): PropertyFixture {
  const fixture = buildPropertyFixture({
    ...input,
    topTierName: doubleKing,
    roomTypes: Object.fromEntries(
      ["double_king", ...input.lowerTiers.map((tier) => tier.code)].map((code) => [
        code,
        { ...rooms[code as keyof typeof rooms], nightlyRateYen: input.rates[code] },
      ]),
    ),
  });
  return {
    ...fixture,
    policy: { ...fixture.policy, code: `${input.slug}-standard`, name: input.policyName },
    ratePlans: fixture.ratePlans.map((plan) => ({
      ...plan,
      name: ratePlanNames[plan.code as keyof typeof ratePlanNames],
    })),
    fees: fixture.fees.map((fee) => ({ ...fee, name: cleaningFee })),
  };
}

export const demoProperties: PropertyFixture[] = [
  build({
    n: 1,
    slug: SLUGS.arahaBeach,
    rates: { double_king: 36_000, family_suite: 30_000, deluxe_twin: 21_000, standard_twin: 15_000 },
    region: places.okinawa,
    area: places.chatan,
    lowerTiers: [tiers.familySuite, tiers.deluxeTwin, tiers.standardTwin],
    rules: [
      { hoursBeforeCheckIn: 48, chargeBasisPoints: 0 },
      { hoursBeforeCheckIn: 24, chargeBasisPoints: 5000 },
    ],
    policyName: t(
      "Free cancellation until 48 hours before check-in, then 50% until 24 hours before",
      "チェックイン48時間前まで無料、24時間前まで50%",
      "入住前48小时之前可免费取消，之后至入住前24小时收取50%",
      "入住前48小時之前可免費取消，之後至入住前24小時收取50%",
      "체크인 48시간 전까지 무료 취소, 24시간 전까지 50%",
    ),
    property: {
      name: t(
        "Araha Stay Beachside",
        "Araha Stay ビーチサイド",
        "Araha Stay 海滨馆",
        "Araha Stay 海濱館",
        "Araha Stay 비치사이드",
      ),
      tagline: t(
        "Roomy apartments minutes from Araha Beach",
        "アラハビーチまですぐの広々としたアパートメント",
        "距安良波海滩仅几分钟的宽敞公寓",
        "距安良波海灘僅幾分鐘的寬敞公寓",
        "아라하 비치까지 몇 분 거리의 넓은 아파트",
      ),
      description: t(
        "Cook together, dry the beach towels, and watch the sunset over the East China Sea from your balcony.",
        "みんなで料理をして、ビーチタオルを乾かし、バルコニーから東シナ海に沈む夕日を眺めましょう。",
        "一起下厨，晾干沙滩巾，在阳台上看夕阳落入东海。",
        "一起下廚，晾乾海灘巾，在陽台上看夕陽落入東海。",
        "함께 요리하고 비치 타월을 말리며, 발코니에서 동중국해로 지는 노을을 바라보세요.",
      ),
      postalCode: "904-0116",
      prefecture: "沖縄県",
      municipality: "中頭郡北谷町",
      streetAddress: "北前0-3-12",
      romanizedAddress: "0-3-12 Kitamae, Chatan, Nakagami District, Okinawa 904-0116",
      latitude: 26.3055,
      longitude: 127.7593,
    },
  }),
  build({
    n: 2,
    slug: SLUGS.americanVillage,
    rates: { double_king: 34_000, junior_suite: 24_000, superior_double: 17_000 },
    region: places.okinawa,
    area: places.chatan,
    lowerTiers: [tiers.juniorSuite, tiers.superiorDouble],
    rules: [
      { hoursBeforeCheckIn: 168, chargeBasisPoints: 0 },
      { hoursBeforeCheckIn: 72, chargeBasisPoints: 3000 },
      { hoursBeforeCheckIn: 24, chargeBasisPoints: 5000 },
    ],
    policyName: t(
      "Free cancellation until 7 days before check-in, then 30% until 72 hours and 50% until 24 hours before",
      "チェックイン7日前まで無料、72時間前まで30%、24時間前まで50%",
      "入住前7天之前可免费取消，之后至72小时前收取30%，至24小时前收取50%",
      "入住前7天之前可免費取消，之後至72小時前收取30%，至24小時前收取50%",
      "체크인 7일 전까지 무료 취소, 72시간 전까지 30%, 24시간 전까지 50%",
    ),
    property: {
      name: t(
        "Araha Stay Village",
        "Araha Stay ヴィレッジ",
        "Araha Stay 美国村馆",
        "Araha Stay 美國村館",
        "Araha Stay 빌리지",
      ),
      tagline: t(
        "Shops, cafés and the seawall at your door",
        "ショップやカフェ、海辺の遊歩道がすぐそこに",
        "商店、咖啡馆和海堤就在门口",
        "商店、咖啡館和海堤就在門口",
        "상점과 카페, 방파제 산책로가 바로 앞에",
      ),
      description: t(
        "Stay near American Village and spend the evenings by the sea, then come home to a full kitchen.",
        "美浜アメリカンビレッジの近くに滞在し、夜は海辺で過ごして、フルキッチンのある部屋へ。",
        "住在美国村附近，傍晚在海边漫步，回来还有完整的厨房。",
        "住在美國村附近，傍晚在海邊散步，回來還有完整的廚房。",
        "아메리칸 빌리지 근처에 머물며 저녁엔 바닷가에서, 돌아오면 풀 키친이 있는 숙소에서.",
      ),
      postalCode: "904-0115",
      prefecture: "沖縄県",
      municipality: "中頭郡北谷町",
      streetAddress: "美浜0-8-5",
      romanizedAddress: "0-8-5 Mihama, Chatan, Nakagami District, Okinawa 904-0115",
      latitude: 26.3164,
      longitude: 127.7573,
    },
  }),
  build({
    n: 3,
    slug: SLUGS.miyakojima,
    rates: { double_king: 40_000, deluxe_double: 24_000, standard_twin: 16_000 },
    region: places.miyako,
    area: places.miyakojima,
    lowerTiers: [tiers.deluxeDouble, tiers.standardTwin],
    rules: [{ hoursBeforeCheckIn: 72, chargeBasisPoints: 0 }],
    policyName: t(
      "Free cancellation until 72 hours before check-in",
      "チェックイン72時間前まで無料",
      "入住前72小时之前可免费取消",
      "入住前72小時之前可免費取消",
      "체크인 72시간 전까지 무료 취소",
    ),
    property: {
      name: t(
        "Araha Stay Miyakojima",
        "Araha Stay 宮古島",
        "Araha Stay 宫古岛",
        "Araha Stay 宮古島",
        "Araha Stay 미야코지마",
      ),
      tagline: t(
        "Island time with room to spread out",
        "ゆったり過ごせる島の時間",
        "宽敞自在的海岛时光",
        "寬敞自在的海島時光",
        "여유롭게 즐기는 섬의 시간",
      ),
      description: t(
        "Clear water, quiet roads and a kitchen for fresh fish from the market.",
        "透き通る海、静かな道、市場の新鮮な魚を料理できるキッチン。",
        "清澈的海水、安静的道路，还有厨房可以料理市场买来的鲜鱼。",
        "清澈的海水、安靜的道路，還有廚房可以料理市場買來的鮮魚。",
        "맑은 바다와 조용한 길, 시장의 신선한 생선을 요리할 수 있는 주방.",
      ),
      postalCode: "906-0000",
      prefecture: "沖縄県",
      municipality: "宮古島市",
      streetAddress: "平良0-2-7",
      romanizedAddress: "0-2-7 Hirara, Miyakojima, Okinawa 906-0000",
      latitude: 24.8055,
      longitude: 125.2811,
      checkInTime: "16:00",
      checkOutTime: "10:00",
    },
  }),
];
