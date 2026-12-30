import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Container } from "@/components/ui/Container";
import { MobileBottomBar } from "@/components/ui/MobileBottomBar";
import { AdminNav } from "./AdminNav";

type Props = { section: "bookings" | "inventory" | null; title: string; back?: ReactNode; children: ReactNode };

export function AdminFrame({ section, title, back, children }: Props) {
  const t = useTranslations("admin");
  return (
    <Container className="py-8 md:py-12">
      <p className="text-sm text-ink-600">{t("localOnly")}</p>
      {back && <div className="mt-4">{back}</div>}
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
        <div className="hidden md:block">
          <AdminNav current={section} />
        </div>
      </div>
      <div className="mt-6 space-y-6">{children}</div>
      <MobileBottomBar>
        <AdminNav current={section} compact />
      </MobileBottomBar>
    </Container>
  );
}
