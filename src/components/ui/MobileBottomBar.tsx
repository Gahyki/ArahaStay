import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "@/components/layout/LocaleSwitcher";

type Props = {
  children: ReactNode;
  // The layout renders a "default" bar; a page that renders its own bar ("page") hides it.
  kind?: "default" | "page";
};

// Bottom sticky bar on small screens: the language switcher sits within thumb reach next to the page's action.
export function MobileBottomBar({ children, kind = "page" }: Props) {
  const t = useTranslations("common");
  return (
    <section
      aria-label={t("bottomBar")}
      data-bottom-bar={kind}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-sand-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
        <LocaleSwitcher placement="bottom" />
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">{children}</div>
      </div>
    </section>
  );
}
