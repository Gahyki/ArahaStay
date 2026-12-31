import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LocaleSwitcher } from "@/components/layout/LocaleSwitcher";

type Props = {
  // The page's own action, e.g. dates, total and Book. The layout's default bar has none.
  children?: ReactNode;
  // The layout renders a "default" bar; a page that renders its own bar ("page") hides it.
  kind?: "default" | "page";
};

// Bottom sticky bar on small screens: the language switcher within thumb reach, left of the page's action, or
// centered on its own.
export function MobileBottomBar({ children, kind = "page" }: Props) {
  const t = useTranslations("common");
  const row = "mx-auto flex max-w-xl items-center gap-3 px-4 py-3";
  return (
    <section
      aria-label={t(children ? "bottomBar" : "language.label")}
      data-bottom-bar={kind}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-sand-200/80 bg-sand-50/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className={children ? row : `${row} justify-center`}>
        <LocaleSwitcher placement="bottom" compact={Boolean(children)} />
        {children && <div className="flex min-w-0 flex-1 items-center justify-end gap-3">{children}</div>}
      </div>
    </section>
  );
}
