import type { Metadata } from "next";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/Container";
import { type PhotoId, photos } from "@/lib/photos";
import { joinSentences } from "@/lib/sentences";
import { sitePhotos } from "@/lib/site-photos";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.credits");
  return { title: t("title") };
}

export default function CreditsPage() {
  const t = useTranslations("common.credits");
  const alt = useTranslations("photos");
  const locale = useLocale();
  return (
    <Container className="py-12 md:py-16">
      <h1 className="font-display text-[1.75rem] leading-tight text-balance text-ink-900 cjk:text-[1.375rem] md:text-[2rem] md:cjk:text-[1.625rem]">
        {t("title")}
      </h1>
      {/* The property's own photos are its own or used with permission; the placeholders below keep their credits. */}
      <p className="mt-3 max-w-2xl text-ink-600">
        {joinSentences(locale, t(sitePhotos.all.length > 0 ? "ownPhotos" : "intro"), t("changes"))}
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {(Object.keys(photos) as PhotoId[]).map((id) => {
          const { credit, ...photo } = photos[id];
          return (
            <li key={id} className="flex gap-4 rounded-2xl border border-sand-200 bg-white p-3">
              <Image
                src={photo.src}
                alt={alt(id)}
                width={photo.width}
                height={photo.height}
                sizes="112px"
                className="size-28 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0 text-sm text-ink-600">
                {credit.title && <p className="font-semibold text-ink-900">{credit.title}</p>}
                <p>{t("by", { name: credit.creator })}</p>
                <p>
                  {t.rich("source", {
                    site: new URL(credit.source).hostname,
                    link: (site) => (
                      <a
                        href={credit.source}
                        className="break-all text-lagoon-800 underline underline-offset-2"
                        rel="noopener"
                      >
                        {site}
                      </a>
                    ),
                  })}
                </p>
                <p>
                  {t.rich("license", {
                    name: credit.licenseUrl ? credit.license : t("publicDomain"),
                    link: (name) =>
                      credit.licenseUrl ? (
                        <a
                          href={credit.licenseUrl}
                          className="text-lagoon-800 underline underline-offset-2"
                          rel="noopener"
                        >
                          {name}
                        </a>
                      ) : (
                        name
                      ),
                  })}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </Container>
  );
}
