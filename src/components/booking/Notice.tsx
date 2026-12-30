import type { ReactNode, Ref } from "react";

type Props = {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  icon?: ReactNode;
  /** Receives focus when the notice replaces what the guest was doing. */
  headingRef?: Ref<HTMLHeadingElement>;
  testId?: string;
};

/** A result or status panel: a heading, a few sentences and the next step. */
export function Notice({ title, children, actions, icon, headingRef, testId }: Props) {
  return (
    <div className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft sm:p-6" data-testid={testId}>
      <div className="flex items-start gap-3">
        {icon && <span className="mt-0.5 shrink-0 text-lagoon-700">{icon}</span>}
        <div className="min-w-0 flex-1 space-y-2">
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-ink-900 outline-none">
            {title}
          </h2>
          {children && <div className="space-y-2 text-ink-600">{children}</div>}
        </div>
      </div>
      {actions && <div className="mt-5 flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}
