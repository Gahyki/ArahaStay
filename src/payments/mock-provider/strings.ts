import type { PaymentMethod } from "@gahyki/thehotel/payments";
import type { MockLocale } from "./links";

export interface MockStrings {
  title: Record<PaymentMethod, string>;
  prompt: Record<PaymentMethod, string>;
  testMode: string;
  merchant: string;
  amount: string;
  paymentId: string;
  approve: string;
  cancel: string;
  afterwards: string;
}

// The stand-in provider page's own copy, kept in this folder so the mocks can be lifted out as one library.
export const mockStrings: Record<MockLocale, MockStrings> = {
  en: {
    title: { card: "Card verification", alipay: "Alipay", wechat_pay: "WeChat Pay", kakao_pay: "Kakao Pay" },
    prompt: {
      card: "Your card issuer asks you to confirm this payment (3-D Secure).",
      alipay: "Confirm this payment with your Alipay account.",
      wechat_pay: "This is the page WeChat opens after you scan the QR code. Confirm the payment here.",
      kakao_pay: "Confirm this payment with Kakao Pay.",
    },
    testMode: "Test page. No real payment is made.",
    merchant: "Merchant",
    amount: "Amount",
    paymentId: "Payment ID",
    approve: "Approve",
    cancel: "Cancel",
    afterwards: "Either way, you go back to Araha Stay to see the result.",
  },
  "zh-CN": {
    title: { card: "银行卡验证", alipay: "支付宝", wechat_pay: "微信支付", kakao_pay: "Kakao Pay" },
    prompt: {
      card: "发卡行需要您确认这笔付款（3-D Secure 验证）。",
      alipay: "请用您的支付宝账户确认这笔付款。",
      wechat_pay: "这是扫描二维码后微信打开的页面，请在这里确认付款。",
      kakao_pay: "请用 Kakao Pay 确认这笔付款。",
    },
    testMode: "测试页面，不会产生真实扣款。",
    merchant: "收款方",
    amount: "金额",
    paymentId: "支付单号",
    approve: "确认付款",
    cancel: "取消",
    afterwards: "无论确认还是取消，您都会回到 Araha Stay 查看结果。",
  },
  "zh-TW": {
    title: { card: "信用卡驗證", alipay: "支付寶", wechat_pay: "微信支付", kakao_pay: "Kakao Pay" },
    prompt: {
      card: "發卡銀行需要您確認這筆付款（3-D Secure 驗證）。",
      alipay: "請用您的支付寶帳戶確認這筆付款。",
      wechat_pay: "這是掃描 QR Code 後微信開啟的頁面，請在這裡確認付款。",
      kakao_pay: "請用 Kakao Pay 確認這筆付款。",
    },
    testMode: "測試頁面，不會實際扣款。",
    merchant: "收款商家",
    amount: "金額",
    paymentId: "付款編號",
    approve: "確認付款",
    cancel: "取消",
    afterwards: "無論確認或取消，都會回到 Araha Stay 查看結果。",
  },
  ja: {
    title: { card: "カードの本人認証", alipay: "Alipay（支付宝）", wechat_pay: "WeChat Pay", kakao_pay: "Kakao Pay" },
    prompt: {
      card: "カード会社がこのお支払いの確認を求めています（3Dセキュア）。",
      alipay: "Alipayのアカウントでこのお支払いを確認してください。",
      wechat_pay: "QRコードを読み取るとWeChatで開くページです。こちらでお支払いを確認してください。",
      kakao_pay: "Kakao Payでこのお支払いを確認してください。",
    },
    testMode: "テスト用のページです。実際のお支払いは発生しません。",
    merchant: "お支払い先",
    amount: "金額",
    paymentId: "決済番号",
    approve: "承認する",
    cancel: "キャンセル",
    afterwards: "どちらを選んでも、Araha Stayに戻って結果をご確認いただけます。",
  },
  ko: {
    title: { card: "카드 본인 인증", alipay: "알리페이", wechat_pay: "위챗페이", kakao_pay: "카카오페이" },
    prompt: {
      card: "카드사에서 이 결제를 확인해 달라고 요청합니다(3D 보안 인증).",
      alipay: "알리페이 계정으로 이 결제를 확인해 주세요.",
      wechat_pay: "QR 코드를 스캔하면 위챗에서 열리는 페이지입니다. 여기에서 결제를 확인해 주세요.",
      kakao_pay: "카카오페이로 이 결제를 확인해 주세요.",
    },
    testMode: "테스트 페이지입니다. 실제 결제는 이루어지지 않습니다.",
    merchant: "가맹점",
    amount: "결제 금액",
    paymentId: "결제 번호",
    approve: "결제 승인",
    cancel: "취소",
    afterwards: "어느 쪽을 선택하든 Araha Stay로 돌아가 결과를 확인합니다.",
  },
};
