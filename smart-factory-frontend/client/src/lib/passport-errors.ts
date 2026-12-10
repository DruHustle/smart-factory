const missingLink =
  "This passport link is wrong, unpublished or revoked. Ask whoever shared it for a current link.";

/**
 * Explain why a passport can't open. A malformed or unknown link will never
 * work, so it must not be presented as a temporary outage to retry.
 */
export function passportErrorMessage(
  error:
    | { message?: string; data?: { code?: string } | null }
    | null
    | undefined,
): string {
  const code = error?.data?.code;
  if (!error || code === "BAD_REQUEST" || code === "NOT_FOUND")
    return missingLink;
  return error.message || missingLink;
}
