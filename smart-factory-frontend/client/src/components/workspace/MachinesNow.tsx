import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/contexts/AuthContext";
import { useFloorAnswerHolds } from "@/hooks/useFloorAnswerHolds";
import { visitorDemo } from "@/lib/visitor-demo";
import { Button } from "@/components/ui/button";
import { useRuntimeCapability } from "@/components/RuntimeBoundary";
import { itemHref } from "@shared/inventory";
import {
  floorReloadMs,
  machinesNow,
  machineStateLabels,
  type FloorAnswer,
  type MachineState,
} from "@shared/machine-state";
import { canonicalUnits, type Metric } from "@shared/measurements";
import { useDashboardTimeZone } from "./DashboardTimeZone";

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
const firstMachines = 8,
  incidentLimit = 100;

/**
 * Which machines run, stand still, are being serviced or need attention. It
 * appears once a machine has sent a speed, and stays when the readings stop.
 */
export function MachinesNow({
  floor,
  receivedAt,
  returnTo,
}: {
  floor?: FloorAnswer;
  /** When this browser received the floor answer. */
  receivedAt: number;
  returnTo: string;
}) {
  const { user } = useAuth(),
    timeZone = useDashboardTimeZone(),
    simulation = !!user?.access?.demoOnly,
    holds = useFloorAnswerHolds(receivedAt),
    incidentsSupported = useRuntimeCapability("ot-incident-review-v1"),
    [showAll, setShowAll] = useState(false),
    // An answer holds only the newest sample of each source. The next one may
    // carry no speed, so the latest speed time seen here is kept.
    [lastSpeedAt, setLastSpeedAt] = useState<number | null>(null);
  const incidents = trpc.alerts.list.useQuery(
    { openOnly: true, limit: incidentLimit, order: "severity" },
    {
      enabled: lastSpeedAt !== null && incidentsSupported,
      staleTime: 30000,
      refetchInterval: floorReloadMs,
      refetchIntervalInBackground: false,
    },
  );
  const machines = useMemo(
    () =>
      floor
        ? machinesNow(floor, { simulation, holds, incidents: incidents.data })
        : [],
    [floor, simulation, holds, incidents.data],
  );
  const newest = machines.reduce(
    (latest, machine) => Math.max(latest, machine.lastSpeedAt ?? 0),
    0,
  );
  if (newest > (lastSpeedAt ?? 0)) setLastSpeedAt(newest);
  if (!floor || !machines.length || lastSpeedAt === null) return null;

  const attention = machines.filter(({ incident }) => incident).length,
    speedKnown = machines.some(({ values }) => values.rpm !== undefined),
    shown = showAll ? machines : machines.slice(0, firstMachines);
  const time = (at: number, date = false) => (
    <time dateTime={new Date(at).toISOString()}>
      {new Date(at).toLocaleString(undefined, {
        timeZone,
        ...(date && { day: "numeric", month: "short", year: "numeric" }),
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZoneName: "short",
      })}
    </time>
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
        {shown.map(({ item, state, values, incident }) => (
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
              <span className="mt-auto flex min-h-4 flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
                {shownMetrics.map(({ metric, name, digits }) => {
                  const value = values[metric];
                  return value === undefined ? null : (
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
        ))}
      </ul>
      {machines.length > firstMachines && (
        <Button
          size="sm"
          variant="outline"
          className="mt-3"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? `Show the first ${firstMachines}`
            : `Show all ${machines.length} machines`}
        </Button>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        {visitorDemo
          ? "Sample values, updated every few seconds. "
          : simulation
            ? "Sample values. "
            : ""}
        {speedKnown ? (
          <>
            Readings as of {time(Date.parse(floor.sampledAt))}. Running and
            standing come from the measured speed.
          </>
        ) : (
          <>
            {holds ? (
              // An answer holds only the newest message of each source, so
              // this must not say that no speed was measured.
              `The latest messages give no current${simulation ? "" : " verified"} speed that can be matched to a machine.`
            ) : (
              <>No update since {time(Date.parse(floor.sampledAt), true)}.</>
            )}{" "}
            Last speed matched here: {time(lastSpeedAt, true)}.
          </>
        )}
      </p>
      {(!incidentsSupported || incidents.error) && (
        <p className="mt-1 text-xs text-muted-foreground">
          Open incidents are unavailable, so a machine that needs attention may
          not be marked.
        </p>
      )}
      {incidents.data?.length === incidentLimit && (
        <p className="mt-1 text-xs text-muted-foreground">
          Only the {incidentLimit} most severe open incidents are marked here.
        </p>
      )}
    </section>
  );
}
