import { randomUUID } from "node:crypto";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { managedConfiguration, verifyManagedGrant } from "./managedIdentity";

// Production tokens come from the auth.onesa.eu custom domain, but Auth0 names
// the UserInfo audience after the tenant's canonical domain.
const issuer = "https://auth.onesa.eu/";
const tenantUserInfo = "https://onesa.eu.auth0.com/userinfo";
const audience = "https://api.factory.onesa.eu";
const client = "factory-test-client";
const ns = "https://onesa.eu/claims/";

let managed: NonNullable<ReturnType<typeof managedConfiguration>>;
let privateKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  const key = { ...(await exportJWK(pair.publicKey)), kid: "factory-test", alg: "RS256", use: "sig" };
  managed = managedConfiguration({
    ONESA_IDENTITY_AUDIENCE: audience,
    ONESA_IDENTITY_MAPPING_ISSUER: "https://portal.onesa.test/api/v1/identity",
    ONESA_IDENTITY_ACCOUNT_ORIGIN: "https://account.onesa.test",
    ONESA_IDENTITY_PUBLIC_JWKS: JSON.stringify({ keys: [key] }),
  })!;
});

async function grant(options: {
  accessAudience?: string | string[];
  issuedAt?: number;
  lifetime?: number;
  roles?: string[];
  mfaTime?: number;
} = {}) {
  const now = Math.floor(Date.now() / 1000);
  const issuedAt = options.issuedAt ?? now;
  const sign = (payload: Record<string, unknown>, target: string | string[]) =>
    new SignJWT(payload)
      .setProtectedHeader({ alg: "RS256", kid: "factory-test" })
      .setSubject("auth0|temporary-user")
      .setIssuer(issuer)
      .setAudience(target)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + (options.lifetime ?? 300))
      .sign(privateKey);
  return JSON.stringify({
    access_token: await sign(
      {
        azp: client,
        scope: "openid email profile",
        [ns + "user_id"]: randomUUID(),
        [ns + "products"]: ["factory"],
        [ns + "roles"]: options.roles ?? ["user"],
        ...(options.mfaTime === undefined ? {} : { [ns + "mfa_time"]: options.mfaTime }),
      },
      options.accessAudience ?? [audience, tenantUserInfo],
    ),
    id_token: await sign(
      { nonce: "nonce", email: "person@example.test", email_verified: true, name: "Person" },
      client,
    ),
  });
}

const verify = (packed: string) => verifyManagedGrant(managed, issuer, client, packed, "nonce");

describe("managed Onesa grants issued by Auth0", () => {
  it("accepts the tenant-domain UserInfo audience Auth0 adds behind a custom domain", async () => {
    const result = await verify(await grant());
    expect(result.onesa_product_roles).toEqual({ factory: "user" });
    expect(result.iss).toBe(issuer);
  });

  it("still accepts the custom-domain UserInfo audience and a single audience", async () => {
    await expect(verify(await grant({ accessAudience: [audience, issuer + "userinfo"] }))).resolves.toBeTruthy();
    await expect(verify(await grant({ accessAudience: audience }))).resolves.toBeTruthy();
  });

  it("rejects tokens that also grant another API or an unrelated UserInfo endpoint", async () => {
    for (const extra of [
      "https://api.logistics.onesa.eu",
      "https://onesa.eu.auth0.com/api/v2/",
      "https://attacker.example/userinfo",
      "https://onesa.eu.auth0.com.attacker.example/userinfo",
      "http://onesa.eu.auth0.com/userinfo",
    ])
      await expect(verify(await grant({ accessAudience: [audience, extra] }))).rejects.toThrow();
  });

  it("tolerates a few seconds of clock skew but not a token from the future", async () => {
    const now = Math.floor(Date.now() / 1000);
    await expect(verify(await grant({ issuedAt: now + 3 }))).resolves.toBeTruthy();
    await expect(verify(await grant({ issuedAt: now + 60 }))).rejects.toThrow();
  });

  it("keeps the five-minute lifetime and the fresh-factor rule for administrators", async () => {
    const now = Math.floor(Date.now() / 1000);
    await expect(verify(await grant({ lifetime: 301 }))).rejects.toThrow();
    await expect(verify(await grant({ roles: ["administrator"] }))).rejects.toThrow();
    await expect(verify(await grant({ roles: ["administrator"], mfaTime: now - 301 }))).rejects.toThrow();
    const admin = await verify(await grant({ roles: ["administrator"], mfaTime: now + 2 }));
    expect(admin.onesa_product_roles).toEqual({ factory: "admin" });
  });
});
