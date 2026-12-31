import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { text } from "@/components/rooms/test-data";
import type { Locale } from "@/i18n/routing";
import { Logo } from "./Logo";

const logo = {
  full: {
    src: "/photos/site/logo-0123456789.png",
    width: 1200,
    height: 374,
    alt: text("Araha Stay, a resort", "沖縄のリゾート アラハステイ"),
  },
  wordmark: {
    src: "/photos/site/logo-wordmark-0123456789.png",
    width: 1200,
    height: 300,
    alt: text("Araha Stay", "アラハステイ"),
  },
};

const render = (locale: Locale, place: "header" | "footer", own: typeof logo | null) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={{}}>
      <Logo place={place} own={own} />
    </NextIntlClientProvider>,
  );

describe("Logo", () => {
  it("is the owner's wordmark in the header and the whole logo in the footer, named in the page's language", () => {
    const header = render("ja", "header", logo);
    expect(header).toContain('alt="アラハステイ"');
    expect(header).toContain('data-logo="wordmark"');
    expect(header).toContain(encodeURIComponent(logo.wordmark.src));
    // Asked for at the width it is drawn (2.25rem tall), so phones fetch two to three times that, never the 1200 px.
    expect(header).toContain('sizes="144px"');
    // After the hero photo, which the page fetches first.
    expect(header).toContain('loading="lazy"');
    const footer = render("en", "footer", logo);
    expect(footer).toContain('alt="Araha Stay, a resort"');
    expect(footer).toContain('data-logo="full"');
    expect(footer).toContain(encodeURIComponent(logo.full.src));
    expect(footer).toContain('loading="lazy"');
  });

  it("is the site's own mark, its name in words, without the owner's logo (a fresh clone, CI)", () => {
    for (const place of ["header", "footer"] as const) {
      const html = render("ko", place, null);
      expect(html).toContain('data-logo="mark"');
      expect(html).toContain(">Araha Stay</span>");
      expect(html).not.toContain("<img");
    }
  });
});
