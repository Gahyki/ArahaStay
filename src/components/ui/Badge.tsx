import type { ReactNode } from "react";

type Tone = "lagoon" | "sand" | "coral";

const tones: Record<Tone, string> = {
  lagoon: "bg-lagoon-50 text-lagoon-800",
  sand: "bg-sand-100 text-sand-700",
  coral: "bg-coral-50 text-coral-700",
};

// coral is for truthful scarcity only ("Only 1 left"), computed from real inventory.
export function Badge({ tone = "lagoon", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium tracking-wide ${tones[tone]}`}
    >
      {children}
    </span>
  );
}
