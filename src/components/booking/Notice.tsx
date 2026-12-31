import type { ReactNode, Ref } from "react";

type Props = {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  /** `panel` stands alone (a card); `inline` sits inside the payment step. */
  variant?: "panel" | "inline";
  /** 1 when the notice is the page's main heading. */
  level?: 1 | 2;
  /** Receives focus when the notice replaces what the guest was doing. */
  headingRef?: Ref<HTMLHeadingElement>;
  testId?: string;
};

const variants = {
  panel: "rounded-2xl border border-sand-200 bg-white p-5 shadow-soft sm:p-6",
  inline: "rounded-2xl bg-sand-100 p-4 sm:p-5",
};

/** A result or status: a heading, a few sentences and the next step. */
export function Notice({ title, children, actions, icon, variant = "panel", level = 2, headingRef, testId }: Props) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className={variants[variant]} data-testid={testId}>
      <div className="flex items-start gap-3">
        {icon && <span className="mt-0.5 shrink-0 text-lagoon-700">{icon}</span>}
        <Heading
          ref={headingRef}
          tabIndex={-1}
          className="min-w-0 font-display text-[1.375rem] leading-tight text-ink-900 cjk:text-[1.125rem] outline-none"
        >
          {title}
        </Heading>
      </div>
      {children && <div className="mt-3 space-y-2 text-ink-600">{children}</div>}
      {actions && <div className="mt-5 flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}
