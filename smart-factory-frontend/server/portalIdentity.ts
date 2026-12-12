import { nativeClient } from "./nativeAuthorization";
import { managedConfiguration, verifyManagedGrant } from "./managedIdentity";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "./db";
import type { User } from "../drizzle/schema";

export { safeReturnPath } from "../shared/onesa-return-path";

export type PortalUser = User & { onesaAccessPending?: boolean; onesaIdentityRole?:"user"|"admin" };
export const randomValue = () => randomBytes(32).toString("base64url");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("base64url");
export const portalRequired = () =>
  process.env.NODE_ENV === "production" ||
  process.env.ONESA_IDENTITY_ENABLED === "true";
export function portalConfig(env = process.env) {
  if (env.ONESA_IDENTITY_ENABLED !== "true") return null;
  const issuer = env.ONESA_IDENTITY_ISSUER || "",
    client = env.ONESA_IDENTITY_CLIENT_ID || "";
  const secret = env.ONESA_IDENTITY_CLIENT_SECRET || "",
    redirect = env.ONESA_IDENTITY_REDIRECT_URI || "";
  const managed = managedConfiguration(env);
  const authority = new URL(issuer),
    callback = new URL(redirect);
  const origins = (env.ALLOWED_ORIGIN || "")
    .split(",")
    .map((value) => value.trim());
  if (
    authority.protocol !== "https:" ||
    issuer !== authority.origin + (managed ? "/" : "/api/v1/identity") ||
    callback.protocol !== "https:" ||
    redirect !== callback.origin + "/api/auth/onesa/callback" ||
    !origins.includes(callback.origin) ||
    !/^[\w-]{16,128}$/.test(client) ||
    secret.length < 48 ||
    secret.length > 256 ||
    Buffer.byteLength(env.JWT_SECRET || "") < 32
  )
    throw Error("Invalid Onesa identity configuration");
  return { issuer, client, secret, redirect, origin: callback.origin, managed };
}
export type PortalConfig = NonNullable<ReturnType<typeof portalConfig>>;
export function factoryBrowserLogout(origin: string | undefined): string | undefined {
  if (
    process.env.ONESA_IDENTITY_BROWSER_LOGOUT_ENABLED !== "true" ||
    origin !== "https://factory.onesa.eu"
  ) return undefined;
  try {
    const config = portalConfig();
    if (!config?.managed || config.issuer !== "https://auth.onesa.eu/" || config.origin !== origin)
      return undefined;
    const destination = new URL("oidc/logout", config.issuer);
    destination.searchParams.set("client_id", config.client);
    destination.searchParams.set("post_logout_redirect_uri", new URL("/", origin).href);
    return destination.href;
  } catch {
    // The local revocation has already succeeded, even if optional SSO configuration is unavailable.
    return undefined;
  }
}
export class InactivePortalIdentity extends Error {}
export async function portalDatabase() {
  const db = await getDb();
  if (!db) throw Error("Account storage unavailable");
  return db;
}
export async function issuerPost(
  config: PortalConfig,
  path: "/token" | "/session",
  body: URLSearchParams | { token: string },
) {
  const form = body instanceof URLSearchParams;
  const encode = (value: string) =>
    new URLSearchParams({ v: value }).toString().slice(2);
  const endpoint = config.managed && path === "/token" ? "oauth/token" : path;
  const response = await fetch(config.issuer + endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: {
      Authorization:
        "Basic " +
        Buffer.from(
          encode(config.client) + ":" + encode(config.secret),
        ).toString("base64"),
      Accept: "application/json",
      "Content-Type": form
        ? "application/x-www-form-urlencoded"
        : "application/json",
    },
    body: form ? body : JSON.stringify(body),
  });
  if ([400, 401, 403].includes(response.status))
    throw new InactivePortalIdentity();
  if (response.status !== 200 || !response.body)
    throw Error("Onesa identity unavailable");
  const reader = response.body.getReader(),
    chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 65536) {
      await reader.cancel();
      throw Error("Onesa response too large");
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
const assertion = z.object({
  active: z.literal(true),
  iss: z.string(),
  aud: z.string(),
  sub: z.uuid(),
  email: z.email().max(254),
  email_verified: z.literal(true),
  name: z.string().min(1).max(200),
  exp: z.number().int(),
  auth_time: z.number().int().positive(),
  amr: z.array(z.string()),
  onesa_roles: z.array(z.string()),
  onesa_applications: z.array(z.string()),
  onesa_product_roles: z.object({ factory: z.enum(["user", "admin"]), nativeClient: z.string().optional() }),
});
export async function livePortalIdentity(
  config: PortalConfig,
  token: string,
  nonce?: string,
) {
  if (config.managed) {
    try {
      return await verifyManagedGrant(
        config.managed,
        config.issuer,
        config.client,
        token,
        nonce,
      );
    } catch {
      throw new InactivePortalIdentity();
    }
  }
  const parsed = assertion.safeParse(
    await issuerPost(config, "/session", { token }),
  );
  if (!parsed.success) throw new InactivePortalIdentity();
  const claim = parsed.data,
    now = Math.floor(Date.now() / 1000),
    admin = claim.onesa_roles.includes("global_admin");
  if (
    claim.iss !== config.issuer ||
    claim.aud !== config.client ||
    claim.exp <= now ||
    claim.exp > now + 86400 ||
    claim.auth_time > now + 30 ||
    now - claim.auth_time >= 28800 ||
    !claim.onesa_applications.includes("factory") ||
    admin !== (claim.onesa_product_roles.factory === "admin") ||
    (admin && !claim.amr.some((method) => method === "otp" || method === "mfa"))
  )
    throw new InactivePortalIdentity();
  return claim;
}
function key() {
  if (Buffer.byteLength(process.env.JWT_SECRET || "") < 32)
    throw Error("Identity storage key unavailable");
  return createHash("sha256")
    .update("factory-portal-grant:v1:" + process.env.JWT_SECRET)
    .digest();
}
export function sealGrant(value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  const bytes = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString("base64url");
}
function openGrant(value: string) {
  const bytes = Buffer.from(value, "base64url"),
    cipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([
    cipher.update(bytes.subarray(28)),
    cipher.final(),
  ]).toString("utf8");
}
// Managed Onesa access tokens live for five minutes. A signed-in user keeps
// working because Factory renews the token server-side with the rotating
// refresh token Auth0 issues for offline_access. Each renewal re-checks the
// account with Identity; the Factory session still ends after eight hours.
export const FACTORY_SESSION_LIFETIME_MS = 8 * 3600_000;
const RENEW_BEFORE_EXPIRY_SECONDS = 30;
const savedGrant = z.object({
  token: z.string(),
  role: z.enum(["user", "admin"]),
  nativeClient: z.string().optional(),
  refresh: z.string().min(20).max(4096).optional(),
  exp: z.number().int().optional(),
});
const refreshedTokens = z.object({
  token_type: z.string().regex(/^bearer$/i),
  access_token: z.string().min(20).max(12000),
  id_token: z.string().min(20).max(12000),
  refresh_token: z.string().min(20).max(4096).optional(),
});
const readGrant = (sealed: string) =>
  savedGrant.parse(JSON.parse(openGrant(sealed)));
/** Only ordinary users renew: Identity refuses to renew administrator tokens
 * without a fresh factor, and Factory requires one for local administrators. */
export const renewableGrant = (
  refresh: string | undefined,
  identityRole: "user" | "admin",
  localRole: string,
) => (refresh && identityRole === "user" && localRole !== "admin" ? refresh : undefined);
export async function revokeRefreshToken(config: PortalConfig, token: string) {
  try {
    await fetch(config.issuer + "oauth/revoke", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.client,
        client_secret: config.secret,
        token,
      }),
    });
  } catch {
    // Best effort: the token is no longer stored, so nobody can present it.
  }
}
/** Revokes the refresh tokens that ended sessions held. Never throws. */
async function revokeSessionGrants(rows: Iterable<Record<string, unknown>>) {
  let config;
  try {
    config = portalConfig();
  } catch {
    return;
  }
  if (!config?.managed) return;
  for (const row of rows) {
    let refresh;
    try {
      refresh = readGrant(String(row.encrypted_grant)).refresh;
    } catch {
      continue;
    }
    if (refresh) await revokeRefreshToken(config, refresh);
  }
}
async function endPortalSessions(where: SQL) {
  const db = await portalDatabase();
  await revokeSessionGrants(
    await db.execute(
      sql`DELETE FROM onesa_factory_sessions WHERE ${where} RETURNING encrypted_grant`,
    ),
  );
}
/** Ends a Factory Onesa session and revokes its refresh token at Identity. */
export const endPortalSession = (sessionId: string) =>
  endPortalSessions(sql`session_id=${sessionId}::uuid`);
/**
 * Ends every Onesa session of a local account. Any access change already
 * invalidates them; this also revokes the refresh tokens they held, so none
 * outlives its Factory session.
 */
export const endUserPortalSessions = (userId: number) =>
  endPortalSessions(sql`user_id=${userId}`);
/**
 * Removes expired sessions in batches. Their refresh tokens stay valid at
 * Identity after Factory's eight hours, so they are revoked in the background.
 */
export async function sweepExpiredPortalSessions() {
  const db = await portalDatabase();
  const rows = await db.execute(
    sql`DELETE FROM onesa_factory_sessions WHERE session_id IN (SELECT session_id FROM onesa_factory_sessions WHERE expires_at<=now() ORDER BY expires_at LIMIT 50) RETURNING encrypted_grant`,
  );
  void revokeSessionGrants(rows);
}
async function renewSessionGrant(
  config: PortalConfig,
  sessionId: string,
  userId: number,
  seen: string,
) {
  const db = await portalDatabase();
  return db.transaction(async (tx) => {
    // Auth0 rotates refresh tokens with no reuse leeway: presenting an old one
    // revokes the whole family. The row lock lets exactly one request renew.
    const [row] = await tx.execute(
      sql`SELECT encrypted_grant FROM onesa_factory_sessions WHERE session_id=${sessionId}::uuid AND user_id=${userId} AND expires_at>now() FOR UPDATE`,
    );
    if (!row) throw new InactivePortalIdentity();
    const current = String(row.encrypted_grant);
    if (current !== seen) return current; // Another request renewed it first.
    const saved = readGrant(current);
    if (!saved.refresh || saved.nativeClient) throw new InactivePortalIdentity();
    const tokens = refreshedTokens.parse(
      await issuerPost(
        config,
        "/token",
        new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: saved.refresh,
        }),
      ),
    );
    const token = JSON.stringify({
      access_token: tokens.access_token,
      id_token: tokens.id_token,
    });
    const claim = await livePortalIdentity(config, token);
    if (claim.onesa_product_roles.factory !== "user")
      throw new InactivePortalIdentity();
    const next = sealGrant(
      JSON.stringify({
        token,
        role: claim.onesa_product_roles.factory,
        refresh: tokens.refresh_token ?? saved.refresh,
        exp: claim.exp,
      }),
    );
    await tx.execute(
      sql`UPDATE onesa_factory_sessions SET encrypted_grant=${next} WHERE session_id=${sessionId}::uuid`,
    );
    return next;
  });
}
export async function verifyPortalSession(
  user: User,
  sessionId: string,
): Promise<PortalUser> {
  const config = portalConfig();
  if (!config) throw new InactivePortalIdentity();
  const db = await portalDatabase();
  const [row] =
    await db.execute(sql`SELECT l.issuer,l.subject,l.local_access_approved,s.encrypted_grant FROM onesa_factory_sessions s
    JOIN onesa_factory_links l ON l.user_id=s.user_id WHERE s.session_id=${sessionId}::uuid AND s.user_id=${user.id} AND s.expires_at>now()`);
  if (!row) throw new InactivePortalIdentity();
  let claim,
    grant = String(row.encrypted_grant);
  try {
    let saved = readGrant(grant);
    if (
      config.managed &&
      saved.refresh &&
      !saved.nativeClient &&
      (saved.exp ?? 0) - Math.floor(Date.now() / 1000) <= RENEW_BEFORE_EXPIRY_SECONDS
    ) {
      grant = await renewSessionGrant(config, sessionId, user.id, grant);
      saved = readGrant(grant);
    }
    if (saved.nativeClient && (!config.managed || nativeClient(config.client) !== saved.nativeClient))
      throw new InactivePortalIdentity();
    claim = await livePortalIdentity(saved.nativeClient ? {...config, client: saved.nativeClient} : config, saved.token);
    if (
      (config.managed?.mappingIssuer || claim.iss) !== row.issuer ||
      claim.sub !== row.subject ||
      (!config.managed &&
        (user.role === "admin" || saved.role === "admin") &&
        claim.onesa_product_roles.factory !== "admin")
    )
      throw new InactivePortalIdentity();
  } catch (error) {
    // Identity refused or no longer vouches for this session: end it and
    // revoke the refresh token it held.
    if (error instanceof InactivePortalIdentity)
      await endPortalSessions(
        sql`session_id=${sessionId}::uuid AND user_id=${user.id}`,
      );
    throw error;
  }
  // Introspection and renewal are external awaits. Logout and local role/account
  // changes during that wait must still invalidate this in-flight request. The
  // grant itself may legitimately differ: a concurrent request can renew it.
  const [current] =
    await db.execute(sql`SELECT 1 FROM onesa_factory_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.session_id=${sessionId}::uuid AND s.user_id=${user.id} AND s.expires_at>now()
      AND u.auth_version=${user.authVersion} AND u.disabled_at IS NULL`);
  if (!current) throw new InactivePortalIdentity();
  if (
    config.managed &&
    user.role === "admin" &&
    (!claim.amr.includes("mfa") ||
      Math.floor(Date.now() / 1000) - claim.auth_time > 300)
  )
    throw new InactivePortalIdentity();
  const admin =
    !config.managed && claim.onesa_product_roles.factory === "admin";
  return {
    ...user,
    role: admin ? "admin" : user.role,
    onesaIdentityRole: claim.onesa_product_roles.factory,
    onesaAccessPending: !admin && row.local_access_approved !== true,
  };
}
