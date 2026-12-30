/** The server's clock as the device sees it: add to Date.now() to get the server's now. */
export function clockOffset(serverNowMs: number, deviceNowMs: number): number {
  return serverNowMs - deviceNowMs;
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
