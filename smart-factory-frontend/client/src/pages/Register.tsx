/** Registration: an Onesa account when hosted, an approval request locally. */

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Mail, User, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { userFacingApiError } from "@/lib/errors";
import { FirstAdministratorHelp } from "@/components/FirstAdministratorHelp";
import {
  hostedWorkspace,
  identityRegistration,
  rememberRegistration,
} from "@/lib/portal-account";
import { EntryShell } from "@/components/EntryShell";

const REQUESTED_ROLES = [
  "Administrator",
  "Engineer",
  "Operator",
  "Viewer",
] as const;
type RequestedRole = (typeof REQUESTED_ROLES)[number];

export default function Register() {
  const policy = trpc.auth.registrationPolicy.useQuery();
  const request = trpc.auth.requestRegistration.useMutation();
  const [, navigate] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [organization, setOrganization] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [requestedRole, setRequestedRole] = useState<RequestedRole | null>(
    null,
  );
  const [submitted, setSubmitted] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!requestedRole) {
      setError("Choose the role you would like to request.");
      return;
    }
    const requestDetails = `Requested role: ${requestedRole}${jobTitle.trim() ? ` · Job title: ${jobTitle.trim()}` : ""}`;
    if (requestDetails.length > 255) {
      setError(
        "Shorten your job title so your requested role and title fit in the request.",
      );
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError(
        "The password is too long. Use at most 72 UTF-8 bytes; accented characters and emoji can use more than one byte.",
      );
      return;
    }
    if (name.trim().length < 2 || organization.trim().length < 2) {
      setError(
        "Enter a full name and factory or organization of at least two characters each.",
      );
      return;
    }
    setIsLoading(true);

    try {
      await request.mutateAsync({
        email: email.trim().toLowerCase(),
        password,
        name: name.trim(),
        organization: organization.trim(),
        // The existing request detail is shown to the approving administrator.
        // This is a preference only; the server never assigns privileges from it.
        jobTitle: requestDetails,
      });
      setPassword("");
      setSubmitted(true);
    } catch (cause) {
      setError(
        userFacingApiError(
          cause,
          "Your request could not be sent. Check your connection and try again.",
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (hostedWorkspace)
    return (
      <EntryShell>
        <div className="entry-heading">
          <h1>Create your account</h1>
          <p>
            You sign up with an Onesa account. A Factory administrator then
            approves the access your work needs.
          </p>
        </div>
        <section aria-labelledby="join-workspace" className="grid gap-3">
          <div>
            <h2 id="join-workspace">Join your factory’s workspace</h2>
            <p className="text-muted-foreground">
              For operators, technicians and engineers whose factory already
              uses Onesa Factory.
            </p>
          </div>
          <Button asChild data-entry="primary">
            <a
              href={identityRegistration("user")}
              onClick={rememberRegistration}
            >
              Sign up
            </a>
          </Button>
        </section>
        <section
          aria-labelledby="set-up-workspace"
          className="grid gap-3 border-t border-white/15 pt-6"
        >
          <div>
            <h2 id="set-up-workspace">Set up Onesa Factory for your company</h2>
            <p className="text-muted-foreground">
              For the person who will manage access for this factory. Requests
              are reviewed before administrator access is granted.
            </p>
          </div>
          <Button asChild variant="outline" data-entry="outline">
            <a
              href={identityRegistration("admin")}
              onClick={rememberRegistration}
            >
              Request administrator access
            </a>
          </Button>
        </section>
        <p className="entry-links items-center">
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </EntryShell>
    );

  if (!requestedRole)
    return (
      <EntryShell>
        <div className="entry-heading">
          <h1>Choose a role</h1>
          <p>
            Select the role you need. An administrator reviews your request and
            assigns access.
          </p>
        </div>
        <div
          className="grid grid-cols-2 gap-3"
          role="group"
          aria-label="Requested role"
        >
          {REQUESTED_ROLES.map((role) => (
            <Button
              key={role}
              type="button"
              variant="outline"
              data-entry="outline"
              className="min-w-0 px-2"
              onClick={() => setRequestedRole(role)}
            >
              {role}
            </Button>
          ))}
        </div>
        <nav aria-label="Account help" className="entry-links">
          <a
            href={identityRegistration("admin")}
            onClick={rememberRegistration}
          >
            Request administrator access
          </a>
          <Link href="/login">Back to login</Link>
        </nav>
      </EntryShell>
    );

  if (policy.isLoading)
    return (
      <EntryShell>
        <p role="status">Checking account registration…</p>
      </EntryShell>
    );
  if (!policy.data?.enabled)
    return (
      <EntryShell>
        <div className="entry-heading">
          <h1>Account access</h1>
          <p>
            {policy.error
              ? "Unable to check account registration. Try again shortly."
              : "Ask your factory administrator to create your account."}
          </p>
        </div>
        {policy.error && (
          <Button
            data-entry="primary"
            onClick={() => void policy.refetch()}
            disabled={policy.isFetching}
          >
            {policy.isFetching ? "Checking…" : "Try again"}
          </Button>
        )}
        <FirstAdministratorHelp />
        <Button
          variant="outline"
          data-entry="outline"
          onClick={() => navigate("/login")}
        >
          Back to login
        </Button>
      </EntryShell>
    );

  if (submitted)
    return (
      <EntryShell>
        <div className="entry-heading">
          <h1>Request received</h1>
          <p>
            For security, we give the same confirmation for every address. An
            administrator will review eligible requests. You can sign in after
            approval.
          </p>
        </div>
        <div className="grid gap-3 text-muted-foreground">
          <p>
            This confirmation does not mean your account is active. Ask your
            factory administrator to review your request in Administration →
            Users & access. After approval, sign in with the password from your
            original account request. Submitting the form again does not change
            that password.
          </p>
          <p>
            Your administrator can approve access without knowing your password.
            Ask them to confirm when the review is complete; this page does not
            confirm an approval email was sent.
          </p>
          <p>
            Already had an account? Registration does not change its password.
            Use{" "}
            <Link
              href="/forgot-password"
              className="text-foreground underline underline-offset-4"
            >
              Forgot password
            </Link>{" "}
            to recover access.
          </p>
        </div>
        <FirstAdministratorHelp />
        <Button data-entry="primary" onClick={() => navigate("/login")}>
          Back to login
        </Button>
      </EntryShell>
    );

  return (
    <EntryShell>
      <div className="entry-heading">
        <h1>Request an account</h1>
        <p>Need personal access? Register for administrator approval.</p>
      </div>
      <div className="entry-notice flex flex-wrap items-center justify-between gap-x-3">
        <span>
          Requested role: <strong>{requestedRole}</strong>
        </span>
        <span className="entry-links">
          <button type="button" onClick={() => setRequestedRole(null)}>
            Change role
          </button>
        </span>
      </div>
      <form onSubmit={handleRegister} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="name">Full name</Label>
          <div className="relative">
            <User
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="name"
              type="text"
              autoComplete="name"
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="pl-10"
              required
              minLength={2}
              maxLength={255}
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail
              aria-hidden="true"
              className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={320}
              placeholder="name@factory.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10"
              required
            />
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="organization">Factory or organization</Label>
          <Input
            id="organization"
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            minLength={2}
            maxLength={255}
            required
            autoComplete="organization"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="job-title">Job title (optional)</Label>
          <Input
            id="job-title"
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            maxLength={
              255 - "Requested role: Administrator · Job title: ".length
            }
            autoComplete="organization-title"
          />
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
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Create a secure password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 pr-12"
              minLength={12}
              maxLength={72}
              required
              aria-describedby="registration-password-guidance"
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
          <p
            id="registration-password-guidance"
            className="text-sm text-muted-foreground"
          >
            Use 12 to 72 characters. Accented letters and emoji count as more
            than one.
          </p>
        </div>
        {error && (
          <p role="alert" className="entry-notice">
            {error}
          </p>
        )}
        <Button type="submit" data-entry="primary" disabled={isLoading}>
          {isLoading ? "Sending request…" : "Request approval"}
        </Button>
      </form>
      <p className="entry-links items-center">
        Already have an account?{" "}
        <button type="button" onClick={() => navigate("/login")}>
          Sign In
        </button>
      </p>
      <FirstAdministratorHelp />
    </EntryShell>
  );
}
