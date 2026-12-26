import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Link, Route, Router as WouterRouter } from "wouter";
import { AppRouter, RouteLoading, useHashPath } from "@/App";
import DashboardLayout from "@/components/DashboardLayout";
import { DemoBar } from "@/components/DemoBar";
import ErrorBoundary from "@/components/ErrorBoundary";
import { RuntimeCapabilities } from "@/components/RuntimeBoundary";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthContext } from "@/contexts/AuthContext";
import type { PublicUser } from "@/lib/api-auth";
import { useWorkspaceLocation } from "@/lib/hashLocation";
import { demoRoute, demoSignInHref, onAccountNeeded } from "@/lib/visitor-demo";
import { visitor } from "./state";

const DemoProductPassport = lazy(() => import("@/pages/DemoProductPassport"));

const epoch = new Date(0);
/** A role for the screens only. It has no session, and no service ever sees it. */
const user: PublicUser = {
  id: visitor.id,
  openId: "demo-visitor",
  name: visitor.name,
  email: visitor.email,
  loginMethod: null,
  role: visitor.role,
  disabledAt: null,
  passwordChangeRequired: false,
  temporaryCredentialExpiresAt: null,
  temporaryCredentialUsedAt: null,
  createdAt: epoch,
  updatedAt: epoch,
  lastSignedIn: epoch,
  access: {
    demoOnly: true,
    canSwitchData: false,
    workspaceView: "configured",
    canOperate: true,
    canEngineer: true,
    canAdminister: false,
  },
};
const toSignIn = () => window.location.assign(demoSignInHref);
const session = {
  user,
  isLoading: false,
  isAuthenticated: false,
  login: async () => {
    toSignIn();
    return { success: false };
  },
  logout: async () => toSignIn(),
  refreshUser: async () => user,
};
const capabilities = [
  "ot-incident-review-v1",
  "ot-follow-up-actions-v1",
  "ot-operations-v1",
];

/** Sign-in, sign-up and password pages always open on the ordinary site. */
function LeaveDemo({ location }: { location: string }) {
  const href = `/#${location}`;
  useEffect(() => window.location.replace(href), [href]);
  return (
    <main className="p-6">
      <a className="underline" href={href}>
        Continue to your account
      </a>
    </main>
  );
}

function NeedsAccount() {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-lg space-y-4 rounded-lg border bg-card p-8 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <LockKeyhole aria-hidden="true" className="size-6" />
        </span>
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-2xl font-semibold focus:outline-none"
        >
          This page needs an account
        </h1>
        <p className="leading-relaxed text-muted-foreground">
          Sign in to use it with your own factory. The demo covers the overview,
          equipment, monitoring, alerts and analytics.
        </p>
        <div className="flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild>
            <a href={demoSignInHref}>Sign in</a>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Back to the overview</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function AccountNeededDialog() {
  const [action, setAction] = useState<string | null>(null);
  useEffect(() => onAccountNeeded(setAction), []);
  return (
    <Dialog open={!!action} onOpenChange={(open) => !open && setAction(null)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>This needs an account</DialogTitle>
          <DialogDescription>
            {action} needs an account with your own factory.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setAction(null)}>
            Keep exploring
          </Button>
          <Button asChild>
            <a href={demoSignInHref}>Sign in</a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DemoRoutes() {
  const [location] = useWorkspaceLocation();
  const route = demoRoute(location);
  if (route === "account") return <LeaveDemo location={location} />;
  if (route === "passport")
    return (
      <WouterRouter hook={useHashPath}>
        <DemoBar />
        <Suspense fallback={<RouteLoading />}>
          <Route
            path="/passport/demo/:encoded"
            component={DemoProductPassport}
          />
        </Suspense>
      </WouterRouter>
    );
  if (route === "needs-account")
    return (
      <WouterRouter hook={useHashPath}>
        <DashboardLayout>
          <NeedsAccount />
        </DashboardLayout>
      </WouterRouter>
    );
  return <AppRouter />;
}

export default function DemoApp() {
  return (
    <ErrorBoundary>
      <RuntimeCapabilities.Provider value={capabilities}>
        <AuthContext.Provider value={session}>
          <TooltipProvider>
            <Toaster />
            <DemoRoutes />
            <AccountNeededDialog />
          </TooltipProvider>
        </AuthContext.Provider>
      </RuntimeCapabilities.Provider>
    </ErrorBoundary>
  );
}
