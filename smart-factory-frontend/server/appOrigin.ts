/** The public Factory address used in account messages. */
export const canonicalFactoryOrigin = "https://factory.onesa.eu";

/**
 * Pick the configured HTTPS dashboard origin, never a request header. Falls
 * back to the canonical hosted address so a message never links to a retired
 * deployment.
 */
export function factoryAppOrigin(
  env: Record<string, string | undefined> = process.env,
): string {
  const candidates = [
    env.PASSWORD_RESET_ORIGIN,
    ...(env.ALLOWED_ORIGIN ?? "").split(","),
  ];
  for (const raw of candidates) {
    const value = raw?.trim();
    if (!value) continue;
    try {
      const url = new URL(value);
      if (
        url.protocol === "https:" &&
        (value === url.origin || value === `${url.origin}/`)
      )
        return url.origin;
    } catch {
      // Ignore malformed entries and keep looking.
    }
  }
  return canonicalFactoryOrigin;
}
