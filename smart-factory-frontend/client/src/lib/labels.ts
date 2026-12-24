/** Turns a stored value such as "late-delivery" into "Late delivery". */
export function sentenceCase(value: string) {
  const text = value.replaceAll(/[._-]+/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : value;
}

const securityEvents: Record<string, string> = {
  "auth.authentication_failed": "Authentication failed",
  "auth.authorization_denied": "Authorization denied",
  "tls.certificate_observed": "TLS certificate observed",
  "config.changed": "Configuration changed",
  "config.drift_observed": "Configuration drift observed",
  "identity.unrecognized": "Unrecognized identity",
  "collector.health": "Collector health",
  "software.inventory_observed": "Software inventory observed",
  "integrity.change_observed": "Integrity change observed",
};

/** Plain name for a security event type, without changing what it records. */
export const securityEventLabel = (type: string) =>
  securityEvents[type] ?? sentenceCase(type);

/** The bundled model catalog keeps the product's former name in its credit lines. */
export const productAttribution = (credit: string) =>
  credit.replaceAll("Smart Factory", "Onesa Factory");
