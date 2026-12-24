import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { userFacingApiError } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { hostedWorkspace, identityRecovery } from "@/lib/portal-account";
import { EntryShell } from "@/components/EntryShell";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const policy = trpc.auth.passwordResetPolicy.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  const emailDelivery = policy.data?.delivery === "email";
  const request = trpc.auth.requestPasswordReset.useMutation();
  if (hostedWorkspace)
    return (
      <EntryShell>
        <div className="entry-heading">
          <h1>Reset your password</h1>
          <p>
            Open the sign-in screen, then choose Forgot password to reset your
            password securely.
          </p>
        </div>
        <Button asChild data-entry="primary">
          <a href={identityRecovery}>Open sign-in</a>
        </Button>
        <Button asChild variant="outline" data-entry="outline">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </EntryShell>
    );
  return (
    <EntryShell>
      <div className="entry-heading">
        <h1>Forgot password?</h1>
        <p>
          {policy.isPending
            ? "Checking password recovery…"
            : policy.isError
              ? "Password recovery is temporarily unavailable."
              : emailDelivery
                ? "Enter your account email to request a password reset link."
                : "Request help from your factory administrator."}
        </p>
      </div>
      {submitted ? (
        <div className="grid gap-4 text-muted-foreground">
          <p role="status">
            {emailDelivery
              ? "If this address belongs to an active individual account, a password reset link will be requested. A successful request does not confirm email delivery. The link expires after 30 minutes and can be used once."
              : "If this address belongs to an active individual account, its administrator can review your request. After verifying your identity, they will provide a temporary password through your approved private channel. It expires after 30 minutes and must be changed at sign-in."}
          </p>
          {emailDelivery && (
            <p>
              Check your inbox and spam folder. If no message arrives, ask your
              factory administrator to review Password help in Administration →
              Users & access.
            </p>
          )}
          <p>
            Recently requested an account? An administrator must approve it
            first. Password reset does not activate a pending registration.
          </p>
          <Button
            type="button"
            variant="outline"
            data-entry="outline"
            className="text-foreground"
            onClick={() => {
              setSubmitted(false);
              setError("");
            }}
          >
            Use a different email
          </Button>
        </div>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            try {
              await request.mutateAsync({
                email: email.trim().toLowerCase(),
              });
              setSubmitted(true);
            } catch (cause) {
              setError(
                userFacingApiError(
                  cause,
                  "Your recovery request could not be sent. Check your connection and try again.",
                ),
              );
            }
          }}
        >
          {policy.isError && (
            <div role="alert" className="entry-notice grid gap-3">
              <p>Password recovery is temporarily unavailable.</p>
              <Button
                type="button"
                variant="outline"
                data-entry="outline"
                onClick={() => void policy.refetch()}
              >
                Try again
              </Button>
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="recovery-email">Account email</Label>
            <Input
              id="recovery-email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={320}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="entry-notice">
              {error}
            </p>
          )}
          <Button
            data-entry="primary"
            type="submit"
            disabled={request.isPending || policy.isPending || policy.isError}
          >
            {request.isPending
              ? "Sending request…"
              : emailDelivery
                ? "Send reset link"
                : "Request password help"}
          </Button>
        </form>
      )}
      <Button asChild variant="outline" data-entry="outline">
        <Link href="/login">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to login
        </Link>
      </Button>
    </EntryShell>
  );
}
