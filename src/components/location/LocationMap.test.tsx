import { readFileSync } from "node:fs";
import type { NearbyPlaceView } from "@gahyki/thehotel/search";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LocationMap } from "./LocationMap";

const text = (en: string, ko: string) => ({ en, ja: en, "zh-CN": en, "zh-TW": en, ko });
const places: NearbyPlaceView[] = [
  {
    code: "supermarket",
    kind: "supermarket",
    name: text("Supermarket", "슈퍼마켓"),
    location: { latitude: 26.3063, longitude: 127.7611 },
    minutes: 4,
    mode: "on_foot",
  },
  {
    code: "naha-airport",
    kind: "airport",
    name: text("Naha Airport", "나하 공항"),
    location: { latitude: 26.2058, longitude: 127.6461 },
    minutes: 40,
    mode: "drive",
  },
];

const render = (locale: "en" | "ko", nearby = places) =>
  renderToStaticMarkup(
    <NextIntlClientProvider
      locale={locale}
      messages={{ search: JSON.parse(readFileSync(`messages/${locale}/search.json`, "utf8")) }}
      timeZone="Asia/Tokyo"
    >
      <LocationMap name="Beachside" location={{ latitude: 26.3055, longitude: 127.7593 }} places={nearby} />
    </NextIntlClientProvider>,
  );

describe("LocationMap", () => {
  it("renders the places and travel times as a plain list before any map loads", () => {
    const html = render("en");
    expect(html).toContain('aria-label="Places near Beachside"');
    expect(html).toMatch(/Supermarket<\/span>.*4 min walk/);
    expect(html).toMatch(/Naha Airport<\/span>.*40 min by car/);
    expect(html).toContain('data-map-state="waiting"');
    expect(html).not.toContain("leaflet");
  });

  it("shows no empty list when there are no places, and the map takes the width", () => {
    const html = render("en", []);
    expect(html).not.toContain("data-places");
    expect(html).not.toContain("<ol");
    expect(html).not.toContain("grid-cols");
    expect(html).toContain('data-map-state="waiting"');
  });

  it("names places and times in the page's language", () => {
    const html = render("ko");
    expect(html).toMatch(/슈퍼마켓<\/span>.*도보 4분/);
    expect(html).toMatch(/나하 공항<\/span>.*차로 40분/);
  });
});
