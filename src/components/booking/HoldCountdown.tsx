"use client";

import { Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { formatRemaining, remainingMs } from "./countdown";

type Props = {
  expiresAt: number;
  /** The server's Date.now() when it rendered the page. */
  serverNow: number;
  /** clockOffset(serverNow, device time then); null until measured in the browser. */
  offset: number | null;
  onExpire: () => void;
};

const SOON_MS = 2 * 60_000;

/** Time left on the hold by the server's clock; the device clock only measures time passing. */
export function HoldCountdown({ expiresAt, serverNow, offset, onExpire }: Props) {
  const t = useTranslations("booking.countdown");
  const [deviceNow, setDeviceNow] = useState<number | null>(null);
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  });

  useEffect(() => {
    if (offset === null) return;
    const tick = () => {
      const now = Date.now();
      setDeviceNow(now);
      const ms = remainingMs(expiresAt, now, offset);
      if (ms === 0) expire.current();
      return ms;
    };
    if (tick() === 0) return;
    const timer = setInterval(() => {
      if (tick() === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAt, offset]);

  // Until the browser has measured its clock (and on the server), the server's own time: hydration sees the same text.
  const left =
    deviceNow === null || offset === null
      ? remainingMs(expiresAt, serverNow, 0)
      : remainingMs(expiresAt, deviceNow, offset);
  const soon = left <= SOON_MS;
  return (
    <p
      className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ${
        soon ? "bg-sand-100 text-ink-900" : "bg-lagoon-50 text-lagoon-800"
      }`}
    >
      <Clock aria-hidden="true" className="size-4 shrink-0" strokeWidth={2} />
      {left > 0 ? (
        <span role="timer" className="tabular-nums" data-testid="hold-countdown">
          {t("held", { time: formatRemaining(left) })}
        </span>
      ) : (
        <span role="status">{t("ended")}</span>
      )}
    </p>
  );
}
