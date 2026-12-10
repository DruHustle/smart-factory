import { useState } from "react";
import { Clock3, Factory } from "lucide-react";
import { Button } from "@/components/ui/button";
import { safeSessionStorage } from "@/lib/storage";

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
    <main className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground sm:p-6">
      <section
        className="w-full max-w-lg space-y-5 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm sm:p-8"
        aria-labelledby="factory-access-heading"
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Factory aria-hidden="true" className="size-4" />
          </span>
          Smart Factory
        </div>
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            <Clock3 aria-hidden="true" className="size-3.5" />
            Waiting for approval
          </p>
          <h1 id="factory-access-heading" className="text-2xl font-semibold">
            Your access is waiting for approval
          </h1>
          <p className="text-muted-foreground">
            You’re signed in, but a Factory administrator must approve your
            access before you can see this factory’s equipment, alerts and
            readings.
          </p>
          {identityRole === "admin" && (
            <p className="text-sm">
              Your Onesa account has administrator rights. This factory still
              needs an existing Factory administrator to approve you.
            </p>
          )}
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Signed in as</p>
          <p className="mt-1 rounded-md bg-muted px-3 py-2 font-medium break-all">
            {email}
          </p>
        </div>
        <div>
          <h2 className="text-sm font-semibold">What happens next</h2>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Send this email address to your Factory administrator.</li>
            <li>
              They approve you in Administration, under Users &amp; access.
            </li>
            <li>
              Choose Check again. If you’re approved, you sign in once more and
              the factory opens.
            </li>
          </ol>
        </div>
        <p role="status" aria-live="polite" className="min-h-5 text-sm">
          {checking
            ? "Checking your access…"
            : checkedAt === "failed"
              ? "We couldn’t check your access. Check your connection and try again."
              : checkedAt
                ? `Still waiting for approval (checked at ${checkedAt}).`
                : ""}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            className="min-h-11 flex-1"
            disabled={checking}
            onClick={() => void check()}
          >
            Check again
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1"
            disabled={checking}
            onClick={() => void onSignOut()}
          >
            Sign out
          </Button>
        </div>
      </section>
    </main>
  );
}
