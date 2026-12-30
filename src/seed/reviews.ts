import type { Locale, LocalizedText } from "@gahyki/thehotel";
import type { SLUGS } from "./plan.ts";
import { t } from "./text.ts";

// SAMPLE reviews: invented guests, written for the demo. Replace them with real, verified reviews before launch.

export interface SampleReview {
  /** The language the guest wrote in. */
  locale: Locale;
  /** 1 to 10. */
  rating: number;
  author: string;
  country: string;
  daysAgo: number;
  text: LocalizedText;
}

type Slug = (typeof SLUGS)[keyof typeof SLUGS];

export const reviewsBySlug: Record<Slug, SampleReview[]> = {
  "araha-beach": [
    {
      locale: "zh-TW",
      rating: 10,
      author: "Mei-ling L.",
      country: "TW",
      daysAgo: 12,
      text: t(
        "The apartment was even bigger than the photos, and our family of five was very comfortable. The kitchen had everything, so we shopped at the supermarket and cooked every day. Araha Beach is a few minutes' walk.",
        "写真よりも広く、5人家族でもとても快適でした。キッチン用品がそろっていて、毎日スーパーで買い物をして自炊しました。アラハビーチまで歩いて数分です。",
        "房间比照片还大，一家五口住得很舒服。厨房用品齐全，我们每天都去超市买菜自己做饭。走路到安良波海滩只要几分钟。",
        "房間比照片還大，一家五口住得很舒服。廚房用品齊全，我們每天都去超市買菜自己煮。走路到安良波海灘只要幾分鐘。",
        "사진보다 훨씬 넓어서 다섯 식구가 아주 편하게 지냈어요. 주방용품이 다 갖춰져 있어 매일 슈퍼에서 장을 봐서 요리했어요. 아라하 비치까지 걸어서 몇 분이면 갑니다.",
      ),
    },
    {
      locale: "ko",
      rating: 10,
      author: "Jiwoo P.",
      country: "KR",
      daysAgo: 20,
      text: t(
        "The sunset from the balcony was beautiful. With the washer-dryer, the kids' swimsuits were never a problem. We will definitely stay here again.",
        "バルコニーから見る夕日が本当にきれいでした。洗濯乾燥機があるので子どもの水着の洗濯も安心。次もここに泊まります。",
        "从阳台看到的夕阳真的很美。有洗烘一体机，孩子们的泳衣也不用担心。下次一定还住这里。",
        "從陽台看到的夕陽真的很美。有洗烘衣機，孩子們的泳衣也不用擔心。下次一定還住這裡。",
        "발코니에서 보는 석양이 정말 아름다웠어요. 세탁 건조기가 있어서 아이들 수영복 빨래도 걱정 없었어요. 다음에도 꼭 여기 묵을 거예요.",
      ),
    },
    {
      locale: "zh-CN",
      rating: 9,
      author: "Xiaoyu W.",
      country: "CN",
      daysAgo: 29,
      text: t(
        "The Double King was perfect for our two families travelling together, and American Village is five minutes away by car. The only small downside was the narrow car park entrance.",
        "キングベッド2台の部屋は、2家族一緒の旅行にぴったりでした。アメリカンビレッジまで車で5分。駐車場の入口が少し狭いのだけが残念でした。",
        "双特大床房很适合我们两家人一起住，开车五分钟就到美国村。唯一的小遗憾是停车场入口有点窄。",
        "雙特大床房很適合我們兩家人一起住，開車五分鐘就到美國村。唯一的小遺憾是停車場入口有點窄。",
        "더블 킹 객실이 두 가족이 함께 지내기에 딱이었고, 아메리칸 빌리지까지 차로 5분이에요. 주차장 입구가 조금 좁은 게 유일한 아쉬움이었어요.",
      ),
    },
    {
      locale: "ja",
      rating: 10,
      author: "Yuki T.",
      country: "JP",
      daysAgo: 38,
      text: t(
        "The best part is living here for a while: coffee on the balcony in the morning, a stroll on the beach in the evening. Clean, and check-in was smooth.",
        "暮らすように泊まれるのが一番の魅力。朝はバルコニーでコーヒー、夕方はビーチを散歩。清潔で、チェックインもスムーズでした。",
        "最大的魅力是可以像住在这里一样生活：早上在阳台喝咖啡，傍晚去海滩散步。干净整洁，入住也很顺利。",
        "最大的魅力是可以像住在這裡一樣生活：早上在陽台喝咖啡，傍晚去海灘散步。乾淨整潔，入住也很順利。",
        "현지에서 사는 것처럼 지낼 수 있는 게 가장 큰 매력이에요. 아침엔 발코니에서 커피, 저녁엔 해변 산책. 깨끗하고 체크인도 순조로웠어요.",
      ),
    },
    {
      locale: "en",
      rating: 9,
      author: "Sarah M.",
      country: "AU",
      daysAgo: 47,
      text: t(
        "Spacious, bright and spotless. The supermarket around the corner made self-catering easy, and it was quiet at night.",
        "広くて明るく、とても清潔。すぐ近くにスーパーがあって自炊も楽でした。夜も静かでした。",
        "宽敞明亮，一尘不染。转角就有超市，自己做饭很方便，晚上也很安静。",
        "寬敞明亮，一塵不染。轉角就有超市，自己煮飯很方便，晚上也很安靜。",
        "넓고 밝고 아주 깨끗해요. 모퉁이에 슈퍼가 있어서 직접 요리하기 편했고, 밤에도 조용했어요.",
      ),
    },
    {
      locale: "zh-TW",
      rating: 10,
      author: "Kuan-ting H.",
      country: "TW",
      daysAgo: 56,
      text: t(
        "Our third stay. The apartment is well kept and has everything we need. Travelling with grandparents and kids is no worry here.",
        "3回目の宿泊です。部屋の手入れが行き届いていて、必要なものがそろっています。祖父母や子ども連れでも安心です。",
        "第三次入住了。房间保持得很好，需要的东西都有。带老人和小孩一起来也完全不担心。",
        "第三次入住了。房間保持得很好，需要的東西都有。帶長輩和小孩一起來也完全不擔心。",
        "세 번째 숙박이에요. 객실 관리가 잘 되어 있고 필요한 건 다 있어요. 부모님과 아이들을 모시고 와도 전혀 걱정 없어요.",
      ),
    },
  ],
  "american-village": [
    {
      locale: "ko",
      rating: 10,
      author: "Hyunwoo K.",
      country: "KR",
      daysAgo: 9,
      text: t(
        "American Village is a three-minute walk, so coming back late was easy. The room was spacious and the beds were very comfortable.",
        "アメリカンビレッジまで歩いて3分なので、夜遅くまで遊んでも帰りが楽でした。部屋は広く、ベッドもとても快適でした。",
        "走路三分钟就到美国村，玩到很晚回来也很方便。房间宽敞，床也很舒服。",
        "走路三分鐘就到美國村，玩到很晚回來也很方便。房間寬敞，床也很舒服。",
        "아메리칸 빌리지까지 걸어서 3분이라 밤늦게까지 놀다 와도 편했어요. 방이 넓고 침대도 아주 편안했어요.",
      ),
    },
    {
      locale: "zh-CN",
      rating: 9,
      author: "Hao Z.",
      country: "CN",
      daysAgo: 18,
      text: t(
        "The evening stroll along the seawall to Sunset Beach is lovely. The kitchenette was enough for simple breakfasts.",
        "夕方、護岸沿いを歩いてサンセットビーチへ。景色が最高でした。ミニキッチンで簡単な朝食を作るには十分です。",
        "傍晚沿着海堤散步去日落海滩，风景特别好。房间的小厨房够我们做简单的早餐。",
        "傍晚沿著海堤散步去日落海灘，風景特別好。房間的小廚房夠我們做簡單的早餐。",
        "저녁에 방파제를 따라 선셋 비치까지 걷는 길이 정말 좋았어요. 간이 주방으로 간단한 아침 정도는 충분히 해 먹을 수 있어요.",
      ),
    },
    {
      locale: "zh-TW",
      rating: 9,
      author: "Pei-shan C.",
      country: "TW",
      daysAgo: 27,
      text: t(
        "Great location with lots of restaurants and cafés nearby. The room was clean and the washer-dryer was handy.",
        "立地が最高で、近くにレストランやカフェがたくさんあります。部屋は清潔で、洗濯乾燥機が便利でした。",
        "地点很棒，附近有很多餐厅和咖啡馆。房间干净，洗烘一体机很好用。",
        "地點很棒，附近有很多餐廳和咖啡廳。房間乾淨，洗烘衣機很好用。",
        "위치가 최고예요. 근처에 식당과 카페가 많아요. 객실은 깨끗하고 세탁 건조기가 편리했어요.",
      ),
    },
    {
      locale: "en",
      rating: 10,
      author: "Daniel R.",
      country: "US",
      daysAgo: 35,
      text: t(
        "We booked the Double King for four adults and still had room to spread out. Easy to find, and the check-in instructions were clear.",
        "大人4人でダブルキングを予約しましたが、それでもゆったり過ごせました。場所もわかりやすく、チェックインの案内も明確でした。",
        "我们四个成年人订了双特大床房，空间依然很宽裕。很好找，入住说明也很清楚。",
        "我們四個大人訂了雙特大床房，空間依然很寬敞。很好找，入住說明也很清楚。",
        "성인 네 명이 더블 킹을 예약했는데도 공간이 넉넉했어요. 찾기 쉽고 체크인 안내도 명확했어요.",
      ),
    },
    {
      locale: "ja",
      rating: 8,
      author: "Kenta S.",
      country: "JP",
      daysAgo: 44,
      text: t(
        "The area gets a little lively at weekends, but with the windows closed you hardly notice. A handy base for shopping and eating out.",
        "週末は周辺が少しにぎやかですが、窓を閉めれば気になりません。買い物にも食事にも便利な立地です。",
        "周末附近有点热闹，不过关上窗户就听不到了。购物和吃饭都很方便。",
        "週末附近有點熱鬧，不過關上窗戶就聽不到了。購物和吃飯都很方便。",
        "주말에는 주변이 조금 북적이지만 창문을 닫으면 신경 쓰이지 않아요. 쇼핑하고 식사하기 편한 위치예요.",
      ),
    },
  ],
  miyakojima: [
    {
      locale: "zh-TW",
      rating: 10,
      author: "Ya-ting W.",
      country: "TW",
      daysAgo: 15,
      text: t(
        "The sea on Miyakojima is stunning! The apartment has a full kitchen, so we cooked fresh fish from the market.",
        "宮古島の海は本当にきれい！フルキッチン付きなので、市場で買った新鮮な魚を自分たちで料理しました。",
        "宫古岛的海真的太美了！房间有全套厨房，我们买了市场的鲜鱼回来自己做。",
        "宮古島的海真的太美了！房間有完整廚房，我們買了市場的鮮魚回來自己料理。",
        "미야코지마 바다는 정말 아름다워요! 풀 키친이 있어서 시장에서 산 신선한 생선을 직접 요리했어요.",
      ),
    },
    {
      locale: "ko",
      rating: 9,
      author: "Seoyeon C.",
      country: "KR",
      daysAgo: 24,
      text: t(
        "A short drive from the airport and parking is free, ideal for a road trip. The bathtub was perfect at the end of the day.",
        "空港から車ですぐで、駐車場も無料。レンタカー旅行にぴったりです。バスタブがあって一日の疲れが取れました。",
        "离机场开车很近，停车免费，非常适合自驾。有浴缸，一天的疲劳都消除了。",
        "離機場開車很近，停車免費，非常適合自駕。有浴缸，一天的疲勞都消除了。",
        "공항에서 차로 금방이고 주차도 무료라 렌터카 여행에 딱 좋아요. 욕조가 있어서 하루 끝에 피로가 풀렸어요.",
      ),
    },
    {
      locale: "ja",
      rating: 10,
      author: "Aya M.",
      country: "JP",
      daysAgo: 33,
      text: t(
        "Quiet and peaceful, with plenty of stars at night. The drive to Yonaha Maehama Beach is well worth it.",
        "静かで落ち着いた環境。夜は星がよく見えました。与那覇前浜ビーチへのドライブもおすすめです。",
        "环境安静舒适，晚上可以看到很多星星。也推荐开车去与那霸前滨海滩。",
        "環境安靜舒適，晚上可以看到很多星星。也推薦開車去與那霸前濱海灘。",
        "조용하고 아늑한 환경이에요. 밤에는 별이 잘 보였어요. 요나하 마에하마 비치까지 드라이브도 추천해요.",
      ),
    },
    {
      locale: "en",
      rating: 9,
      author: "Wei Ling T.",
      country: "SG",
      daysAgo: 42,
      text: t(
        "A lovely big apartment for our family of four. The 16:00 check-in suited our flight; a slightly later check-out would have been nice.",
        "4人家族にちょうどいい広々としたアパートメント。16時のチェックインは飛行機の時間に合いました。チェックアウトがもう少し遅いとうれしかったです。",
        "宽敞的公寓很适合我们一家四口。16:00入住正好配合我们的航班；如果退房时间能再晚一点就更好了。",
        "寬敞的公寓很適合我們一家四口。16:00入住正好配合我們的航班；如果退房時間能再晚一點就更好了。",
        "네 식구에게 딱 맞는 넓은 아파트였어요. 16시 체크인이 비행기 시간과 잘 맞았어요. 체크아웃이 조금 더 늦었으면 좋았을 거예요.",
      ),
    },
  ],
};
