/** The server's clock as the device sees it: add to the device's now to get the server's now. */
export function clockOffset(serverNowMs: number, deviceNowMs: number): number {
  return serverNowMs - deviceNowMs;
}

/** The device's now from a clock that only moves forward: a clock correction does not shift the countdown. */
export function deviceNow(): number {
  return performance.timeOrigin + performance.now();
}

const measured = new Map<number, number>();

/**
 * The offset for a page rendered at `serverNowMs`, measured the first time it mounts. Back and forward reuse the
 * rendered page with its old server time, so measuring again would give back the time already spent elsewhere.
 */
export function offsetFor(serverNowMs: number, deviceNowMs: number, seen: Map<number, number> = measured): number {
  const known = seen.get(serverNowMs);
  if (known !== undefined) return known;
  const offset = clockOffset(serverNowMs, deviceNowMs);
  seen.set(serverNowMs, offset);
  return offset;
}

/** Time left on the hold by the server's clock, never below zero. The device clock only measures elapsed time. */
export function remainingMs(expiresAtMs: number, deviceNowMs: number, offsetMs: number): number {
  return Math.max(0, expiresAtMs - (deviceNowMs + offsetMs));
}

/** "14:05", or "1:02:05" past an hour; seconds round up so 0:00 means the time is up. */
export function formatRemaining(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}
