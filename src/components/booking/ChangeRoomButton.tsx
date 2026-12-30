"use client";

import type { Locale } from "@gahyki/thehotel/client";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { useRouter } from "@/i18n/navigation";
import { releaseHold } from "./booking-api";

/** Back to step 2: gives the held rooms back first, so they are on sale again at once. */
type Props = { holdId: string; href: string; locale: Locale; label: string; variant?: "primary" | "ghost" };

export function ChangeRoomButton({ holdId, href, locale, label, variant = "ghost" }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={buttonClass(variant, "md", variant === "ghost" ? "-ml-4" : "")}
      onClick={async () => {
        setBusy(true);
        await releaseHold(holdId, locale);
        router.push(href);
      }}
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {label}
    </button>
  );
}
