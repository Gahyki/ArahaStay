import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { Logo } from "./Logo";

export function SiteHeader() {
  const t = useTranslations("common");
  return (
    <header className="sticky top-0 z-30 border-b border-sand-200/80 bg-sand-50/90 backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link href="/" aria-label={t("brand")} className="rounded-lg">
          <Logo />
        </Link>
        {/* Phones get both in the bottom bar, within thumb reach. */}
        <div className="hidden items-center gap-3 md:flex">
          <LocaleSwitcher placement="header" />
          <ButtonLink href="/#search">{t("bookDirect")}</ButtonLink>
        </div>
      </Container>
    </header>
  );
}
