import { hostedWorkspace, identityRecovery } from "./lib/portal-account";
import { lazy, Suspense, useEffect } from "react";
import { Analytics } from "@vercel/analytics/react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import {
  useParams,
  Redirect,
  Route,
  Switch,
  Router as WouterRouter,
} from "wouter";
import {
  useWorkspaceHash,
  useWorkspaceLocation as useHashLocation,
} from "@/lib/hashLocation";
import ErrorBoundary from "./components/ErrorBoundary";
import { RuntimeBoundary } from "./components/RuntimeBoundary";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import DashboardLayout from "./components/DashboardLayout";
import { canAdministerUsers, canViewEngineering } from "@/lib/access";
import { filterPasswordRecoveryAnalytics } from "@/lib/password-recovery-link";
import { safeReturnPath } from "@shared/onesa-return-path";

const Inventory = lazy(() => import("./pages/Inventory"));
const IndustrialConnectivity = lazy(
  () => import("./pages/IndustrialConnectivity"),
);
const ItemWorkspace = lazy(() => import("./pages/ItemWorkspace"));
const Cybersecurity = lazy(() => import("./pages/Cybersecurity"));
const EquipmentView = lazy(() => import("./pages/EquipmentView"));
const FactoryModels = lazy(() => import("./pages/FactoryModels"));
const FactoryLayouts = lazy(() => import("./pages/FactoryLayouts"));
const DemoSandbox = lazy(() => import("./pages/DemoSandbox"));
const OnesaIntegration = lazy(() => import("./pages/OnesaIntegration"));
const Demonstration = lazy(() => import("./pages/Demonstration"));
const Home = lazy(() => import("./pages/Home"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Monitoring = lazy(() => import("./pages/Monitoring"));
const NetworkDiagnostics = lazy(() => import("./pages/NetworkDiagnostics"));
const Devices = lazy(() => import("./pages/Devices"));
const DeviceDetail = lazy(() => import("./pages/DeviceDetail"));
const Alerts = lazy(() => import("./pages/Alerts"));
const Notifications = lazy(() => import("./pages/Notifications"));
const AnalyticsPage = lazy(() => import("./pages/AnalyticsPage"));
const Assistant = lazy(() => import("./pages/Assistant"));
const ServiceHealth = lazy(() => import("./pages/ServiceHealth"));
const OTAUpdates = lazy(() => import("./pages/OTAUpdates"));
const Assets = lazy(() => import("./pages/Assets"));
const AssetAdministrationShell = lazy(
  () => import("./pages/AssetAdministrationShell"),
);
const Administration = lazy(() => import("./pages/Administration"));
const UserAccess = lazy(() => import("./pages/UserAccess"));
const ProductPassport = lazy(() => import("./pages/ProductPassport"));
const DemoProductPassport = lazy(() => import("./pages/DemoProductPassport"));
const ChangePassword = lazy(() => import("./pages/ChangePassword"));
const FactoryWelcome = lazy(() => import("./pages/FactoryWelcome"));

// Keep hash query context available to each workspace while matching the route path.
function useHashPath(): ReturnType<typeof useHashLocation> {
  const [location, navigate] = useHashLocation();
  return [location.split("?")[0], navigate];
}
useHashPath.hrefs = (href: string) => "#" + href;

function RouteLoading() {
  return (
    <div
      role="status"
      className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground"
    >
      Loading page…
    </div>
  );
}

function LegacyItem({
  kind,
  section,
}: {
  kind: "asset" | "device";
  section: string;
}) {
  const params = useParams<{ id: string }>();
  const [hash] = useHashLocation();
  const q = new URLSearchParams(hash.split("?")[1] ?? "");
  const nextSection = q.get("section") ?? section;
  q.delete("section");
  return (
    <Redirect
      to={`/inventory/${kind}:${params.id}/${nextSection}${q.size ? "?" + q : ""}`}
    />
  );
}

function ManagedRecoveryRedirect() {
  // Never forward legacy reset tokens to the central issuer or repeat a
  // product-owned credential flow on hosted Factory.
  useEffect(() => { window.location.replace(identityRecovery); }, []);
  return <a href={identityRecovery}>Open sign-in to recover your account</a>;
}

function AppRouter() {
  const { user, isLoading, logout } = useAuth();
  const [location] = useHashLocation();
  const path = location.split("?")[0];
  // Hosted registration must render both user and administrator choices.
  // The product's legacy account redirect intercepted these screens before
  // they could render, sending customers to obsolete Portal credentials.
  if (hostedWorkspace && ["/register", "/forgot-password"].includes(path))
    return (
      <WouterRouter hook={useHashPath}>
        <Suspense fallback={<RouteLoading />}>
          {path === "/register" ? <Register /> : <ForgotPassword />}
        </Suspense>
      </WouterRouter>
    );
  if (hostedWorkspace && ["/reset-password", "/account/password"].includes(path))
    return <ManagedRecoveryRedirect />;

  // A recovery link authorizes only the password change. It must also work
  // while another account or a temporary-credential session is signed in.
  if (["/reset-password", "/forgot-password"].includes(location.split("?")[0]))
    return (
      <WouterRouter hook={useHashPath}>
        <Suspense fallback={<RouteLoading />}>
          {location.split("?")[0] === "/reset-password" ? (
            <ResetPassword />
          ) : (
            <ForgotPassword />
          )}
        </Suspense>
      </WouterRouter>
    );

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen flex items-center justify-center bg-background text-foreground"
      >
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span
            aria-hidden="true"
            className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary"
          />
          <span>Loading your factory workspace…</span>
        </div>
      </div>
    );
  }

  if (user?.access?.provisioningRequired)
    return (
      <main className="min-h-screen flex items-center justify-center bg-background text-foreground p-4 sm:p-6">
        <section
          className="w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm"
          aria-labelledby="factory-access-heading"
        >
          <h1 id="factory-access-heading" className="text-2xl font-semibold">
            You’re signed in
          </h1>
          <p className="text-muted-foreground">
            A Factory administrator must approve access to this factory before
            its records are available. Share your account email with your
            administrator.
          </p>
          {user.access.identityRole === "admin" && (
            <p className="text-sm">Your Onesa administrator account is active.</p>
          )}
          <p className="rounded-md bg-muted px-3 py-2 font-medium break-all">
            {user.email}
          </p>
          <button
            type="button"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-md border border-input px-4 text-sm font-medium hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => void logout()}
          >
            Sign out
          </button>
        </section>
      </main>
    );

  // Show login page for unauthenticated users
  if (!user) {
    return (
      <WouterRouter hook={useHashPath}>
        <Suspense fallback={<RouteLoading />}>
          <Switch>
            <Route
              path="/passport/published/:publicId"
              component={ProductPassport}
            />
            <Route path="/passport/:id" component={ProductPassport} />
            <Route path="/login" component={Login} />
            <Route path="/register" component={Register} />
            <Route path="/forgot-password" component={ForgotPassword} />
            <Route path="/" component={Login} />
            <Route component={Login} />
          </Switch>
        </Suspense>
      </WouterRouter>
    );
  }

  if (user.passwordChangeRequired)
    return (
      <Suspense fallback={<RouteLoading />}>
        <ChangePassword />
      </Suspense>
    );
  if (hostedWorkspace && path === "/login") {
    const params = new URLSearchParams(location.split("?")[1] ?? "");
    return (
      <WouterRouter hook={useHashPath}>
        <Redirect to={safeReturnPath(params.get("returnTo")).slice(1)} replace />
      </WouterRouter>
    );
  }
  return (
    <WouterRouter hook={useHashPath}>
      <Suspense fallback={<RouteLoading />}>
        <Switch>
          {/* Keep the public passport in a standalone shell even when the
              viewer is signed in, so navigation never enters print output. */}
          <Route
            path="/passport/published/:publicId"
            component={ProductPassport}
          />
          <Route path="/passport/:id" component={ProductPassport} />
          <Route>
            <DashboardLayout>
              <Suspense fallback={<RouteLoading />}>
                <Switch>
                  <Route path="/account/password" component={ChangePassword} />
                  <Route path="/inventory" component={Inventory} />
                  <Route
                    path="/connectivity"
                    component={IndustrialConnectivity}
                  />
                  <Route
                    path="/inventory/:ref/:section"
                    component={ItemWorkspace}
                  />
                  <Route path="/inventory/:ref" component={ItemWorkspace} />
                  <Route path="/" component={Home} />
                  <Route path="/demo" component={Demonstration} />
                  <Route path="/monitoring" component={Monitoring} />
                  <Route path="/network" component={NetworkDiagnostics} />
                  <Route path="/layouts" component={FactoryLayouts} />
                  <Route path="/sandbox" component={DemoSandbox} />
                  <Route path="/devices">
                    <Redirect to="/inventory?view=devices" />
                  </Route>
                  <Route path="/devices/:id">
                    <LegacyItem kind="device" section="overview" />
                  </Route>
                  <Route path="/cybersecurity" component={Cybersecurity} />
                  <Route path="/equipment">
                    <EquipmentView />
                  </Route>
                  <Route path="/models" component={FactoryModels} />
                  <Route path="/assets">
                    <Redirect to="/inventory?view=assets" />
                  </Route>
                  <Route path="/assets/:id/aas">
                    <LegacyItem kind="asset" section="aas" />
                  </Route>
                  <Route
                    path="/administration/:section"
                    component={Administration}
                  />
                  <Route path="/administration">
                    <Redirect to="/administration/integrations" />
                  </Route>
                  <Route path="/integrations/onesa">
                    <Redirect to="/administration/integrations" />
                  </Route>
                  <Route path="/users">
                    <Redirect to="/administration/users" />
                  </Route>
                  <Route path="/alerts" component={Alerts} />
                  <Route path="/alerts/:eventId" component={Alerts} />
                  <Route path="/notifications" component={Notifications} />
                  <Route path="/alert-history">
                    <Redirect to="/alerts" />
                  </Route>
                  <Route path="/analytics" component={AnalyticsPage} />
                  <Route path="/assistant" component={Assistant} />
                  <Route
                    path="/infrastructure/service-health/:section"
                    component={ServiceHealth}
                  />
                  <Route
                    path="/infrastructure/service-health"
                    component={ServiceHealth}
                  />
                  <Route path="/ota">
                    {user.access?.demoOnly || canViewEngineering(user.role) ? (
                      <OTAUpdates />
                    ) : (
                      <NotFound />
                    )}
                  </Route>
                  <Route path="/404" component={NotFound} />
                  <Route component={NotFound} />
                </Switch>
              </Suspense>
            </DashboardLayout>
          </Route>
        </Switch>
      </Suspense>
    </WouterRouter>
  );
}

function App() {
  const hash = useWorkspaceHash();
  const path = "/" + hash.replace(/^#\/?/, "").split("?")[0];
  const recovering = path === "/reset-password";
  const portableDemo = /^\/passport\/demo\/[^/]+$/.test(path);
  if (hostedWorkspace && !hash)
    return (
      <ErrorBoundary>
        <Suspense fallback={<RouteLoading />}>
          <FactoryWelcome />
        </Suspense>
      </ErrorBoundary>
    );
  // A QR demonstration is a self-contained, synthetic document. Do not query
  // an account, expose workspace chrome or emit its identity to analytics.
  if (portableDemo)
    return (
      <ErrorBoundary>
        <WouterRouter hook={useHashPath}>
          <Suspense fallback={<RouteLoading />}>
            <Route
              path="/passport/demo/:encoded"
              component={DemoProductPassport}
            />
          </Suspense>
        </WouterRouter>
      </ErrorBoundary>
    );
  return (
    <ErrorBoundary>
      <RuntimeBoundary>
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <AppRouter />
            {import.meta.env.PROD && !recovering && (
              <Analytics beforeSend={filterPasswordRecoveryAnalytics} />
            )}
          </TooltipProvider>
        </AuthProvider>
      </RuntimeBoundary>
    </ErrorBoundary>
  );
}

export default App;
