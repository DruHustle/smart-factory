/** Sign-in for hosted workspaces (Onesa account) and local installations. */

import {
  hostedWorkspace,
  identityRegistration,
  launchFromAccount,
  rememberRegistration,
  resumeRegistration,
} from "@/lib/portal-account";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Mail, Eye, EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { safeSessionStorage } from "@/lib/storage";
import { userFacingApiError } from "@/lib/errors";
import { DEMO_ACCOUNTS, type DemoAccount } from "../../../shared/demo-accounts";
import { onesaAvailable, startOnesa } from "@/lib/api-auth";
import { ACCESS_CHECK_KEY } from "@/components/PendingAccess";
import { EntryShell } from "@/components/EntryShell";

const DEMO_ACCOUNT_CACHE_KEY = "smart-factory:demo-account-shortcuts:v1";
const BUILD_ENABLES_DEMO_ACCOUNTS =
  import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS === "true";
type DemoAccountShortcut = DemoAccount;

function cachedDemoAccounts(): DemoAccountShortcut[] {
  try {
    const parsed: unknown = JSON.parse(
      safeSessionStorage.getItem(DEMO_ACCOUNT_CACHE_KEY) ?? "[]",
    );
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is DemoAccountShortcut =>
      Boolean(
        item &&
        typeof item === "object" &&
        typeof item.label === "string" &&
        typeof item.email === "string" &&
        typeof item.password === "string" &&
        typeof item.description === "string" &&
        ["admin", "viewer", "operator", "engineer"].includes(String(item.role)),
      ),
    );
  } catch {
    return [];
  }
}

function initialDemoAccounts(): DemoAccountShortcut[] {
  const cached = cachedDemoAccounts();
  if (cached.length) return cached;
  return BUILD_ENABLES_DEMO_ACCOUNTS ? DEMO_ACCOUNTS : [];
}

export default function Login() {
  const { login } = useAuth();
  const [, navigate] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedDemo, setSelectedDemo] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [onesaEnabled, setOnesaEnabled] = useState<boolean | null>(null);
  const onesaResult = new URLSearchParams(
    window.location.hash.split("?")[1] || "",
  ).get("onesa");
  // Set by the pending-access screen when "Check again" ended the session.
  const [accessChecked] = useState(() => {
    const checked = safeSessionStorage.getItem(ACCESS_CHECK_KEY) === "1";
    safeSessionStorage.removeItem(ACCESS_CHECK_KEY);
    return checked;
  });
  useEffect(() => {
    let active = true;
    void onesaAvailable()
      .then((enabled) => {
        if (active) setOnesaEnabled(enabled);
      })
      .catch(() => {
        if (active) setOnesaEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (onesaEnabled && (resumeRegistration() || launchFromAccount()))
      void signInWithOnesa();
  }, [onesaEnabled]);

  async function signInWithOnesa(link = false) {
    setError("");
    setIsLoading(true);
    try {
      await startOnesa(link ? { email: email.trim(), password } : undefined);
    } catch {
      setError(
        "Sign-in could not be completed. Check your details and try again.",
      );
      setIsLoading(false);
    }
  }
  const [lastConfirmedDemoAccounts, setLastConfirmedDemoAccounts] = useState<
    DemoAccountShortcut[]
  >(() => (hostedWorkspace ? [] : initialDemoAccounts()));
  const demoAccountsQuery = trpc.auth.demoAccounts.useQuery(undefined, {
    enabled: !hostedWorkspace,
    retry: 3,
    retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 5_000),
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
  useEffect(() => {
    if (!demoAccountsQuery.data) return;
    setLastConfirmedDemoAccounts(demoAccountsQuery.data);
    if (demoAccountsQuery.data.length)
      safeSessionStorage.setItem(
        DEMO_ACCOUNT_CACHE_KEY,
        JSON.stringify(demoAccountsQuery.data),
      );
    else safeSessionStorage.removeItem(DEMO_ACCOUNT_CACHE_KEY);
  }, [demoAccountsQuery.data]);
  const demoAccounts = hostedWorkspace
    ? []
    : (demoAccountsQuery.data ?? lastConfirmedDemoAccounts);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hostedWorkspace && !selectedDemo) {
      if (onesaEnabled && onesaResult === "link") await signInWithOnesa(true);
      return;
    }
    setError("");
    setIsLoading(true);

    try {
      const result = await login(email.trim().toLowerCase(), password);
      if (result.success) {
        toast.success("Login successful!");
        navigate("/");
      } else {
        setError(result.error || "Sign-in could not be completed. Try again.");
      }
    } catch (cause) {
      setError(
        userFacingApiError(
          cause,
          "Sign-in is temporarily unavailable. Check your connection and try again.",
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemoCredentials = (demoEmail: string, demoPassword: string) => {
    setSelectedDemo(true);
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError("");
    toast.info("Demo credentials filled");
  };

  return (
    <EntryShell brandIsHeading>
      <div className="entry-heading">
        <h2>Sign in</h2>
        <p>
          {hostedWorkspace
            ? "Use your Onesa account to open your factory."
            : "Use your Factory account to open this workspace."}
        </p>
      </div>

      {accessChecked && !onesaResult && (
        <p role="status" className="entry-notice">
          Your access may have been approved. Sign in again to open the factory.
        </p>
      )}
      {onesaResult && (
        <p role="status" className="entry-notice">
          {onesaResult === "link"
            ? "This email already has a Factory account. Enter its email and password below, then link it to your shared account."
            : onesaResult === "mfa"
              ? "Your Factory administrator role requires a recent second factor. Sign in to continue."
              : onesaResult === "verify"
                ? "Confirm your email address first. Open the link in our email, then sign in again."
                : onesaResult === "denied"
                  ? "Onesa did not open Factory for this account. If you have just signed up, confirm your email address first. Otherwise, try again in a few minutes or ask your Factory administrator."
                  : "Sign-in did not complete. Try again."}
        </p>
      )}
      {hostedWorkspace && error && (
        <p role="alert" className="entry-notice">
          {error}
        </p>
      )}
      {hostedWorkspace && onesaEnabled === false && (
        <p role="status" className="entry-notice">
          Sign-in is unavailable right now, so the factory stays locked until we
          can verify your account. Try again in a few minutes.
        </p>
      )}

      {(hostedWorkspace || onesaEnabled) && (
        <div className="grid gap-3">
          <Button
            type="button"
            data-entry="primary"
            disabled={isLoading}
            onClick={() => void signInWithOnesa()}
          >
            {hostedWorkspace ? "Sign in" : "Sign in with Onesa"}
          </Button>
          {hostedWorkspace && onesaEnabled === false && (
            <Button
              type="button"
              variant="outline"
              data-entry="outline"
              disabled={isLoading}
              onClick={() => {
                setOnesaEnabled(null);
                void onesaAvailable()
                  .then(setOnesaEnabled)
                  .catch(() => setOnesaEnabled(false));
              }}
            >
              Retry sign-in
            </Button>
          )}
          {!hostedWorkspace && onesaResult === "link" && (
            <Button
              type="button"
              variant="outline"
              data-entry="outline"
              disabled={isLoading || !email || !password}
              onClick={() => void signInWithOnesa(true)}
            >
              Link existing Factory account
            </Button>
          )}
        </div>
      )}

      {(!hostedWorkspace ||
        selectedDemo ||
        (onesaEnabled && onesaResult === "link")) && (
        <form onSubmit={handleLogin} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <div className="relative">
              <Mail
                aria-hidden="true"
                className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="email"
                readOnly={hostedWorkspace && selectedDemo}
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={320}
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10"
                required
                aria-describedby={error ? "login-error" : undefined}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="password"
                readOnly={hostedWorkspace && selectedDemo}
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-10 pr-12"
                required
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? (
                  <EyeOff aria-hidden="true" className="size-4" />
                ) : (
                  <Eye aria-hidden="true" className="size-4" />
                )}
              </button>
            </div>
          </div>
          {!hostedWorkspace && error && (
            <div
              id="login-error"
              role="alert"
              className="entry-notice space-y-2"
            >
              <p>{error}</p>
              <p>
                If you requested an account, an administrator must approve it
                before you can sign in. Password reset does not approve a
                pending registration.
              </p>
            </div>
          )}
          <Button type="submit" data-entry="primary" disabled={isLoading}>
            {isLoading
              ? "Signing in…"
              : hostedWorkspace && !selectedDemo
                ? "Link existing Factory account"
                : "Sign in"}
          </Button>
        </form>
      )}

      <Button asChild variant="outline" data-entry="outline">
        {hostedWorkspace ? (
          <a href={identityRegistration("user")} onClick={rememberRegistration}>
            Sign up
          </a>
        ) : (
          <Link href="/register">Register</Link>
        )}
      </Button>

      <nav aria-label="Account help" className="entry-links">
        <Link href="/forgot-password">Forgot password?</Link>
        {hostedWorkspace && (
          <a
            href={identityRegistration("admin")}
            onClick={rememberRegistration}
          >
            Request administrator access
          </a>
        )}
        {hostedWorkspace && <a href="/">Back to Onesa Factory home</a>}
      </nav>

      {demoAccountsQuery.isLoading && demoAccounts.length === 0 && (
        <p className="text-sm text-muted-foreground" role="status">
          Loading demo accounts…
        </p>
      )}
      {demoAccounts.length > 0 && (
        <div className="grid gap-3 border-t border-white/15 pt-5">
          <p className="text-sm text-muted-foreground">
            Demo accounts: choose one to fill in the form.
          </p>
          <div
            className="entry-demo grid grid-cols-4 gap-1.5 sm:gap-2"
            role="group"
            aria-label="Demo accounts"
          >
            {demoAccounts.map((account) => (
              <Button
                key={account.role}
                type="button"
                variant="outline"
                data-entry="outline"
                onClick={() =>
                  fillDemoCredentials(account.email, account.password)
                }
                className="min-w-0 px-0.5 text-sm"
                title={account.description}
              >
                {account.label.replace(/^Demo\s+/i, "")}
              </Button>
            ))}
          </div>
        </div>
      )}
    </EntryShell>
  );
}
