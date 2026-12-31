import { readFileSync } from "node:fs";
import type { ReviewView } from "@gahyki/thehotel/search";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Locale } from "@/i18n/routing";
import { RatingBadge } from "./RatingBadge";
import { ReviewList } from "./ReviewList";

const search = (locale: Locale) => JSON.parse(readFileSync(`messages/${locale}/search.json`, "utf8"));
const render = (locale: Locale, node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={{ search: search(locale) }} timeZone="Asia/Tokyo">
      {node}
    </NextIntlClientProvider>,
  );

const review: ReviewView = {
  id: "r1",
  source: "sample",
  rating: 10,
  locale: "zh-TW",
  title: null,
  body: "房間比照片還大",
  bodyTranslations: {
    en: "Bigger than the photos",
    ja: "写真より広い",
    "zh-CN": "房间比照片还大",
    "zh-TW": "房間比照片還大",
    ko: "사진보다 넓어요",
  },
  authorDisplayName: "Mei-ling L.",
  authorCountry: "TW",
  stayedOn: null,
  publishedAt: new Date("2026-12-01T03:00:00Z"),
};

describe("RatingBadge", () => {
  it("shows one decimal and 'sample reviews' while samples count", () => {
    const html = render("en", <RatingBadge rating={{ average: 9.6, count: 15, includesSamples: true }} />);
    expect(html).toContain("9.6");
    expect(html).toContain("Exceptional");
    expect(html).toContain("15 sample reviews");
    expect(html).not.toContain("verified");
  });

  it("says verified only without samples, in the page's language", () => {
    const html = render("ja", <RatingBadge rating={{ average: 8, count: 160, includesSamples: false }} />);
    expect(html).toContain("8.0");
    expect(html).toContain("認証済みレビュー160件");
  });

  it("shows nothing without reviews", () => {
    expect(render("en", <RatingBadge rating={null} />)).toBe("");
    expect(render("en", <RatingBadge rating={{ average: 0, count: 0, includesSamples: false }} />)).toBe("");
  });
});

describe("ReviewList", () => {
  it("shows the translation in the page's language, the original a tap away, and marks samples", () => {
    const html = render(
      "en",
      <ReviewList reviews={[review]} rating={{ average: 10, count: 1, includesSamples: true }} />,
    );
    expect(html).toContain('<blockquote lang="en"');
    expect(html).toContain("Bigger than the photos");
    expect(html).toContain("Translated from Traditional Chinese");
    expect(html).toContain('<p lang="zh-TW"');
    expect(html).toContain("房間比照片還大");
    expect(html).toContain("Sample review");
    expect(html).toContain("Taiwan");
    expect(html).toContain(search("en").reviews.sampleNote);
    expect(html).toContain("1 sample review");
  });

  it("shows the guest's own words without a translation note in their language", () => {
    const html = render("zh-TW", <ReviewList reviews={[{ ...review, source: "verified" }]} />);
    expect(html).toContain('<blockquote lang="zh-TW"');
    expect(html).not.toContain("翻譯自");
    expect(html).not.toContain(search("zh-TW").reviews.sampleBadge);
    expect(html).not.toContain(search("zh-TW").reviews.sampleNote);
  });

  it("says so when there are no reviews", () => {
    expect(render("ko", <ReviewList reviews={[]} />)).toContain(search("ko").reviews.none);
  });
});
