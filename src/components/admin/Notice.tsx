import type { ReactNode } from "react";

// A result banner after a Server Action: done (lagoon) or refused (sand), announced to screen readers.
export function Notice({ tone, children }: { tone: "done" | "error"; children: ReactNode }) {
  const styles =
    tone === "done" ? "border-lagoon-100 bg-lagoon-50 text-lagoon-800" : "border-sand-200 bg-sand-100 text-ink-900";
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`rounded-2xl border px-4 py-3 font-semibold ${styles}`}>
      {children}
    </p>
  );
}
