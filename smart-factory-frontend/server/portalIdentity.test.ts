import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { installPortalIdentity } from "./portalIdentityRoutes";
import {
  livePortalIdentity,
  portalConfig,
  portalDatabase,
  safeReturnPath,
} from "./portalIdentity";
import { sdk } from "./_core/sdk";
import { appRouter } from "./routers";
import { changeUserAccess } from "./accountAccess";
import { createUser } from "./db";
import { COOKIE_NAME } from "../shared/const";
import { disposableDatabase } from "./test/disposableDatabase";
import {
  SignJWT,
  decodeJwt,
  jwtVerify,
  generateKeyPair,
  exportJWK,
} from "jose";
import { ENV } from "./_core/env";

it("rejects unsafe destinations and incomplete identity configuration", () => {
  expect(safeReturnPath("#/monitoring?asset=17")).toBe("#/monitoring?asset=17");
  for (const path of [
    undefined,
    "https://evil.example",
    "#//evil.example",
    "#/\\evil.example",
    "#/login?token=x",
    "#/register",
    "#/a\nb",
    "#/" + "a".repeat(2048),
  ])
    expect(safeReturnPath(path)).toBe("#/");
  expect(portalConfig({})).toBeNull();
  expect(() => portalConfig({ ONESA_IDENTITY_ENABLED: "true" })).toThrow();
});

it("separates federated tokens from legacy rollback audiences and rejects audience/identity mismatches", async () => {
  const payload = {
    openId: randomUUID(),
    appId: "smart-factory",
    name: "Synthetic audience test",
  };
  const key = new TextEncoder().encode(ENV.cookieSecret);
  const local = await sdk.signSession(payload);
  const federated = await sdk.signSession({ ...payload, onesa: true });
  expect((await sdk.verifySession(local))?.onesa).toBe(false);
  expect((await sdk.verifySession(federated))?.onesa).toBe(true);
  await expect(
    jwtVerify(federated, key, {
      issuer: "smart-factory-iot",
      audience: "smart-factory-iot-api",
    }),
  ).rejects.toThrow();
  for (const claims of [
    { ...decodeJwt(local), oi: true },
    { ...decodeJwt(federated), oi: false },
    {
      ...decodeJwt(federated),
      aud: ["smart-factory-iot-api", "smart-factory-onesa-api"],
    },
  ]) {
    const confused = await new SignJWT(claims)
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .sign(key);
    expect(await sdk.verifySession(confused)).toBeNull();
  }
});

describe.skipIf(!process.env.TEST_DATABASE_URL)(
  "Factory Portal identity with real PostgreSQL",
  () => {
    disposableDatabase("factory_portal");
    const issuer = "https://portal.example.test/api/v1/identity",
      origin = "https://factory.example.test";
    let server: Server,
      base = "",
      subject = randomUUID(),
      role = "user",
      active = true,
      mfa = true,
      unavailable = false,
      authAge = 2;
    const actualFetch = globalThis.fetch;
    let duringIntrospection: (() => Promise<void>) | undefined;
    beforeAll(async () => {
      for (const [name, value] of Object.entries({
        ONESA_IDENTITY_ENABLED: "true",
        ONESA_IDENTITY_ISSUER: issuer,
        ONESA_IDENTITY_CLIENT_ID: "factory-test-client",
        ONESA_IDENTITY_CLIENT_SECRET: "s".repeat(64),
        ONESA_IDENTITY_REDIRECT_URI: origin + "/api/auth/onesa/callback",
        ALLOWED_ORIGIN: origin,
        JWT_SECRET: "synthetic-factory-test-secret-2026-xxxx",
      }))
        vi.stubEnv(name, value);
      vi.stubGlobal(
        "fetch",
        async (input: RequestInfo | URL, options?: RequestInit) => {
          if (String(input) === issuer + "/token")
            return Response.json({
              token_type: "Bearer",
              access_token: "synthetic-central-grant-".repeat(2),
            });
          if (String(input) === issuer + "/session") {
            const hook = duringIntrospection;
            duringIntrospection = undefined;
            if (hook) await hook();
            if (unavailable) return new Response(null, { status: 503 });
            const now = Math.floor(Date.now() / 1000);
            return Response.json({
              active,
              iss: issuer,
              aud: "factory-test-client",
              sub: subject,
              email: subject + "@example.test",
              email_verified: true,
              name: "Synthetic Factory member",
              exp: now + 600,
              auth_time: now - authAge,
              amr: role === "admin" && mfa ? ["pwd", "otp"] : ["pwd"],
              onesa_roles: role === "admin" ? ["global_admin"] : [],
              onesa_applications: ["factory"],
              onesa_product_roles: { factory: role },
            });
          }
          return actualFetch(input, options);
        },
      );
      const app = express();
      app.use(express.json());
      installPortalIdentity(app);
      server = await new Promise<Server>((resolve) => {
        const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
      });
      const address = server.address();
      if (!address || typeof address === "string")
        throw Error("Missing listener");
      base = `http://127.0.0.1:${address.port}`;
    });
    afterAll(async () => {
      vi.unstubAllGlobals();
      if (server)
        await new Promise<void>((resolve) => server.close(() => resolve()));
    });
    function request(
      path: string,
      cookie = "",
      body?: unknown,
      requestOrigin = origin,
    ) {
      return fetch(base + path, {
        method: body === undefined ? "GET" : "POST",
        redirect: "manual",
        headers: {
          Origin: requestOrigin,
          ...(cookie ? { Cookie: cookie } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    }
    const authenticate = (cookie: string) =>
      sdk.authenticateRequestWithSession({
        headers: { cookie },
      } as express.Request);
    async function signIn(link?: { email: string; password: string }) {
      const start = await request("/api/auth/onesa/start", "", {
        returnTo: "#/monitoring?asset=17",
        ...(link ? { link } : {}),
      });
      expect(start.status).toBe(200);
      const state = new URL((await start.json()).url).searchParams.get(
        "state",
      )!;
      const browser = start.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      const path =
        "/api/auth/onesa/callback?code=synthetic-code&state=" + state;
      const response = await request(path, browser);
      expect(response.status).toBe(303);
      const replay = await request(path, browser);
      expect(replay.headers.get("location")).toContain("onesa=restart");
      return {
        response,
        cookie:
          response.headers
            .getSetCookie()
            .find((value) => value.startsWith(COOKIE_NAME + "="))
            ?.split(";")[0] || "",
      };
    }
    it("keeps new ordinary users pending, blocks data, reuses identity and resolves through explicit local approval", async () => {
      expect(
        (await request("/api/auth/onesa/start", "", {}, "https://evil.example"))
          .status,
      ).toBe(403);
      const first = await signIn();
      expect(first.response.headers.get("location")).toBe(
        origin + "/#/monitoring?asset=17",
      );
      const { user, session } = await authenticate(first.cookie);
      expect(user.role).toBe("viewer");
      expect(user.onesaAccessPending).toBe(true);
      await expect(
        sdk.authenticateRequest({
          headers: { cookie: first.cookie },
        } as express.Request),
      ).rejects.toThrow(/approval/);
      const caller = appRouter.createCaller({
        user,
        session,
        req: { headers: { cookie: first.cookie } } as any,
        res: {} as any,
      });
      expect((await caller.auth.me())?.access.provisioningRequired).toBe(true);
      await expect(caller.assets.list()).rejects.toThrow(
        /approve local access/,
      );
      const again = await signIn();
      expect((await authenticate(again.cookie)).user.id).toBe(user.id);
      const db = await portalDatabase();
      const [count] = await db.execute(
        sql`SELECT count(*)::int AS count FROM onesa_factory_links WHERE subject=${subject}::uuid`,
      );
      expect(count.count).toBe(1);
      await changeUserAccess(user.id, {
        role: "viewer",
        expectedVersion: user.authVersion,
      });
      await expect(authenticate(first.cookie)).rejects.toThrow(
        /no longer active/,
      );
      const approved = await signIn();
      expect(
        (await authenticate(approved.cookie)).user.onesaAccessPending,
      ).toBe(false);
      unavailable = true;
      await expect(authenticate(approved.cookie)).rejects.toThrow();
      unavailable = false;
      expect((await authenticate(approved.cookie)).user.id).toBe(user.id);
      active = false;
      await expect(authenticate(approved.cookie)).rejects.toThrow();
      active = true;
      await expect(authenticate(approved.cookie)).rejects.toThrow();
      await sdk.revokeRequestSession({
        headers: { cookie: approved.cookie },
      } as express.Request);
      await expect(authenticate(approved.cookie)).rejects.toThrow();
    });
    it("links an existing approved local account only after password proof and preserves its role", async () => {
      subject = randomUUID();
      const password = "Synthetic-Factory-link-2026!";
      const local = await createUser({
        openId: randomUUID(),
        name: "Existing local engineer",
        email: subject + "@example.test",
        password: await sdk.hashPassword(password),
        role: "engineer",
        loginMethod: "email",
      });
      const collision = await signIn();
      expect(collision.response.headers.get("location")).toContain(
        "onesa=link",
      );
      expect(collision.cookie).toBe("");
      expect(
        (
          await request("/api/auth/onesa/start", "", {
            link: { email: local.email, password: "wrong-password" },
          })
        ).status,
      ).toBe(401);
      const linked = await signIn({ email: local.email!, password });
      const authenticated = await authenticate(linked.cookie);
      expect(authenticated.user.id).toBe(local.id);
      expect(authenticated.user.role).toBe("engineer");
      expect(authenticated.user.onesaAccessPending).toBe(false);
      active = false;
      await expect(authenticate(linked.cookie)).rejects.toThrow();
      active = true;
      await expect(authenticate(linked.cookie)).rejects.toThrow();
    });
    it("requires live central MFA for admin access and removes elevation after downgrade", async () => {
      subject = randomUUID();
      role = "admin";
      mfa = false;
      await expect(
        livePortalIdentity(portalConfig()!, "synthetic-token"),
      ).rejects.toThrow();
      mfa = true;
      const admin = await signIn();
      expect((await authenticate(admin.cookie)).user.role).toBe("admin");
      role = "user";
      await expect(authenticate(admin.cookie)).rejects.toThrow();
      role = "admin";
      await expect(authenticate(admin.cookie)).rejects.toThrow();
    });
    it("expires authentication at eight hours even when the provider token remains active", async () => {
      authAge = 28800;
      await expect(
        livePortalIdentity(portalConfig()!, "synthetic-token"),
      ).rejects.toThrow();
      authAge = 28799;
      await expect(
        livePortalIdentity(portalConfig()!, "synthetic-token"),
      ).resolves.toMatchObject({ active: true });
      authAge = 2;
    });
    it.each(["logout", "role change", "grant expiry"])(
      "rejects %s racing live introspection",
      async (change) => {
        subject = randomUUID();
        role = "user";
        active = true;
        const signedIn = await signIn();
        const { user, session } = await authenticate(signedIn.cookie);
        duringIntrospection = async () => {
          if (change === "logout")
            await sdk.revokeRequestSession({
              headers: { cookie: signedIn.cookie },
            } as express.Request);
          else if (change === "role change")
            await changeUserAccess(user.id, {
              role: "viewer",
              expectedVersion: user.authVersion,
            });
          else {
            const db = await portalDatabase();
            await db.execute(
              sql`UPDATE onesa_factory_sessions SET expires_at=now()-interval '1 second' WHERE session_id=${session.sessionId}::uuid`,
            );
          }
        };
        await expect(authenticate(signedIn.cookie)).rejects.toThrow();
      },
    );
    it("turns each refusal into a fixed reason and never repeats the provider's text", async () => {
      await (await portalDatabase()).execute(sql`DELETE FROM login_rate_limits`); // Isolate this synthetic IP from earlier test cases.
      const unconfirmed = "Onesa email verification is required.";
      const noAccess = "Onesa access is unavailable for this application.";
      const refuse = async (...result: [string, string][]) => {
        const start = await request("/api/auth/onesa/start", "", {
          returnTo: "#/monitoring?asset=17",
        });
        const state = new URL((await start.json()).url).searchParams.get(
          "state",
        )!;
        const browser = start.headers.getSetCookie()[0].split(";")[0];
        const path =
          "/api/auth/onesa/callback?" +
          new URLSearchParams([...result, ["state", state]]);
        const response = await request(path, browser);
        expect(response.status).toBe(303);
        expect(
          response.headers
            .getSetCookie()
            .some((value) => value.startsWith(COOKIE_NAME + "=")),
        ).toBe(false);
        expect(
          (await request(path, browser)).headers.get("location"),
        ).toContain("onesa=restart");
        return response.headers.get("location");
      };
      const login = (reason: string) =>
        origin +
        "/#/login?onesa=" +
        reason +
        "&returnTo=" +
        encodeURIComponent("#/monitoring?asset=17");
      const denied: [string, string] = ["error", "access_denied"];
      expect(await refuse(denied, ["error_description", unconfirmed])).toBe(
        login("verify"),
      );
      expect(await refuse(denied, ["error_description", noAccess])).toBe(
        login("denied"),
      );
      for (const other of [
        [denied], // The person cancelled, or the provider gave no text.
        [denied, ["error_description", "User did not authorize the request"]],
        [denied, ["error_description", unconfirmed + " "]],
        [denied, ["error_description", noAccess.padEnd(5000, "x")]],
        [
          denied,
          ["error_description", unconfirmed],
          ["error_description", noAccess],
        ],
        [denied, ["error_description", "constructor"]],
        [["error", "server_error"], ["error_description", unconfirmed]],
      ] as [string, string][][])
        expect(await refuse(...other)).toBe(login("unavailable"));
    });
    it("reuses verified Factory ownership, checks signed resource and nonce, and reads locally during a managed Identity outage", async () => {
      await (await portalDatabase()).execute(sql`DELETE FROM login_rate_limits`); // Isolate this synthetic IP from earlier test cases.
      const managedIssuer = "https://auth.onesa.test/";
      const audience = "https://api.factory.onesa.eu";
      const client = "factory-test-client";
      const { privateKey, publicKey } = await generateKeyPair("RS256");
      const key = {
        ...(await exportJWK(publicKey)),
        kid: "factory-test",
        alg: "RS256",
      };
      let stableId = randomUUID();
      const local = await createUser({
        openId: randomUUID(),
        name: "Commissioning engineer",
        email: stableId + "@example.test",
        role: "engineer",
        loginMethod: "onesa",
      });
      const db = await portalDatabase();
      await db.execute(
        sql`INSERT INTO onesa_factory_links(issuer,subject,user_id,local_access_approved) VALUES(${issuer},${stableId}::uuid,${local.id},true)`,
      );
      for (const [name, value] of Object.entries({
        ONESA_IDENTITY_ISSUER: managedIssuer,
        ONESA_IDENTITY_AUDIENCE: audience,
        ONESA_IDENTITY_CLIENT_ID: client,
        ONESA_IDENTITY_MAPPING_ISSUER: issuer,
        ONESA_IDENTITY_ACCOUNT_ORIGIN: "https://identity.onesa.test",
        ONESA_IDENTITY_PUBLIC_JWKS: JSON.stringify({ keys: [key] }),
      }))
        vi.stubEnv(name, value);
      let nonce = "",
        wrongNonce = false,
        outage = false,
        wrongAudience = false;
      let managedRole = "user";
      let factor: number | undefined;
      const providerSubject = "auth0|test-owner";
      const ns = "https://onesa.eu/claims/";
      const token = (payload: Record<string, unknown>, target: string) =>
        new SignJWT(payload)
          .setProtectedHeader({ alg: "RS256", kid: key.kid })
          .setSubject(providerSubject)
          .setAudience(target)
          .setIssuer(managedIssuer)
          .setIssuedAt()
          .setExpirationTime("4m")
          .sign(privateKey);
      vi.stubGlobal(
        "fetch",
        async (input: RequestInfo | URL, options?: RequestInit) => {
          if (String(input) !== managedIssuer + "oauth/token")
            return actualFetch(input, options);
          if (outage) return new Response(null, { status: 503 });
          expect(
            (options?.body as URLSearchParams).get("code_verifier"),
          ).toMatch(/^[A-Za-z0-9_-]{43}$/);
          const selected = (options?.body as URLSearchParams).get("client_id") || client;
          if (selected !== client) {
            expect(selected).toBe(process.env.ONESA_IDENTITY_NATIVE_CLIENT_ID);
            expect((options?.body as URLSearchParams).get("redirect_uri")).toBe("eu.onesa.factory://signin/callback");
            expect(new Headers(options?.headers).has("Authorization")).toBe(false);
          }
          return Response.json({
            token_type: "Bearer",
            access_token: await token(
              {
                [ns + "user_id"]: stableId,
                [ns + "roles"]: [managedRole],
                [ns + "mfa_time"]: factor,
                [ns + "products"]: ["factory"],
              },
              wrongAudience ? "https://api.other.test" : audience,
            ),
            id_token: await token(
              {
                nonce: wrongNonce ? "wrong" : nonce,
                email: stableId + "@example.test",
                email_verified: true,
              },
              selected,
            ),
          });
        },
      );
      const run = async () => {
        const start = await request("/api/auth/onesa/start", "", {
          returnTo: "#/monitoring?asset=17",
        });
        expect(start.status).toBe(200);
        const url = new URL((await start.json()).url);
        expect(url.origin + "/").toBe(managedIssuer);
        expect(url.searchParams.get("audience")).toBe(audience);
        expect(url.searchParams.get("code_challenge_method")).toBe("S256");
        expect(url.searchParams.has("acr_values")).toBe(false);
        nonce = url.searchParams.get("nonce")!;
        const browser = start.headers.getSetCookie()[0].split(";")[0];
        return request(
          "/api/auth/onesa/callback?code=synthetic-code&state=" +
            url.searchParams.get("state"),
          browser,
        );
      };
      wrongNonce = true;
      expect((await run()).headers.get("location")).toContain("onesa=denied");
      wrongNonce = false;
      wrongAudience = true;
      expect((await run()).headers.get("location")).toContain("onesa=denied");
      wrongAudience = false;
      expect((await run()).headers.get("location")).toBe(origin + "/#/monitoring?asset=17");
      managedRole = "admin";
      expect((await run()).headers.get("location")).toContain("onesa=denied");
      factor = Math.floor(Date.now() / 1000) - 301;
      expect((await run()).headers.get("location")).toContain("onesa=denied");
      factor = Math.floor(Date.now() / 1000);
      const result = await run();
      expect(result.headers.get("location")).toBe(
        origin + "/#/monitoring?asset=17",
      );
      const cookie = result.headers
        .getSetCookie()
        .find((v) => v.startsWith(COOKIE_NAME + "="))!
        .split(";")[0];
      vi.stubEnv("ONESA_IDENTITY_NATIVE_CLIENT_ID","factory-public-mobile");
      nonce = "n".repeat(43);
      const nativeExchange = () => request("/api/auth/onesa/native/exchange","",{code:"fixture",verifier:"v".repeat(43),nonce});
      wrongNonce=true;
      expect((await nativeExchange()).status).toBe(401);
      wrongNonce=false;
      const native=await nativeExchange();
      expect(native.status).toBe(200);
      const bearer={headers:{authorization:"Bearer "+(await native.json()).session}} as express.Request;
      const nativeUser=await sdk.authenticateRequest(bearer);
      expect(nativeUser.id).toBe(local.id);
      const nativeCaller=appRouter.createCaller({user:nativeUser,req:bearer,res:{} as any});
      await expect(nativeCaller.alerts.actionQueue({page:0,pageSize:10})).resolves.toHaveProperty("items");
      const existingId=stableId;
      for(const tier of ["user","admin"]){
        stableId=randomUUID(); managedRole=tier;
        const first=await nativeExchange();
        expect(first.status).toBe(200);
        const entry=await first.json();
        expect(entry).toMatchObject({pending:true,identityRole:tier});
        const req={headers:{authorization:"Bearer "+entry.session}} as express.Request;
        const signed=await sdk.authenticateRequestWithSession(req);
        const pendingCaller=appRouter.createCaller({user:signed.user,session:signed.session,req,res:{} as any});
        expect((await pendingCaller.auth.me())?.access).toMatchObject({identityRole:tier,provisioningRequired:true,canOperate:false,canAdminister:false});
        await expect(pendingCaller.assets.list()).rejects.toThrow();
      }
      stableId=existingId;managedRole="admin";
      expect((await request("/api/auth/onesa/account/register?audience=admin")).headers.get("location")).toBe("https://identity.onesa.test/register?audience=admin&product=factory&platform=web");
      outage = true;
      const { user, session } = await authenticate(cookie);
      expect(user.id).toBe(local.id);
      expect(user.role).toBe("engineer");
      expect(user.onesaAccessPending).toBe(false);
      const caller = appRouter.createCaller({
        user,
        session,
        req: { headers: { cookie } } as any,
        res: {} as any,
      });
      await expect(caller.assets.list()).resolves.toBeDefined();
      expect((await run()).headers.get("location")).toContain(
        "onesa=unavailable",
      );
      expect(
        (await request("/api/auth/onesa/account/register")).headers.get(
          "location",
        ),
      ).toBe("https://identity.onesa.test/register?audience=user&product=factory&platform=web");
    });
    it("keeps managed users signed in by renewing the five-minute token once per rotation, and ends it when Identity refuses", async () => {
      const db = await portalDatabase();
      await db.execute(sql`DELETE FROM login_rate_limits`);
      const managedIssuer = "https://auth.onesa.test/";
      const audience = "https://api.factory.onesa.eu";
      const client = "factory-test-client";
      const ns = "https://onesa.eu/claims/";
      const { privateKey, publicKey } = await generateKeyPair("RS256");
      const key = { ...(await exportJWK(publicKey)), kid: "factory-renewal", alg: "RS256" };
      for (const [name, value] of Object.entries({
        ONESA_IDENTITY_ISSUER: managedIssuer,
        ONESA_IDENTITY_AUDIENCE: audience,
        ONESA_IDENTITY_CLIENT_ID: client,
        ONESA_IDENTITY_MAPPING_ISSUER: issuer,
        ONESA_IDENTITY_ACCOUNT_ORIGIN: "https://identity.onesa.test",
        ONESA_IDENTITY_PUBLIC_JWKS: JSON.stringify({ keys: [key] }),
      }))
        vi.stubEnv(name, value);
      const stableId = randomUUID();
      const local = await createUser({
        openId: randomUUID(),
        name: "Shift supervisor",
        email: stableId + "@example.test",
        role: "engineer",
        loginMethod: "onesa",
      });
      await db.execute(
        sql`INSERT INTO onesa_factory_links(issuer,subject,user_id,local_access_approved) VALUES(${issuer},${stableId}::uuid,${local.id},true)`,
      );
      let lifetime = 20, // Seconds: inside the renewal window, so the next request renews.
        identityRole = "user",
        mfaTime: number | undefined,
        refuse = false,
        nonce = "",
        issued = 0,
        live = "",
        renewals: string[] = [],
        reused = false;
      const revoked: string[] = [];
      const sign = (payload: Record<string, unknown>, target: string) => {
        const now = Math.floor(Date.now() / 1000);
        return new SignJWT(payload)
          .setProtectedHeader({ alg: "RS256", kid: key.kid })
          .setSubject("auth0|renewal-member")
          .setAudience(target)
          .setIssuer(managedIssuer)
          .setIssuedAt(now)
          .setExpirationTime(now + lifetime)
          .sign(privateKey);
      };
      const tokens = async (withNonce: boolean) => {
        live = "rotating-refresh-" + ++issued + "-" + randomUUID();
        return Response.json({
          token_type: "Bearer",
          access_token: await sign(
            {
              [ns + "user_id"]: stableId,
              [ns + "roles"]: [identityRole],
              [ns + "mfa_time"]: mfaTime,
              [ns + "products"]: ["factory"],
            },
            audience,
          ),
          id_token: await sign(
            { ...(withNonce ? { nonce } : {}), email: stableId + "@example.test", email_verified: true },
            client,
          ),
          refresh_token: live,
        });
      };
      vi.stubGlobal("fetch", async (input: RequestInfo | URL, options?: RequestInit) => {
        const body = new URLSearchParams(String(options?.body ?? ""));
        if (String(input) === managedIssuer + "oauth/revoke") {
          expect(body.get("client_id")).toBe(client);
          revoked.push(body.get("token")!);
          return new Response(null, { status: 200 });
        }
        if (String(input) !== managedIssuer + "oauth/token") return actualFetch(input, options);
        if (body.get("grant_type") === "authorization_code") return tokens(true);
        expect(body.get("grant_type")).toBe("refresh_token");
        const presented = body.get("refresh_token")!;
        renewals.push(presented);
        await new Promise((resolve) => setTimeout(resolve, 50)); // Let concurrent requests overlap.
        if (presented !== live) reused = true; // Auth0 would revoke the whole family.
        if (refuse || presented !== live)
          return Response.json({ error: "access_denied" }, { status: 403 });
        return tokens(false);
      });
      const signIn = async (renewable = true) => {
        const start = await request("/api/auth/onesa/start", "", { returnTo: "#/monitoring" });
        const url = new URL((await start.json()).url);
        expect(url.searchParams.get("scope")).toBe("openid email profile offline_access");
        nonce = url.searchParams.get("nonce")!;
        const response = await request(
          "/api/auth/onesa/callback?code=synthetic-code&state=" + url.searchParams.get("state"),
          start.headers.getSetCookie()[0].split(";")[0],
        );
        expect(response.headers.get("location")).toBe(origin + "/#/monitoring");
        const cookie = response.headers
          .getSetCookie()
          .find((value) => value.startsWith(COOKIE_NAME + "="))!;
        const maxAge = Number(/Max-Age=(\d+)/i.exec(cookie)?.[1]);
        if (renewable) expect(maxAge).toBeGreaterThan(7 * 3600);
        else expect(maxAge).toBeLessThanOrEqual(lifetime);
        return cookie.split(";")[0];
      };
      const sessionExpiry = async (cookie: string) => {
        const { session } = await authenticate(cookie);
        const [row] = await db.execute(
          sql`SELECT extract(epoch FROM expires_at)::float AS expires FROM onesa_factory_sessions WHERE session_id=${session.sessionId}::uuid`,
        );
        return Number(row.expires) - Date.now() / 1000;
      };

      let cookie = await signIn();
      const fromSignIn = live;
      // Only the sign-in token starts inside the 30-second renewal window.
      // Even a request that reads the row after the first rotation must see
      // a fresh token, not a second token that already needs renewal.
      lifetime = 240;
      const together = await Promise.all(Array.from({ length: 5 }, () => authenticate(cookie)));
      expect(together.every(({ user }) => user.id === local.id && !user.onesaAccessPending)).toBe(true);
      expect(renewals).toEqual([fromSignIn]);
      const rotated = live;
      await authenticate(cookie); // Deterministically exercise the late reader too.
      expect(renewals).toEqual([fromSignIn]);

      // Move only the application clock into the next renewal window. Keep
      // the issuer delay and PostgreSQL transactions on real timers.
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        vi.setSystemTime(Date.now() + 220_000);
        await authenticate(cookie);
        expect(renewals).toEqual([fromSignIn, rotated]);
        // A fresh four-minute token needs no renewal, and the session runs for eight hours.
        expect(await sessionExpiry(cookie)).toBeGreaterThan(7.9 * 3600);
        expect(renewals).toHaveLength(2);
        expect(reused).toBe(false);

        // Signing out revokes the current refresh token.
        const current = live;
        await sdk.revokeRequestSession({ headers: { cookie } } as express.Request);
        expect(revoked).toEqual([current]);
        await expect(authenticate(cookie)).rejects.toThrow();
      } finally {
        vi.useRealTimers();
      }

      // Identity refuses the renewal (account disabled or access revoked): the session ends.
      lifetime = 20;
      cookie = await signIn();
      const { session: refusedSession } = await authenticate(cookie);
      refuse = true;
      await expect(authenticate(cookie)).rejects.toThrow();
      const [gone] = await db.execute(
        sql`SELECT 1 FROM onesa_factory_sessions WHERE session_id=${refusedSession.sessionId}::uuid`,
      );
      expect(gone).toBeUndefined();
      expect(revoked).toContain(live);
      refuse = false;

      const sessionRow = async (sessionId?: string) =>
        (
          await db.execute(
            sql`SELECT 1 FROM onesa_factory_sessions WHERE session_id=${sessionId}::uuid`,
          )
        )[0];
      // An administrator changes the member's access (approval, role, disable or
      // revoked sessions): Factory ends the Onesa session and revokes its token.
      lifetime = 240;
      cookie = await signIn();
      const { session: changed } = await authenticate(cookie);
      const held = live;
      await changeUserAccess(local.id, { role: "operator" });
      expect(revoked).toContain(held);
      expect(await sessionRow(changed.sessionId)).toBeUndefined();
      await expect(authenticate(cookie)).rejects.toThrow();

      // Any other change to the account ends the session at its next request.
      cookie = await signIn();
      const { session: stale } = await authenticate(cookie);
      const staleToken = live;
      await db.execute(
        sql`UPDATE users SET auth_version=auth_version+1 WHERE id=${local.id}`,
      );
      await expect(authenticate(cookie)).rejects.toThrow();
      expect(revoked).toContain(staleToken);
      expect(await sessionRow(stale.sessionId)).toBeUndefined();

      // Sessions that simply expire are removed, and their tokens revoked, when
      // the next sign-in starts.
      cookie = await signIn();
      const { session: expired } = await authenticate(cookie);
      const expiredToken = live;
      await db.execute(
        sql`UPDATE onesa_factory_sessions SET expires_at=now()-interval '1 second' WHERE session_id=${expired.sessionId}::uuid`,
      );
      await request("/api/auth/onesa/start", "", { returnTo: "#/monitoring" });
      expect(await sessionRow(expired.sessionId)).toBeUndefined();
      await vi.waitFor(() => expect(revoked).toContain(expiredToken));

      // Identity administrators cannot renew without a fresh factor, so Factory
      // keeps their five-minute session and revokes the unused refresh token.
      identityRole = "admin";
      mfaTime = Math.floor(Date.now() / 1000);
      lifetime = 240;
      const before = renewals.length;
      cookie = await signIn(false);
      expect(revoked).toContain(live);
      expect(await sessionExpiry(cookie)).toBeLessThanOrEqual(240);
      expect(renewals).toHaveLength(before);
    });
  },
);
