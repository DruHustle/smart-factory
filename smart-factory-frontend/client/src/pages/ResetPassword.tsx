import { useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "wouter";
import { CheckCircle2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  clearPasswordResetToken,
  passwordResetSnapshot,
  subscribePasswordResetLink,
} from "@/lib/password-recovery-link";
import { EntryShell } from "@/components/EntryShell";

export default function ResetPassword() {
  const { token, revision } = useSyncExternalStore(
    subscribePasswordResetLink,
    passwordResetSnapshot,
    passwordResetSnapshot,
  );
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);
  const reset = trpc.auth.resetPassword.useMutation();
  const { refreshUser } = useAuth();
  useEffect(() => () => clearPasswordResetToken(), []);
  useEffect(() => {
    setNewPassword("");
    setConfirmation("");
    setError("");
    setComplete(false);
  }, [revision]);

  return (
    <EntryShell>
      <div className="entry-heading">
        {complete && (
          <CheckCircle2 aria-hidden="true" className="size-9 text-primary" />
        )}
        <h1>{complete ? "Password reset" : "Reset your password"}</h1>
        <p>
          {complete
            ? "Sign in with your new password."
            : "Choose a new password for your Onesa Factory account."}
        </p>
      </div>
      {complete ? (
        <p role="status" className="entry-notice">
          Your password has been updated and previous sessions have been signed
          out.
        </p>
      ) : !token ? (
        <p role="alert" className="entry-notice">
          This reset link is missing or invalid. Request a new link to continue.
        </p>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            if (newPassword !== confirmation) {
              setError("The passwords do not match.");
              return;
            }
            if (new TextEncoder().encode(newPassword).length > 72) {
              setError("The password is too long. Use fewer characters.");
              return;
            }
            try {
              await reset.mutateAsync({ token, newPassword });
              if (passwordResetSnapshot().revision !== revision) return;
              clearPasswordResetToken();
              setNewPassword("");
              setConfirmation("");
              setComplete(true);
              void refreshUser().catch(() => undefined);
            } catch (cause) {
              if (passwordResetSnapshot().revision !== revision) return;
              setError(
                cause instanceof Error
                  ? cause.message
                  : "The reset could not be completed. Request a new link and try again.",
              );
            }
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
              required
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              aria-describedby="password-guidance"
            />
            <p id="password-guidance" className="text-sm text-muted-foreground">
              Use at least 12 characters and a password you have not used for
              this account.
            </p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={72}
              required
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="entry-notice">
              {error}
            </p>
          )}
          <Button type="submit" data-entry="primary" disabled={reset.isPending}>
            {reset.isPending ? "Resetting password…" : "Reset password"}
          </Button>
        </form>
      )}
      {!complete && (
        <Button asChild variant="outline" data-entry="outline">
          <Link href="/forgot-password">Request a new reset link</Link>
        </Button>
      )}
      <Button
        asChild
        variant={complete ? "default" : "ghost"}
        data-entry={complete ? "primary" : undefined}
      >
        <a href="/#/login">Back to sign in</a>
      </Button>
    </EntryShell>
  );
}
