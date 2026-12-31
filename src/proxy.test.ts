import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "./proxy";

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`http://127.0.0.1${path}`, { headers });
}

const target = (response: Response) => {
  const location = new URL(response.headers.get("location") ?? "");
  return `${location.pathname}${location.search}`;
};

describe("first visit", () => {
  it.each([
    ["zh-TW,zh;q=0.9", "/zh-TW"],
    ["zh-TW", "/zh-TW"],
    ["zh-HK", "/zh-TW"],
    ["zh-Hant", "/zh-TW"],
    ["zh-CN", "/zh-CN"],
    ["zh", "/zh-CN"],
    ["ja-JP", "/ja"],
    ["ko", "/ko"],
    ["ko-KR,ko;q=0.9,en;q=0.5", "/ko"],
    ["en-US,en;q=0.9", "/en"],
    ["fr-FR,en;q=0.5", "/en"],
    ["fr", "/ja"],
    ["fr-FR,de;q=0.8", "/ja"],
    ["*", "/ja"],
  ])("Accept-Language %s goes to %s", (acceptLanguage, expected) => {
    expect(target(proxy(request("/", { "accept-language": acceptLanguage })))).toBe(expected);
  });

  it("goes to Japanese without Accept-Language", () => {
    expect(target(proxy(request("/")))).toBe("/ja");
  });

  it("sends an unprefixed path to the same page in Japanese, query kept", () => {
    const path = "/search?checkIn=2028-02-28&checkOut=2028-03-01";
    expect(target(proxy(request(path)))).toBe(`/ja${path}`);
    expect(target(proxy(request(path, { "accept-language": "fr" })))).toBe(`/ja${path}`);
    expect(target(proxy(request(path, { "accept-language": "ko" })))).toBe(`/ko${path}`);
  });
});

describe("a saved choice", () => {
  it.each([
    ["ko", "NEXT_LOCALE=ja", "/ja"],
    ["ko", "NEXT_LOCALE=en", "/en"],
    [null, "NEXT_LOCALE=zh-TW", "/zh-TW"],
    ["fr", "NEXT_LOCALE=ko", "/ko"],
  ])("beats Accept-Language %s (%s goes to %s)", (acceptLanguage, cookie, expected) => {
    const headers: Record<string, string> = acceptLanguage ? { "accept-language": acceptLanguage, cookie } : { cookie };
    expect(target(proxy(request("/", headers)))).toBe(expected);
  });

  it("that the site does not have is ignored", () => {
    expect(target(proxy(request("/", { cookie: "NEXT_LOCALE=fr" })))).toBe("/ja");
    expect(target(proxy(request("/", { "accept-language": "ko", cookie: "NEXT_LOCALE=fr" })))).toBe("/ko");
  });
});

describe("content security policy", () => {
  it("gives each page a fresh nonce that Next can read from the request", () => {
    const nonceOf = (policy: string | null) => policy?.match(/'nonce-([^']+)'/)?.[1];
    const first = proxy(request("/en"));
    const second = proxy(request("/en"));
    const policy = first.headers.get("content-security-policy");
    const nonce = nonceOf(policy);
    expect(nonce).toBeTruthy();
    expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
    expect(nonceOf(second.headers.get("x-middleware-request-content-security-policy"))).not.toBe(nonce);
  });

  it("allows no inline or eval'd script outside development", () => {
    const policy = proxy(request("/en")).headers.get("content-security-policy") ?? "";
    const scripts = policy.split("; ").find((d) => d.startsWith("script-src ")) ?? "";
    expect(scripts).not.toContain("unsafe-inline");
    expect(scripts).not.toContain("unsafe-eval");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
  });

  it("allows map tiles only as images from the tile host", () => {
    const policy = proxy(request("/en")).headers.get("content-security-policy") ?? "";
    const directive = (name: string) => policy.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";
    expect(directive("img-src")).toBe("img-src 'self' data: https://tile.openstreetmap.org");
    expect(directive("connect-src")).toBe("connect-src 'self'");
  });
});
