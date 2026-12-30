import { describe, expect, it } from "vitest";
import { sameSiteUrl } from "./action-url";

const origin = "https://stay.example";

describe("payment action URLs", () => {
  it.each([
    ["/ja/mock-pay/alipay?bookingId=1&locale=ja", "https://stay.example/ja/mock-pay/alipay?bookingId=1&locale=ja"],
    ["https://stay.example/ko/mock-pay/kakao_pay?tid=T1#x", "https://stay.example/ko/mock-pay/kakao_pay?tid=T1#x"],
    ["mock-pay/alipay", "https://stay.example/mock-pay/alipay"],
  ])("follows same-site %s", (raw, url) => {
    expect(sameSiteUrl(raw, origin)).toBe(url);
  });

  // Same-origin URLs whose path starts with "//": that path alone would name another host.
  it.each([
    ["https://stay.example//evil.example/pay", "https://stay.example//evil.example/pay"],
    ["https://stay.example/\\evil.example", "https://stay.example//evil.example"],
    ["https://stay.example/..//evil.example/x", "https://stay.example//evil.example/x"],
    ["/..//evil.example/x", "https://stay.example//evil.example/x"],
    ["/pay/..//evil.example/x", "https://stay.example//evil.example/x"],
  ])("keeps %s on this site", (raw, url) => {
    const followed = sameSiteUrl(raw, origin);
    expect(followed).toBe(url);
    expect(new URL(followed ?? "", "https://other.example").origin).toBe(origin);
  });

  it.each([
    "https://evil.example/ja/mock-pay/alipay",
    "http://stay.example/ja/mock-pay/alipay",
    "https://stay.example:8443/pay",
    "https://stay.example.evil.example/pay",
    "//evil.example/pay",
    "/\\evil.example/pay",
    "\\\\evil.example/pay",
    "javascript:alert(document.cookie)",
    "data:text/html,<script>alert(1)</script>",
    "weixin://wxpay/bizpayurl?pr=abc",
    "https://user@evil.example/",
    "http://[::1",
  ])("rejects off-site %s", (raw) => {
    expect(sameSiteUrl(raw, origin)).toBeNull();
  });
});
