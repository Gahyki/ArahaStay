"use client";

import { useTranslations } from "next-intl";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";

// A page that failed on the server (its database out of reach, say), inside the site's header and footer and in the
// page's language. Errors in the layout itself still get Next's own page.
export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("common");
  return (
    <Container className="py-24 text-center">
      <div data-page-error="">
        <h1 className="font-display text-[1.75rem] leading-tight text-balance text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]">
          {t("error.title")}
        </h1>
        <p className="mt-4 text-ink-600">{t("error.body")}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button onClick={() => retry()}>{t("error.retry")}</Button>
          <ButtonLink href="/" variant="secondary">
            {t("notFound.back")}
          </ButtonLink>
        </div>
      </div>
    </Container>
  );
}
