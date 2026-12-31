import type { LocalizedText } from "@gahyki/thehotel";
import { t } from "../../src/seed/text.ts";

// Which of the owner's photos fill which slot, and their alt text. `npm run photos:import -- <folder>` reads the
// files named here from that folder. The gallery is the whole building; each room card shows one of its own
// units (502 for the Royal Family Suite, 402 for the Large Family Suite, 601 for the Family Suite). The logo is the
// owner's too, from the same folder.

export interface PhotoPlan {
  /** By id; the id names the output file. */
  photos: Record<string, { file: string; alt: LocalizedText }>;
  /** position: the CSS object-position that keeps the subject in view where the hero crops the photo. */
  hero: { photo: string; position?: string };
  /** By property slug. rooms are by room type code; places show with the map. */
  properties: Record<
    string,
    { gallery: string[]; rooms: Record<string, string>; places: { photo: string; caption: LocalizedText }[] }
  >;
  /**
   * The site's logo, a PNG with transparency, whole in the footer. The header shows its `wordmark`: the original
   * from row `top` down (pixels of the original).
   */
  logo?: { file: string; alt: LocalizedText; wordmark: { top: number; alt: LocalizedText } };
}

export const plan: PhotoPlan = {
  photos: {
    "living-dining-teal": {
      file: "top-header01.jpg",
      alt: t(
        "Open-plan living and dining room with teal leather armchairs, a marble dining table and an island kitchen",
        "ティールの革張りアームチェア、大理石のダイニングテーブル、アイランドキッチンがある開放的なリビングダイニング",
        "开放式客餐厅，配有青绿色皮革扶手椅、大理石餐桌和岛式厨房",
        "開放式客餐廳，配有青綠色皮革扶手椅、大理石餐桌和中島廚房",
        "청록색 가죽 안락의자와 대리석 식탁, 아일랜드 주방이 있는 탁 트인 거실 겸 식당",
      ),
    },
    "living-blue-sofa": {
      file: "top-head-pc-03.jpg",
      alt: t(
        "Bright living room with a light-blue sofa and a massage chair, the dining table and kitchen beyond",
        "水色のソファとマッサージチェアがある明るいリビング。奥にダイニングテーブルとキッチン",
        "明亮的客厅，有浅蓝色沙发和按摩椅，里面是餐桌和厨房",
        "明亮的客廳，有淺藍色沙發和按摩椅，後方是餐桌和廚房",
        "하늘색 소파와 안마의자가 있는 밝은 거실, 안쪽으로 식탁과 주방",
      ),
    },
    "long-table": {
      file: "royal-501-slide01.jpg",
      alt: t(
        "A long dining table set for a big group, with white chairs and the kitchen behind",
        "大人数向けにセッティングされた長いダイニングテーブルと白い椅子。奥にキッチン",
        "为一大群人摆好餐具的长餐桌和白色椅子，后面是厨房",
        "為一大群人擺好餐具的長餐桌和白色椅子，後方是廚房",
        "여럿이 함께 앉도록 차려진 긴 식탁과 흰 의자, 뒤쪽에 주방",
      ),
    },
    "bedroom-three-doubles": {
      file: "top-head-pc-02.jpg",
      alt: t(
        "Bedroom with three double beds, two of them beyond an open sliding partition",
        "ダブルベッドが3台ある寝室。開いた間仕切りの奥に2台",
        "有三张双人床的卧室，其中两张在敞开的推拉隔断后面",
        "有三張雙人床的臥室，其中兩張在敞開的拉門隔間後方",
        "더블 침대 3개가 있는 침실, 그중 2개는 열린 미닫이 칸막이 너머",
      ),
    },
    kitchen: {
      file: "room402-slide06.jpg",
      alt: t(
        "Kitchen with an island sink, a gas hob, a fridge, a microwave, a rice cooker and a kettle",
        "シンク付きのアイランドカウンター、ガスコンロ、冷蔵庫、電子レンジ、炊飯器、電気ケトルがあるキッチン",
        "厨房，配有岛台水槽、燃气灶、冰箱、微波炉、电饭煲和电热水壶",
        "廚房，配有中島水槽、瓦斯爐、冰箱、微波爐、電子鍋和電熱水壺",
        "아일랜드 싱크대, 가스레인지, 냉장고, 전자레인지, 전기밥솥, 전기 주전자가 있는 주방",
      ),
    },
    bathtub: {
      file: "bathroom.jpg",
      alt: t(
        "Bathroom with a freestanding bathtub, a shower and a window with blinds",
        "置き型のバスタブとシャワー、ブラインド付きの窓がある浴室",
        "浴室，有独立式浴缸、淋浴和带百叶帘的窗户",
        "浴室，有獨立式浴缸、淋浴和附百葉簾的窗戶",
        "독립형 욕조와 샤워기, 블라인드가 달린 창이 있는 욕실",
      ),
    },
    parking: {
      file: "parking.jpg",
      alt: t(
        "Covered parking with marked bays on the building's ground floor",
        "建物1階の区画線が引かれた屋根付き駐車場",
        "大楼一层划有车位线的室内停车场",
        "大樓一樓畫有停車格的室內停車場",
        "주차 구획선이 그어진 건물 1층의 지붕 있는 주차장",
      ),
    },
    "living-yellow": {
      file: "royal-502-slide01.jpg",
      alt: t(
        "Large living room with yellow polka-dot armchairs, a grey sofa and a yellow rug, the dining table and kitchen behind",
        "黄色の水玉模様のアームチェア、グレーのソファ、黄色のラグがある広いリビング。奥にダイニングテーブルとキッチン",
        "宽敞的客厅，有黄色波点扶手椅、灰色沙发和黄色地毯，后面是餐桌和厨房",
        "寬敞的客廳，有黃色圓點扶手椅、灰色沙發和黃色地毯，後方是餐桌和廚房",
        "노란 물방울무늬 안락의자, 회색 소파, 노란 러그가 있는 넓은 거실, 뒤쪽에 식탁과 주방",
      ),
    },
    "living-cream-sofa": {
      file: "room402-slide01.jpg",
      alt: t(
        "Living, dining and kitchen in one room: a cream leather sofa, a red wingback armchair, a table for four and an island kitchen",
        "クリーム色の革張りソファ、赤いウイングバックチェア、4人掛けのテーブル、アイランドキッチンがひと続きになったリビングダイニング",
        "客厅、餐厅和厨房连成一体：奶油色皮沙发、红色高背扶手椅、四人餐桌和岛式厨房",
        "客廳、餐廳和廚房連成一體：奶油色皮沙發、紅色高背扶手椅、四人餐桌和中島廚房",
        "크림색 가죽 소파, 빨간 윙백 체어, 4인용 식탁, 아일랜드 주방이 하나로 이어진 거실 겸 식당",
      ),
    },
    "bedroom-blue-headboards": {
      file: "room402-slide04.jpg",
      alt: t(
        "Two beds with blue tufted headboards under a window with a pink blind",
        "ピンクのローマンシェードが掛かった窓の下に、青いボタン留めのヘッドボードのベッドが2台",
        "粉色罗马帘窗下的两张床，配蓝色拉扣床头板",
        "粉色羅馬簾窗下的兩張床，配藍色拉扣床頭板",
        "분홍색 블라인드가 내려진 창 아래, 파란 버튼 장식 헤드보드의 침대 2개",
      ),
    },
    // Named 601 by the site, but shown in 602's gallery: 602's beds are all doubles.
    "bedroom-wood-beds": {
      file: "2026-601-02.jpg",
      alt: t(
        "Two double beds with wooden frames and beige runners in front of a navy blind",
        "紺色のブラインドの前に、ベージュのベッドスローを掛けた木製フレームのダブルベッドが2台",
        "藏青色卷帘前的两张木框双人床，铺着米色床旗",
        "深藍色捲簾前的兩張木框雙人床，鋪著米色床旗",
        "남색 블라인드 앞, 베이지색 베드 러너를 깐 원목 프레임 더블 침대 2개",
      ),
    },
    "bedroom-three-doubles-601": {
      file: "top-family-room.jpg",
      alt: t(
        "Bedroom with three double beds and teal and navy cushions, one bed beyond a folding partition",
        "ティールと紺のクッションを置いたダブルベッドが3台ある寝室。1台は折れ戸の間仕切りの向こう側",
        "有三张双人床的卧室，摆着青绿色和藏青色靠垫，其中一张床在折叠隔断的另一侧",
        "有三張雙人床的臥室，擺著青綠色和深藍色靠墊，其中一張床在摺疊隔間的另一側",
        "청록색과 남색 쿠션이 놓인 더블 침대 3개가 있는 침실, 침대 1개는 접이식 칸막이 너머",
      ),
    },
    "araha-beach": {
      file: "access.jpg",
      alt: t(
        "Araha Beach on a sunny day: white sand, turquoise water, a rocky islet and a palm-lined promenade",
        "晴れた日のアラハビーチ。白い砂浜、青緑色の海、岩の小島、ヤシ並木の遊歩道",
        "晴天的安良波海滩：白色沙滩、碧绿海水、礁石小岛和棕榈树成行的步道",
        "晴天的安良波海灘：白色沙灘、碧綠海水、礁石小島和棕櫚樹成排的步道",
        "맑은 날의 아라하 비치: 하얀 모래사장, 청록빛 바다, 바위섬, 야자수가 늘어선 산책로",
      ),
    },
    "american-village": {
      file: "american-village.jpg",
      alt: t(
        "Shops and palm trees at American Village under a blue sky, with a small Statue of Liberty replica",
        "青空の下の美浜アメリカンビレッジ。ショップとヤシの木、小さな自由の女神像",
        "蓝天下的美滨美国村：商店、棕榈树和一座小型自由女神像",
        "藍天下的美濱美國村：商店、棕櫚樹和一座小型自由女神像",
        "파란 하늘 아래 미하마 아메리칸 빌리지의 상점과 야자수, 작은 자유의 여신상",
      ),
    },
    "seaside-walk": {
      file: "area-guide.jpg",
      alt: t(
        "Palm-lined seaside walk with café tables, looking out over the open sea",
        "カフェのテーブルが並ぶヤシ並木の海沿いの遊歩道と、広がる海",
        "棕榈树成行的海边步道，摆着咖啡桌，面向开阔的大海",
        "棕櫚樹成排的海邊步道，擺著咖啡桌，面向開闊的大海",
        "카페 테이블이 놓인 야자수 해변 산책로와 탁 트인 바다",
      ),
    },
  },
  // araha-stay.jp's own logo (1885 × 587): a small Japanese line, the name in script and a rule in sand, navy and
  // aqua. Its small line is a blur at the header's height, so the header shows rows 116 down: the name and the rule.
  logo: {
    file: "logo.png",
    alt: t(
      "Araha Stay, Okinawa resort condominium",
      "沖縄リゾートコンドミニアム アラハステイ",
      "Araha Stay 冲绳度假公寓",
      "Araha Stay 沖繩度假公寓",
      "Araha Stay 오키나와 리조트 콘도미니엄",
    ),
    // The wordmark shows the Latin name alone, so it is named by those words in every language (WCAG 2.5.3, label in
    // name: "Araha Stay" said to voice control reaches the header's home link on the Japanese page too).
    wordmark: { top: 116, alt: t("Araha Stay", "Araha Stay", "Araha Stay", "Araha Stay", "Araha Stay") },
  },
  // The sea first. Phones show about half of this wide photo: keep the islet and the shallows in it; from md up the
  // box is a little wider than the photo, so a bit more sand than sky.
  hero: { photo: "araha-beach", position: "28% 60%" },
  properties: {
    "araha-stay": {
      // The cover differs from the hero, so the home page never shows one photo twice (the home page leaves the
      // hero's photo out of the neighborhood's).
      gallery: [
        "living-blue-sofa",
        "long-table",
        "bedroom-three-doubles",
        "kitchen",
        "living-dining-teal",
        "bedroom-blue-headboards",
        "bedroom-wood-beds",
        "bathtub",
        "parking",
      ],
      // By room type code: a photo of that listing's own unit.
      rooms: {
        "royal-family-suite": "living-yellow",
        "large-family-suite": "living-cream-sofa",
        "family-suite": "bedroom-three-doubles-601",
      },
      // The sea before the shops: the home page shows these one at a time, without the hero's photo.
      places: [
        { photo: "araha-beach", caption: t("Araha Beach", "アラハビーチ", "安良波海滩", "安良波海灘", "아라하 비치") },
        {
          photo: "seaside-walk",
          caption: t(
            "Seaside walk near American Village",
            "アメリカンビレッジ近くの海沿いの遊歩道",
            "美国村附近的海边步道",
            "美國村附近的海邊步道",
            "아메리칸 빌리지 근처 해변 산책로",
          ),
        },
        {
          photo: "american-village",
          caption: t(
            "American Village",
            "美浜アメリカンビレッジ",
            "美滨美国村",
            "美濱美國村",
            "미하마 아메리칸 빌리지",
          ),
        },
      ],
    },
  },
};
