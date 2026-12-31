import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { MobileBottomBar } from "@/components/ui/MobileBottomBar";
import { ClientMessages } from "@/i18n/ClientMessages";
import { routing } from "@/i18n/routing";
import { displayFace } from "../fonts/display";
import { PAGE_COLORS } from "../page-colors";
import "../globals.css";

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
    namespace: "common",
  });
  return { title: { default: t("brand"), template: `%s · ${t("brand")}` }, description: t("footer.tagline") };
}

export const viewport: Viewport = { themeColor: PAGE_COLORS.background };

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  // Every page renders per request: the CSP nonce from the proxy must reach Next's scripts.
  await headers();
  const t = await getTranslations("common");

  return (
    <html lang={locale} className={displayFace.variable}>
      <body className="flex min-h-dvh flex-col pb-bottom-bar md:pb-0">
        <ClientMessages>
          <a
            href="#main"
            className="sr-only z-50 rounded-full bg-white px-4 py-3 font-medium text-lagoon-800 shadow-soft focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
          >
            {t("skipToContent")}
          </a>
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
          <MobileBottomBar kind="default" />
        </ClientMessages>
      </body>
    </html>
  );
}
