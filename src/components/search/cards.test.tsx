import { readFileSync } from "node:fs";
import type { PropertySearchHit, PropertySummary, RoomOffer } from "@gahyki/thehotel/search";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { text } from "@/components/rooms/test-data";
import type { Locale } from "@/i18n/routing";
import { ResultCard, UnavailableResult } from "./ResultCard";
import { resultCard, unavailableCards } from "./results";
import { StayCard } from "./StayCard";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

const messages = (locale: Locale) =>
  Object.fromEntries(
    ["common", "search", "stays"].map((area) => [
      area,
      JSON.parse(readFileSync(`messages/${locale}/${area}.json`, "utf8")),
    ]),
  );
const render = (locale: Locale, node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages(locale)} timeZone="Asia/Tokyo">
      {node}
    </NextIntlClientProvider>,
  ).replaceAll("&#x27;", "'");

const building = {
  slug: "beachside",
  name: text("Beachside", "ビーチサイド"),
  tagline: text("Apartments by the sea in Chatan", "北谷の海辺のアパートメント"),
  region: { code: "okinawa", name: text("Okinawa Island", "沖縄本島") },
  area: { code: "chatan", name: text("Chatan", "北谷町") },
  rating: { average: 9.6, count: 15, includesSamples: true },
  photo: null,
  currency: "JPY",
};
const summary = { ...building, id: "p1" } as unknown as PropertySummary;
const offer = {
  roomTypeId: "rt1",
  code: "suite",
  name: text("Suite"),
  tier: { id: "t1", kind: "suite", rank: 0, code: "suite", name: text("Ocean Suite", "オーシャンスイート") },
  maxGuests: 6,
  availableRooms: 1,
  scarce: true,
  ratePlans: [{ quote: { total: 88_000, currency: "JPY" } }],
} as unknown as RoomOffer;
const hit = { ...building, propertyId: "p1", fromTotal: 88_000, offers: [offer] } as unknown as PropertySearchHit;

// What a building's own place, tagline and rating would put on a card.
const locationAndReviews = (locale: Locale) => [
  'data-rating-kind="',
  building.tagline[locale],
  building.area.name[locale],
  building.region.name[locale],
];

// Choosing a room shows no location and no reviews: /search, with more buildings, shows rooms and prices only.
describe("search results", () => {
  it("show the building's name, its rooms and prices, and no place, tagline or rating", () => {
    for (const locale of ["en", "ja"] as const) {
      const html = render(
        locale,
        <ResultCard card={resultCard(hit, locale)} href="/stays/beachside" nights={2} guests={4} />,
      );
      expect(html).toContain(building.name[locale]);
      expect(html).toContain('data-tier="suite"');
      expect(html).toContain(offer.tier.name[locale]);
      expect(html).toContain("88,000");
      expect(html).toContain("data-total");
      for (const shown of locationAndReviews(locale)) expect(html, locale).not.toContain(shown);
    }
  });

  it("list a building with nothing for the search by its name only", () => {
    const [card] = unavailableCards([summary], [], "ja");
    if (!card) throw new Error("not listed");
    const html = render("ja", <UnavailableResult card={card} href="/stays/beachside" />);
    expect(html).toContain("ビーチサイド");
    for (const shown of locationAndReviews("ja")) expect(html).not.toContain(shown);
  });

  it("without dates, show each building's name and link only; the home page's card keeps its place and rating", () => {
    const brief = render("en", <StayCard property={summary} href="/stays/beachside" cta="See" brief />);
    expect(brief).toContain('href="/stays/beachside"');
    expect(brief).toContain("Beachside");
    for (const shown of locationAndReviews("en")) expect(brief).not.toContain(shown);
    const home = render("en", <StayCard property={summary} href="/stays/beachside" cta="See" />);
    for (const shown of locationAndReviews("en")) expect(home).toContain(shown);
  });
});
