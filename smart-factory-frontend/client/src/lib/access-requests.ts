type ApprovalCandidate = {
  onesaAccessPending?: boolean | null;
  disabledAt?: unknown;
};

/**
 * Onesa accounts that signed in but still wait for a Factory administrator.
 * A disabled account was declined and no longer waits.
 */
export function waitingForAccess<T extends ApprovalCandidate>(
  accounts: readonly T[] | null | undefined,
): T[] {
  return (accounts ?? []).filter(
    (account) => account.onesaAccessPending === true && !account.disabledAt,
  );
}

/** Short count for navigation badges; null hides the badge. */
export function waitingBadge(count: number): string | null {
  if (count <= 0) return null;
  return count > 9 ? "9+" : String(count);
}
