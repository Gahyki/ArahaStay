/** Whether the guest can still cancel for free, on the server's clock. */
export type FreeCancellation =
  | { kind: "until"; deadline: Date }
  | { kind: "ended"; deadline: Date }
  /** The rate has no free window (or is non-refundable). */
  | { kind: "none" };

/**
 * `deadline` is TheHotel's freeCancellationDeadline(policy), which does not look at the time. Cancelling is free up
 * to and including the deadline, as TheHotel's evaluateCancellation counts it.
 */
export function freeCancellation(deadline: Date | null, now: Date): FreeCancellation {
  if (!deadline) return { kind: "none" };
  return now.getTime() <= deadline.getTime() ? { kind: "until", deadline } : { kind: "ended", deadline };
}
