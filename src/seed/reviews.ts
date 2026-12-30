import type { Locale, LocalizedText } from "@gahyki/thehotel";
import type { SLUGS } from "./plan.ts";
import { t } from "./text.ts";

// SAMPLE reviews: invented guests, written for the demo about the real building's facts (units, beds, parking,
// distances). They are not real guests' words. Replace them with real, verified reviews before launch.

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
  "araha-stay": [
    {
      locale: "zh-TW",
      rating: 10,
      author: "Mei-ling L.",
      country: "TW",
      daysAgo: 9,
      text: t(
        "Two families, eleven of us, in the Royal Family Suite. With the two connecting apartments everyone had a bed, and we still ate together at the long table. The kitchen had everything we needed.",
        "2家族11人でロイヤルファミリースイートに泊まりました。つながった2部屋で全員分のベッドがあり、食事は長いテーブルでみんな一緒に。キッチンには必要なものが全部そろっていました。",
        "我们两家人共11位住在皇家家庭套房。两套相通的公寓让每个人都有床睡，吃饭时还能围着长餐桌坐在一起。厨房里需要的东西应有尽有。",
        "我們兩家人共11位住在皇家家庭套房。兩間相通的公寓讓每個人都有床睡，吃飯時還能圍著長餐桌坐在一起。廚房裡需要的東西應有盡有。",
        "두 가족 11명이 로열 패밀리 스위트에 묵었어요. 연결된 두 호실 덕분에 모두 침대가 있었고, 식사는 긴 식탁에 다 같이 모여서 했어요. 주방에는 필요한 게 다 있었어요.",
      ),
    },
    {
      locale: "ko",
      rating: 10,
      author: "Jiwoo P.",
      country: "KR",
      daysAgo: 14,
      text: t(
        "There's a washer and a dryer in the apartment, so the kids' swimsuits were dry by the next morning. Araha Beach is about five minutes by car, and parking at the building is free.",
        "部屋に洗濯機と乾燥機があるので、子どもの水着も翌朝には乾いていました。アラハビーチまでは車で5分ほど、建物の駐車場は無料です。",
        "公寓里有洗衣机和烘干机，孩子们的泳衣第二天早上就干了。开车到安良波海滩大约五分钟，楼里停车免费。",
        "公寓裡有洗衣機和烘乾機，孩子們的泳衣隔天早上就乾了。開車到安良波海灘大約五分鐘，大樓停車免費。",
        "객실에 세탁기와 건조기가 있어서 아이들 수영복이 다음 날 아침이면 다 말라 있었어요. 아라하 비치까지 차로 5분 정도이고 건물 주차장은 무료예요.",
      ),
    },
    {
      locale: "zh-CN",
      rating: 9,
      author: "Xiaoyu W.",
      country: "CN",
      daysAgo: 20,
      text: t(
        "The Large Family Suite fit the seven of us easily, with two bedrooms and a big living room. American Village is a short drive. The building is on Route 58, so you hear some traffic with the windows open.",
        "ラージファミリースイートは寝室が2つにリビングも広く、7人でも余裕でした。アメリカンビレッジまで車ですぐです。建物が国道58号線沿いなので、窓を開けると車の音が少し聞こえます。",
        "大型家庭套房有两间卧室和宽敞的客厅，我们七个人住得很宽松。开车很快就到美国村。楼就在58号国道旁，开着窗能听到一些车声。",
        "大型家庭套房有兩間臥室和寬敞的客廳，我們七個人住得很寬鬆。開車很快就到美國村。大樓就在58號國道旁，開著窗會聽到一些車聲。",
        "라지 패밀리 스위트는 침실 두 개에 거실도 넓어서 일곱 명이 넉넉하게 지냈어요. 아메리칸 빌리지까지 차로 금방이에요. 건물이 58번 국도변이라 창문을 열면 차 소리가 조금 들려요.",
      ),
    },
    {
      locale: "ja",
      rating: 10,
      author: "Yuki T.",
      country: "JP",
      daysAgo: 26,
      text: t(
        "We arrived late, but self check-in with the key box was easy. We bought groceries at the shopping mall nearby and cooked dinner together. It felt like living here.",
        "到着が遅くなりましたが、キーボックスのセルフチェックインで迷わず入れました。近くのショッピングモールで食材を買って、みんなで夕食を作りました。暮らすように過ごせました。",
        "我们到得很晚，不过用钥匙盒自助入住很顺利。在附近的购物中心买了食材，大家一起做了晚饭，感觉就像住在这里一样。",
        "我們到得很晚，不過用鑰匙盒自助入住很順利。在附近的購物中心買了食材，大家一起煮了晚餐，感覺就像住在這裡一樣。",
        "늦게 도착했는데 키 박스로 하는 셀프 체크인이 쉬웠어요. 근처 쇼핑몰에서 장을 봐서 다 같이 저녁을 만들어 먹었어요. 현지에서 사는 기분이었어요.",
      ),
    },
    {
      locale: "en",
      rating: 9,
      author: "Sarah M.",
      country: "AU",
      daysAgo: 31,
      text: t(
        "Spacious, bright and spotless. A convenience store and a coffee shop are a few minutes on foot, which made breakfasts easy, and it was quiet at night.",
        "広くて明るく、とても清潔。コンビニとコーヒーショップが歩いて数分なので朝食も楽でした。夜は静かでした。",
        "宽敞明亮，一尘不染。走路几分钟就有便利店和咖啡店，早餐很方便，晚上也很安静。",
        "寬敞明亮，一塵不染。走路幾分鐘就有便利商店和咖啡店，早餐很方便，晚上也很安靜。",
        "넓고 밝고 아주 깨끗해요. 걸어서 몇 분 거리에 편의점과 커피숍이 있어서 아침 해결이 편했고, 밤에도 조용했어요.",
      ),
    },
    {
      locale: "zh-TW",
      rating: 10,
      author: "Kuan-ting H.",
      country: "TW",
      daysAgo: 37,
      text: t(
        "Our third stay. Travelling with grandparents and two small children is easy here: there's a lift, free parking right downstairs and baby chairs to borrow.",
        "3回目の宿泊です。祖父母と小さな子ども2人を連れての旅でも楽でした。エレベーターがあり、無料駐車場はすぐ下、ベビーチェアも借りられます。",
        "第三次入住了。带着老人和两个小孩出游也很轻松：有电梯，楼下就是免费停车场，还能借儿童餐椅。",
        "第三次入住了。帶著長輩和兩個小孩出遊也很輕鬆：有電梯，樓下就是免費停車場，還能借兒童餐椅。",
        "세 번째 숙박이에요. 부모님과 어린아이 둘을 데리고 와도 편해요. 엘리베이터가 있고, 바로 아래 무료 주차장이 있고, 아기 의자도 빌릴 수 있어요.",
      ),
    },
    {
      locale: "ko",
      rating: 10,
      author: "Hyunwoo K.",
      country: "KR",
      daysAgo: 42,
      text: t(
        "Three double beds in one bedroom made the Family Suite perfect for the five of us. We rented a car, and the free parking was very convenient.",
        "寝室にダブルベッドが3台あるファミリースイートは、5人家族にぴったりでした。レンタカーを借りたので、無料駐車場がとても便利でした。",
        "家庭套房的卧室里有三张双人床，正好适合我们一家五口。我们租了车，免费停车场非常方便。",
        "家庭套房的臥室裡有三張雙人床，正好適合我們一家五口。我們租了車，免費停車場非常方便。",
        "패밀리 스위트는 침실에 더블 침대가 3개라 다섯 식구에게 딱이었어요. 렌터카를 빌렸는데 무료 주차장이 정말 편했어요.",
      ),
    },
    {
      locale: "zh-CN",
      rating: 9,
      author: "Hao Z.",
      country: "CN",
      daysAgo: 48,
      text: t(
        "The free welcome drinks and snacks were a nice touch after the flight. The kitchen is well equipped, with a rice cooker and plenty of plates for a big group.",
        "フライトの後の無料のウェルカムドリンクと軽食がうれしかったです。キッチンは炊飯器もあり、大人数分の食器も十分にそろっていました。",
        "下飞机后有免费的迎宾饮料和零食，很贴心。厨房设备齐全，有电饭煲，餐具也足够一大群人用。",
        "下飛機後有免費的迎賓飲料和點心，很貼心。廚房設備齊全，有電子鍋，餐具也夠一大群人用。",
        "비행 후에 무료 웰컴 드링크와 간식이 있어서 좋았어요. 주방에는 전기밥솥도 있고 여럿이 쓸 식기도 넉넉했어요.",
      ),
    },
    {
      locale: "zh-TW",
      rating: 9,
      author: "Pei-shan C.",
      country: "TW",
      daysAgo: 55,
      text: t(
        "Lots of places to eat within walking distance, from curry to yakiniku. The apartment was clean and the beds were comfortable.",
        "カレーから焼肉まで、歩いて行ける飲食店がたくさんあります。部屋は清潔で、ベッドも快適でした。",
        "走路就能到的餐厅很多，从咖喱到烤肉都有。房间很干净，床也很舒服。",
        "走路就能到的餐廳很多，從咖哩到燒肉都有。房間很乾淨，床也很舒服。",
        "카레부터 야키니쿠까지 걸어서 갈 수 있는 식당이 많아요. 객실은 깨끗하고 침대도 편안했어요.",
      ),
    },
    {
      locale: "en",
      rating: 10,
      author: "Daniel R.",
      country: "US",
      daysAgo: 61,
      text: t(
        "We booked the Royal Family Suite for three families, fifteen people in all, and there was still room to spread out. Clear check-in instructions and quick answers to our questions.",
        "3家族、全部で15人でロイヤルファミリースイートを予約しましたが、それでもゆったり過ごせました。チェックインの案内はわかりやすく、質問への返事も早かったです。",
        "我们三家人共15位订了皇家家庭套房，空间依然很宽裕。入住说明很清楚，问题也回复得很快。",
        "我們三家人共15位訂了皇家家庭套房，空間依然很寬敞。入住說明很清楚，問題也回覆得很快。",
        "세 가족 모두 15명이 로열 패밀리 스위트를 예약했는데도 공간이 넉넉했어요. 체크인 안내가 명확했고 질문에도 빨리 답해 주셨어요.",
      ),
    },
    {
      locale: "ja",
      rating: 8,
      author: "Kenta S.",
      country: "JP",
      daysAgo: 68,
      text: t(
        "It's about 45 minutes by car from Naha Airport, so a rental car is the easiest way. Once you're here, the shops and restaurants around the building make the stay convenient.",
        "那覇空港から車で45分ほどなので、レンタカーがいちばん楽です。着いてしまえば、建物の周りにお店や飲食店があって滞在中は便利でした。",
        "从那霸机场开车大约45分钟，租车最方便。到了以后，楼周边的商店和餐厅让住宿期间很便利。",
        "從那霸機場開車大約45分鐘，租車最方便。到了以後，大樓周邊的商店和餐廳讓住宿期間很便利。",
        "나하 공항에서 차로 45분 정도라 렌터카가 가장 편해요. 도착하고 나면 건물 주변에 가게와 식당이 있어서 지내기 편했어요.",
      ),
    },
    {
      locale: "zh-TW",
      rating: 10,
      author: "Ya-ting W.",
      country: "TW",
      daysAgo: 74,
      text: t(
        "The rooftop terrace was a lovely place to sit with a drink in the evening. The kids loved the big sofa and the bathtub.",
        "夕方は屋上テラスでドリンクを片手にのんびりできました。子どもたちは大きなソファとバスタブが大好きでした。",
        "傍晚在屋顶露台喝点东西很惬意。孩子们很喜欢大沙发和浴缸。",
        "傍晚在屋頂露台喝點東西很愜意。孩子們很喜歡大沙發和浴缸。",
        "저녁에 옥상 테라스에서 음료 한잔하며 쉬기 좋았어요. 아이들은 큰 소파와 욕조를 정말 좋아했어요.",
      ),
    },
    {
      locale: "ko",
      rating: 9,
      author: "Seoyeon C.",
      country: "KR",
      daysAgo: 81,
      text: t(
        "A great base for a road trip: Araha Beach is about five minutes away, and Route 58 runs right past the building for days up the coast.",
        "ドライブ旅行の拠点にぴったり。アラハビーチまで車で5分ほどで、海沿いを北へ向かう日は建物の前の国道58号線からすぐ出発できます。",
        "非常适合自驾游：开车到安良波海滩大约五分钟，想沿海岸往北玩的日子，楼前就是58号国道。",
        "非常適合自駕遊：開車到安良波海灘大約五分鐘，想沿海岸往北玩的日子，大樓前就是58號國道。",
        "렌터카 여행 거점으로 딱이에요. 아라하 비치까지 차로 5분 정도이고, 해안을 따라 북쪽으로 가는 날엔 건물 앞 58번 국도로 바로 출발할 수 있어요.",
      ),
    },
    {
      locale: "ja",
      rating: 10,
      author: "Aya M.",
      country: "JP",
      daysAgo: 88,
      text: t(
        "We came with my parents and my sister's family. Each family had its own bedroom, and in the evenings we all gathered in the living room. Thank you for a wonderful trip.",
        "両親と妹の家族と一緒に泊まりました。家族ごとに寝室があり、夜はみんなでリビングに集まって過ごしました。すてきな旅をありがとうございました。",
        "我们和父母、妹妹一家一起入住。每家都有自己的卧室，晚上大家聚在客厅里。谢谢你们让我们有一趟美好的旅行。",
        "我們和父母、妹妹一家一起入住。每家都有自己的臥室，晚上大家聚在客廳裡。謝謝你們讓我們有一趟美好的旅行。",
        "부모님, 여동생네 가족과 함께 묵었어요. 가족마다 침실이 따로 있었고 저녁엔 다 같이 거실에 모였어요. 멋진 여행 감사합니다.",
      ),
    },
    {
      locale: "en",
      rating: 9,
      author: "Wei Ling T.",
      country: "SG",
      daysAgo: 95,
      text: t(
        "A lovely big apartment for our family. The 15:00 check-in suited our flight; a slightly later check-out would have been nice.",
        "家族で泊まるのにちょうどいい広々としたアパートメント。15時のチェックインは飛行機の時間に合いました。チェックアウトがもう少し遅いとうれしかったです。",
        "宽敞的公寓很适合我们一家人。15:00入住正好配合我们的航班；如果退房时间能再晚一点就更好了。",
        "寬敞的公寓很適合我們一家人。15:00入住正好配合我們的航班；如果退房時間能再晚一點就更好了。",
        "우리 가족에게 딱 맞는 넓은 아파트였어요. 15시 체크인이 비행기 시간과 잘 맞았어요. 체크아웃이 조금 더 늦었으면 좋았을 거예요.",
      ),
    },
  ],
};
