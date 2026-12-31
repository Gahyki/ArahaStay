import { useTranslations } from "next-intl";
import { Container } from "@/components/ui/Container";
import { SITE_TIME_ZONE } from "@/i18n/hotel";
import { Link } from "@/i18n/navigation";
import { Logo } from "./Logo";

const siteYear = () => new Intl.DateTimeFormat("en", { year: "numeric", timeZone: SITE_TIME_ZONE }).format(new Date());

export function SiteFooter() {
  const t = useTranslations("common.footer");
  return (
    <footer className="mt-28 border-t border-sand-200 bg-sand-100 md:mt-40">
      <Container className="flex flex-col gap-8 py-12 md:flex-row md:items-end md:justify-between md:py-16">
        <div className="max-w-md space-y-4">
          <Logo place="footer" />
          <p className="text-sm text-ink-600">{t("tagline")}</p>
          <p className="text-xs text-ink-600">{t("pricesNote")}</p>
        </div>
        <div className="flex flex-col gap-1 text-xs text-ink-600 md:items-end">
          <Link
            href="/credits"
            className="inline-flex min-h-11 items-center underline decoration-ink-400 underline-offset-4 hover:text-lagoon-800 hover:decoration-current"
          >
            {t("photoCredits")}
          </Link>
          <p>{t("copyright", { year: siteYear() })}</p>
        </div>
      </Container>
    </footer>
  );
}
