import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import proxy from "./proxy";

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(`http://127.0.0.1${path}`, { headers });
}

describe("first visit", () => {
  it.each([
    ["zh-TW,zh;q=0.9", "/zh-TW"],
    ["zh-HK", "/zh-TW"],
    ["zh-CN", "/zh-CN"],
    ["zh", "/zh-CN"],
    ["ja-JP", "/ja"],
    ["ko-KR,ko;q=0.9,en;q=0.5", "/ko"],
    ["fr-FR", "/en"],
  ])("Accept-Language %s goes to %s", (acceptLanguage, target) => {
    const response = proxy(request("/", { "accept-language": acceptLanguage }));
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(target);
  });

  it("a saved choice beats Accept-Language", () => {
    const response = proxy(request("/", { "accept-language": "ko", cookie: "NEXT_LOCALE=ja" }));
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/ja");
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
