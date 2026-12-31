import { useTranslations } from "next-intl";
import { Container } from "@/components/ui/Container";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { Logo } from "./Logo";

export function SiteHeader() {
  const t = useTranslations("common");
  return (
    <header className="sticky top-0 z-30 bg-sand-50/85 backdrop-blur-md">
      <Container className="flex h-14 items-center justify-between gap-4 md:h-16">
        <Link href="/" aria-label={t("brand")} className="-mx-2 inline-flex min-h-11 items-center rounded-full px-2">
          <Logo />
        </Link>
        {/* Phones get it in the bottom bar, within thumb reach. */}
        <div className="hidden md:flex">
          <LocaleSwitcher placement="header" />
        </div>
      </Container>
    </header>
  );
}
