import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";

export default function NotFound() {
  const t = useTranslations("common.notFound");
  return (
    <Container className="py-24 text-center">
      <h1 className="font-display text-[1.75rem] leading-tight text-balance text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]">
        {t("title")}
      </h1>
      <p className="mt-4 text-ink-600">{t("body")}</p>
      <ButtonLink href="/" className="mt-8">
        {t("back")}
      </ButtonLink>
    </Container>
  );
}
