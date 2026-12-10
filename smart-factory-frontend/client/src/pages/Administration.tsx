import { DemoAdministration } from "@/components/workspace/DemoAdministration";
import { useRuntimeCapability } from "@/components/RuntimeBoundary";
import { lazy, Suspense, useState } from "react";
import { EquipmentSymbol } from "@/components/workspace/VisualEvidence";
import { Link, useParams } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { trpc } from "@/lib/trpc";
import {
  PageHeader,
  SectionNav,
  EmptyState,
  SampleTime,
  CopyIdentifier,
} from "@/components/workspace/Primitives";
import { useWorkspaceLocation } from "@/lib/hashLocation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { itemHref } from "@shared/inventory";
import { toast } from "sonner";
import { hostedWorkspace } from "@/lib/portal-account";
import { roleLabel } from "@/lib/access";
const UserAccess = lazy(() => import("./UserAccess")),
  OnesaIntegration = lazy(() => import("./OnesaIntegration")),
  NodeRedPackages = lazy(
    () => import("@/components/workspace/NodeRedPackages"),
  );
export default function Administration() {
  const { user } = useAuth(),
    { section = "integrations" } = useParams<{ section?: string }>(),
    [, navigate] = useWorkspaceLocation();
  const access = user?.access;
  if (!hostedWorkspace && access?.demoOnly)
    return <DemoAdministration section={section} />;
  if (!access || (hostedWorkspace ? !access.canAdminister : !access.canEngineer))
    return (
      <EmptyState
        title="Administration unavailable"
        description={hostedWorkspace
          ? `Administration is for Factory administrators. Your role is ${roleLabel(user?.role)}. Ask a Factory administrator if you need to manage people or integrations.`
          : `Administration needs the Engineer role or higher. Your role is ${roleLabel(user?.role)}. Ask a Factory administrator if your work needs it.`}
      />
    );
  const sections = [
    ...(access.canAdminister
      ? [{ id: "users", label: "Users & access" }]
      : []),
    { id: "integrations", label: "Integrations" },
    ...(access.canAdminister
      ? [
          { id: "audit", label: "Audit trail" },
          { id: "workspace", label: "Workspace settings" },
        ]
      : []),
  ];
  return (
    <div className="space-y-[var(--workspace-gap)]">
      <PageHeader
        title="Administration"
        description="Connections, access and recorded workspace activity."
      />
      {access.canAdminister && (
        <p>
          <a
            href="https://account.onesa.eu/admin?product=factory"
            className="text-sm font-medium text-primary underline underline-offset-4 hover:no-underline"
          >
            Manage Onesa administrators
          </a>
        </p>
      )}
      <SectionNav
        label="Administration sections"
        sections={sections}
        value={section}
        onChange={(v) => navigate(`/administration/${v}`)}
      >
        {!sections.some((s) => s.id === section) ? (
          <EmptyState title="Section unavailable" />
        ) : (
          <Suspense fallback={<EmptyState title="Loading administration…" />}>
            {section === "users" ? (
              <UserAccess embedded />
            ) : section === "integrations" ? (
              <Integrations />
            ) : section === "audit" ? (
              <Audit />
            ) : (
              <Settings />
            )}
          </Suspense>
        )}
      </SectionNav>
    </div>
  );
}
function Integrations() {
  const summary = trpc.system.connections.useQuery();
  const { user } = useAuth();
  const packagesSupported = useRuntimeCapability("node-red-package-management-v1");
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Configured connection profiles</CardTitle>
        </CardHeader>
        <CardContent>
          {summary.isLoading ? (
            <p role="status">Loading profiles…</p>
          ) : summary.error ? (
            <EmptyState
              error
              title="Connection profiles unavailable"
              description={summary.error.message}
            />
          ) : (
            <>
              <p className="mb-3 text-sm text-muted-foreground">
                Profiles describe saved configuration. Observation times and
                collector health establish whether a source is receiving.
              </p>
              {!!summary.data?.profiles.length && (
                <figure
                  className="mb-4 grid items-center gap-4 rounded-md border bg-info/5 p-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
                  aria-label="Integration configuration map"
                >
                  <div className="space-y-2">
                    {summary.data.profiles.map((p) => (
                      <div
                        key={p.protocol}
                        className="flex items-center gap-2 rounded border bg-card p-2 text-sm"
                      >
                        <EquipmentSymbol
                          type="network"
                          className="size-5 text-info"
                        />
                        <span>
                          {p.protocol.replaceAll("_", " ").toUpperCase()} ·{" "}
                          {p.count} profiles
                        </span>
                      </div>
                    ))}
                  </div>
                  <span
                    aria-hidden
                    className="h-6 border-l-2 border-info sm:h-0 sm:w-8 sm:border-t-2 sm:border-l-0"
                  />
                  <figcaption className="flex items-center gap-3 rounded-md border border-info/50 bg-card p-4">
                    <EquipmentSymbol className="size-9 text-info" />
                    <span className="text-sm font-medium">
                      Smart Factory workspace
                      <span className="mt-1 block text-xs font-normal text-muted-foreground">
                        Saved integration routes · delivery health is verified
                        separately
                      </span>
                    </span>
                  </figcaption>
                </figure>
              )}
              <ul className="divide-y">
                {summary.data?.profiles.map((p) => (
                  <li
                    key={p.protocol}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-medium">
                        {p.protocol.replaceAll("_", " ").toUpperCase()}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {p.count} configured · Last eligible observation:{" "}
                        <SampleTime value={p.lastObserved} />
                      </p>
                    </div>
                    <Button asChild variant="outline" size="sm">
                      <Link href="/inventory?view=assets">
                        Review linked assets
                      </Link>
                    </Button>
                  </li>
                ))}
                {!summary.data?.profiles.length && (
                  <li className="py-3 text-sm text-muted-foreground">
                    No equipment connection profiles have been saved. Register
                    an item to configure a supported route.
                  </li>
                )}
                <li className="flex items-center justify-between gap-3 py-3">
                  <span>Node-RED OT integration</span>
                  <Badge variant="outline">
                    {summary.data?.automation.nodeRed.enabled
                      ? "Enabled · edge health not verified"
                      : "Not enabled"}
                  </Badge>
                </li>
                <li className="flex items-center justify-between gap-3 py-3">
                  <span>Activepieces business automation</span>
                  <Badge variant="outline">
                    {summary.data?.automation.activepieces.configured
                      ? "Configured · delivery not verified"
                      : "Not configured"}
                  </Badge>
                </li>
                <li className="flex items-center justify-between gap-3 py-3">
                  <span>AAS provisioning</span>
                  <Badge variant="outline">
                    {summary.data?.aasProvisioningConfigured
                      ? "Configured · health not inferred"
                      : "Not configured"}
                  </Badge>
                </li>
              </ul>
            </>
          )}
        </CardContent>
      </Card>
      {user?.access?.canAdminister && packagesSupported ? <NodeRedPackages /> : null}
      <OperatingStatus />
      <details className="rounded-lg border bg-card p-4" open>
        <summary className="cursor-pointer font-medium">
          Optional Onesa exchange
        </summary>
        <div className="mt-4">
          <OnesaIntegration embedded />
        </div>
      </details>
    </div>
  );
}
function Audit() {
  const [page, setPage] = useState(0),
    [search, setSearch] = useState("");
  const audit = trpc.system.audit.useQuery({ page, search });
  return (
    <div className="space-y-3">
      <Input
        aria-label="Search audit activity"
        placeholder="Find an action, actor or affected item"
        maxLength={100}
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(0);
        }}
      />
      {audit.isLoading ? (
        <EmptyState title="Loading recorded activity…" />
      ) : audit.error ? (
        <EmptyState
          error
          title="Audit activity unavailable"
          description={audit.error.message}
        />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{audit.data?.scope}</p>
          {!audit.data?.items.length ? (
            <EmptyState
              title="No matching recorded activity"
              description="No entries were returned by these sources. This does not attest to activity outside their coverage."
            />
          ) : (
            <ul className="divide-y rounded-lg border bg-card">
              {audit.data.items.map((a) => (
                <li
                  key={a.id}
                  className="grid gap-2 p-4 sm:grid-cols-[160px_1fr_1fr]"
                >
                  <p className="text-xs text-muted-foreground">
                    <SampleTime value={a.occurred_at} />
                  </p>
                  <p className="font-medium capitalize">{a.action}</p>
                  <div>
                    <p className="text-sm">{a.actor}</p>
                    {a.ref ? (
                      <Link
                        className="text-xs underline"
                        href={itemHref(a.ref, "activity")}
                      >
                        {a.target}
                      </Link>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {a.target}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <nav aria-label="Audit pages" className="flex justify-between">
            <Button
              variant="outline"
              disabled={!page}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <span className="self-center text-sm">
              {audit.data?.total ?? 0} records
            </span>
            <Button
              variant="outline"
              disabled={!audit.data?.hasMore}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </nav>
        </>
      )}
    </div>
  );
}
function Settings() {
  const setting = trpc.system.demoData.useQuery(),
    utils = trpc.useUtils();
  const change = trpc.system.setDemoData.useMutation({
    onSuccess: async () => {
      toast.success("Visibility updated. No records were created.");
      await utils.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Workspace visibility</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="flex items-start justify-between gap-4">
          <span>
            <span className="block font-medium">
              Show existing demonstration records
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">
              Applies to this private deployment. Records retain their evidence
              labels. This setting does not seed or commission equipment.
            </span>
          </span>
          <Switch
            aria-label="Show existing demonstration records"
            checked={setting.data?.enabled ?? false}
            disabled={setting.isLoading || !!setting.error || change.isPending}
            onCheckedChange={(enabled) => change.mutate({ enabled })}
          />
        </label>
        {setting.error && (
          <p role="alert" className="text-sm text-destructive">
            Visibility setting unavailable.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Shared walkthrough sessions cannot change this setting or access
          operational records.
        </p>
      </CardContent>
    </Card>
  );
}

function OperatingStatus() {
  const { user } = useAuth();
  if (!user?.access?.canAdminister) return null;
  return <Card><CardHeader><CardTitle>Application infrastructure</CardTitle></CardHeader><CardContent><p className="mb-3 text-sm text-muted-foreground">Review service readiness, worker receipts, resource trends and recovery evidence.</p><Button asChild variant="outline"><Link href="/infrastructure/service-health">Open service health</Link></Button></CardContent></Card>;
}
