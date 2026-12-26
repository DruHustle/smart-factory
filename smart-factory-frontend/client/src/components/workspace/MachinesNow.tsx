import { TriangleAlert } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/contexts/AuthContext";
import { visitorDemo } from "@/lib/visitor-demo";
import { useRuntimeCapability } from "@/components/RuntimeBoundary";
import { itemHref, type InventoryItem } from "@shared/inventory";
import {
  machineState,
  machineStateLabels,
  type MachineState,
} from "@shared/machine-state";
import {
  canonicalUnits,
  measurementValue,
  type Metric,
} from "@shared/measurements";

const dots: Record<MachineState, string> = {
  running: "bg-success",
  standing: "bg-muted-foreground",
  maintenance: "bg-info",
  unknown: "border border-muted-foreground bg-transparent",
};
const shownMetrics: { metric: Metric; name: string; digits: number }[] = [
  { metric: "rpm", name: "Speed", digits: 0 },
  { metric: "vibration", name: "Vibration", digits: 1 },
  { metric: "temperature", name: "Temperature", digits: 0 },
];

/**
 * Which machines run, stand still, are being serviced or need attention.
 * It appears once at least one machine reports evidence for its state.
 */
export function MachinesNow({
  items,
  returnTo,
}: {
  items: InventoryItem[];
  returnTo: string;
}) {
  const { user } = useAuth(),
    simulation = !!user?.access?.demoOnly,
    incidentsSupported = useRuntimeCapability("ot-incident-review-v1");
  const machines = items
    .filter((item) => item.kind !== "device")
    .map((item) => ({ item, state: machineState(item, { simulation }) }));
  const known = machines.some(({ state }) => state !== "unknown");
  const incidents = trpc.alerts.list.useQuery(
    { openOnly: true, limit: 100, order: "severity" },
    {
      enabled: known && incidentsSupported,
      staleTime: 30000,
      refetchInterval: 60000,
      refetchIntervalInBackground: false,
    },
  );
  if (!known) return null;
  const incidentFor = (item: InventoryItem) =>
    incidents.data?.find(
      (incident) =>
        incident.assetId === item.identifier && incident.status !== "resolved",
    );
  const attention = machines.filter(({ item }) => incidentFor(item)).length;
  // A machine that needs attention comes first; the rest keep their floor order.
  const ordered = [...machines].sort(
    (a, b) => Number(!!incidentFor(b.item)) - Number(!!incidentFor(a.item)),
  );
  const summary = (Object.keys(machineStateLabels) as MachineState[])
    .map((state) => ({
      state,
      count: machines.filter((machine) => machine.state === state).length,
    }))
    .filter(({ count }) => count);
  return (
    <section
      aria-labelledby="machines-now"
      className="rounded-lg border bg-card p-3 sm:p-4"
      data-testid="machines-now"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id="machines-now" className="text-base font-semibold">
          Machines now
        </h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {summary.map(({ state, count }) => (
            <li key={state} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${dots[state]}`}
              />
              <strong className="tabular-nums">{count}</strong>{" "}
              <span className="text-muted-foreground">
                {machineStateLabels[state].toLowerCase()}
              </span>
            </li>
          ))}
          {attention > 0 && (
            <li className="inline-flex items-center gap-1.5 text-warning">
              <TriangleAlert className="size-3.5" aria-hidden="true" />
              <strong className="tabular-nums">{attention}</strong>{" "}
              {attention === 1 ? "needs" : "need"} attention
            </li>
          )}
        </ul>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {ordered.map(({ item, state }) => {
          const incident = incidentFor(item);
          const reading = { ...item.values, measurements: item.measurements };
          return (
            <li key={item.ref} className="min-w-0">
              <Link
                href={
                  incident
                    ? `/alerts/${incident.id}?return=${encodeURIComponent(returnTo)}`
                    : itemHref(item.ref, "overview", returnTo)
                }
                data-machine-state={state}
                className={`flex h-full flex-col gap-1.5 rounded-lg border p-3 transition-colors hover:border-info focus-visible:outline-2 focus-visible:outline-ring ${incident ? "border-warning/60 bg-warning/8" : ""}`}
              >
                <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                  <strong className="min-w-0 text-sm font-semibold leading-snug sm:basis-full">
                    {item.name}
                  </strong>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={`size-2 rounded-full ${dots[state]}`}
                      />
                      {machineStateLabels[state]}
                    </span>
                    {incident && (
                      <span className="inline-flex items-center gap-1 font-medium text-warning">
                        <TriangleAlert className="size-3" aria-hidden="true" />
                        Needs attention
                      </span>
                    )}
                  </span>
                </span>
                <span className="mt-auto flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
                  {shownMetrics.map(({ metric, name, digits }) => {
                    const value = measurementValue(reading, metric);
                    return value === null ? null : (
                      <span key={metric} className="whitespace-nowrap">
                        <span className="sr-only">{name} </span>
                        {value.toLocaleString(undefined, {
                          minimumFractionDigits: digits,
                          maximumFractionDigits: digits,
                        })}{" "}
                        {canonicalUnits[metric]}
                      </span>
                    );
                  })}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        {visitorDemo
          ? "Sample values, updated every few seconds. "
          : simulation
            ? "Sample values. "
            : ""}
        Running and standing come from the latest measured speed.
      </p>
    </section>
  );
}
