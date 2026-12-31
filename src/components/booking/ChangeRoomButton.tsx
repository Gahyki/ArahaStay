"use client";

import type { ErrorCode, Locale } from "@gahyki/thehotel/client";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { errorMessage } from "@/i18n/hotel";
import { useRouter } from "@/i18n/navigation";
import { releaseHold } from "./booking-api";

/** Back to step 2: gives the held rooms back first, so they are on sale again at once. */
type Props = { holdId: string; href: string; locale: Locale; label: string; variant?: "primary" | "ghost" };

export function ChangeRoomButton({ holdId, href, locale, label, variant = "ghost" }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<ErrorCode | null>(null);
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        className={buttonClass(variant, "md", variant === "ghost" ? "-ml-4" : "")}
        onClick={async () => {
          setBusy(true);
          const kept = await releaseHold(holdId, locale);
          if (kept === null) return router.push(href);
          // TheHotel kept the hold (a payment uses it, or it is booked): stay, and let the page show where it stands.
          setRefused(kept === "network" ? "INTERNAL" : kept);
          setBusy(false);
          router.refresh();
        }}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {label}
      </button>
      {refused && (
        <p role="alert" className="mt-2 text-sm font-semibold text-ink-900" data-testid="change-room-refused">
          {errorMessage(refused, locale)}
        </p>
      )}
    </div>
  );
}
