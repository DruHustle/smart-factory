import { useState } from "react";
import { Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { safeSessionStorage } from "@/lib/storage";
import { demoHref } from "@/lib/visitor-demo";
import { EntryShell } from "@/components/EntryShell";

/** Read by the sign-in screen after "Check again" ends an approved session. */
export const ACCESS_CHECK_KEY = "smart-factory:access-check";

type PendingAccessProps = {
  email?: string | null;
  identityRole?: "user" | "admin";
  /**
   * Re-reads the account and resolves true while it still waits. Approval
   * ends this session, so the app opens sign-in instead.
   */
  onCheck: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
};

/**
 * A signed-in Onesa account that this factory has not approved yet. It reads
 * nothing but the account itself and always offers a next step.
 */
export function PendingAccess({
  email,
  identityRole,
  onCheck,
  onSignOut,
}: PendingAccessProps) {
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  async function check() {
    setChecking(true);
    safeSessionStorage.setItem(ACCESS_CHECK_KEY, "1");
    let waiting = true;
    try {
      waiting = await onCheck();
      if (waiting)
        setCheckedAt(
          new Date().toLocaleTimeString(undefined, {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
    } catch {
      setCheckedAt("failed");
    } finally {
      // Sign-in reads the marker once when the approved session has ended.
      if (waiting) safeSessionStorage.removeItem(ACCESS_CHECK_KEY);
      setChecking(false);
    }
  }
  return (
    <EntryShell>
      <div className="entry-heading">
        <Clock3 aria-hidden="true" className="size-9 text-primary" />
        <h1>Your access is waiting for approval</h1>
        <p>
          You’re signed in, but a Factory administrator must approve your access
          before you can see this factory’s equipment, alerts and readings.
        </p>
        {identityRole === "admin" && (
          <p>
            Your Onesa account has administrator rights. This factory still
            needs an existing Factory administrator to approve you.
          </p>
        )}
      </div>
      <div>
        <p className="text-muted-foreground">Signed in as</p>
        <p className="entry-notice mt-1 font-medium break-all">{email}</p>
      </div>
      <div>
        <h2>What happens next</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-muted-foreground">
          <li>Send this email address to your Factory administrator.</li>
          <li>They approve you in Administration, under Users &amp; access.</li>
          <li>
            Choose Check again. If you’re approved, you sign in once more and
            the factory opens.
          </li>
        </ol>
      </div>
      <p role="status" aria-live="polite" className="min-h-6">
        {checking
          ? "Checking your access…"
          : checkedAt === "failed"
            ? "We couldn’t check your access. Check your connection and try again."
            : checkedAt
              ? `Still waiting for approval (checked at ${checkedAt}).`
              : ""}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          type="button"
          data-entry="primary"
          className="flex-1"
          disabled={checking}
          onClick={() => void check()}
        >
          Check again
        </Button>
        <Button
          type="button"
          variant="outline"
          data-entry="outline"
          className="flex-1"
          disabled={checking}
          onClick={() => void onSignOut()}
        >
          Sign out
        </Button>
      </div>
      <div>
        <p className="text-muted-foreground">
          Not part of a factory yet? You can try the demo with sample data.
        </p>
        {/* A full page load: the demo is its own document without an account. */}
        <nav aria-label="Demo" className="entry-links">
          <a href={demoHref()}>Explore the demo</a>
        </nav>
      </div>
    </EntryShell>
  );
}
