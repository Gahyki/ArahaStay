import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

type Section = "bookings" | "inventory";

const href: Record<Section, string> = { bookings: "/admin", inventory: "/admin/inventory" };

// Tabs on wide screens; on phones the same links sit in the bottom bar.
export function AdminNav({ current, compact = false }: { current: Section | null; compact?: boolean }) {
  const t = useTranslations("admin.nav");
  return (
    <nav aria-label={t("label")} className={compact ? "flex flex-1 gap-2" : "flex gap-2"}>
      {(Object.keys(href) as Section[]).map((section) => (
        <Link
          key={section}
          href={href[section]}
          aria-current={section === current ? "page" : undefined}
          className={`inline-flex min-h-11 items-center justify-center rounded-full px-4 font-semibold ${
            compact ? "flex-1" : ""
          } ${section === current ? "bg-lagoon-700 text-white" : "border border-lagoon-700 bg-white text-lagoon-800 hover:bg-lagoon-50"}`}
        >
          {t(section)}
        </Link>
      ))}
    </nav>
  );
}
