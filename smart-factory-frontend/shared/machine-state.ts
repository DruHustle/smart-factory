import type { FloorLink } from "./factory-floor";
import type { InventoryItem } from "./inventory";
import {
  canonicalUnits,
  currentSample,
  measurementUnit,
  measurementValue,
  metrics,
  type Metric,
} from "./measurements";

/**
 * What a machine is doing now, from evidence only: a recorded maintenance stage,
 * or a fresh measured speed. A connection that is up or down never decides it,
 * and missing or old evidence stays unknown.
 */
export type MachineState = "running" | "standing" | "maintenance" | "unknown";

export const machineStateLabels: Record<MachineState, string> = {
  running: "Running",
  standing: "Standing",
  maintenance: "In maintenance",
  unknown: "No current evidence",
};

/** One answer about the floor, with the server's own time for it. */
export type FloorAnswer = {
  items: InventoryItem[];
  links: FloorLink[];
  sampledAt: string;
};

export const floorReloadMs = 60000;
/**
 * A page or tab opened later than this loads the floor at once. Its reload timer
 * starts when it opens, so an older answer would end before the next one comes.
 */
export const floorStaleMs = 10000;
/** An answer describes "now" until the next one is clearly overdue. */
export const floorAnswerHoldsMs = floorReloadMs + 15000;

/** Both times come from the same clock, so a wrong clock changes nothing. */
export const floorAnswerHolds = (receivedAt: number, now = Date.now()) =>
  receivedAt > 0 && Math.abs(now - receivedAt) < floorAnswerHoldsMs;

/** Freshness at the time of the answer, whatever clock the browser has. */
function freshAt(source: InventoryItem, at: number, simulation: boolean) {
  if (currentSample(source, at)) return true;
  // Simulated samples count only inside a demonstration, and only while fresh.
  if (!simulation || source.mode !== "simulated" || source.sampleAt == null)
    return false;
  const age = at - source.sampleAt;
  return age >= 0 && !!source.freshnessMs && age <= source.freshnessMs;
}

const valueOf = (source: InventoryItem, metric: Metric) =>
  measurementValue(
    { ...source.values, measurements: source.measurements },
    metric,
  );

/** A value with a verified unit, or null. */
const verifiedValue = (source: InventoryItem, metric: Metric) =>
  measurementUnit(source, metric) === canonicalUnits[metric]
    ? valueOf(source, metric)
    : null;

/** A replay never says anything about now, a simulation only in a demonstration. */
const countsAsEvidence = ({ mode }: InventoryItem, simulation: boolean) =>
  mode !== "replay" && (simulation || mode !== "simulated");

const stateAtSpeed = (rpm: number): MachineState =>
  Math.abs(rpm) >= 1 ? "running" : "standing";

/** The devices recorded as reading each machine, and the machines of each device. */
function recordedSources({ items, links }: FloorAnswer) {
  const byRef = new Map(items.map((item) => [item.ref, item])),
    devices = new Map<string, InventoryItem[]>(),
    machines = new Map<string, string[]>();
  for (const { from, to, kind } of links) {
    const device = byRef.get(from),
      machine = byRef.get(to);
    if (
      kind !== "acquisition" ||
      device?.kind !== "device" ||
      !machine ||
      machine.kind === "device" ||
      machines.get(from)?.includes(to)
    )
      continue;
    devices.set(to, [...(devices.get(to) ?? []), device]);
    machines.set(from, [...(machines.get(from) ?? []), to]);
  }
  return { devices, machines };
}

type OpenIncident = { assetId?: string | null; deviceId?: number | null };

export type MachineNow<Incident extends OpenIncident = OpenIncident> = {
  item: InventoryItem;
  state: MachineState;
  /** Fresh values with a verified unit. Anything else is left out. */
  values: Partial<Record<Metric, number>>;
  /** Time of the newest speed sample of any age, or null without one. */
  lastSpeedAt: number | null;
  /** The most important open incident on this machine. */
  incident?: Incident;
};

/**
 * Judges one machine from its own newest sample and the newest sample of each
 * device that reads only this machine. A device that reads several machines is
 * left out, because the answer does not say which of them it measured last.
 */
function judge(
  machine: InventoryItem,
  sources: ReturnType<typeof recordedSources>,
  at: number,
  simulation: boolean,
): Omit<MachineNow, "item" | "incident"> {
  const samples = [
    machine,
    ...(sources.devices.get(machine.ref) ?? []).filter(
      (device) => sources.machines.get(device.ref)?.length === 1,
    ),
  ]
    .filter((sample) => countsAsEvidence(sample, simulation))
    .sort((a, b) => (b.sampleAt ?? 0) - (a.sampleAt ?? 0));
  const values: MachineNow["values"] = {};
  for (const sample of samples)
    if (freshAt(sample, at, simulation))
      for (const metric of metrics) {
        const value = verifiedValue(sample, metric);
        if (values[metric] === undefined && value !== null)
          values[metric] = value;
      }
  return {
    state:
      machine.lifecycle === "maintenance" || machine.status === "maintenance"
        ? "maintenance"
        : values.rpm === undefined
          ? "unknown"
          : stateAtSpeed(values.rpm),
    values,
    lastSpeedAt:
      samples.find((sample) => valueOf(sample, "rpm") !== null)?.sampleAt ??
      null,
  };
}

/**
 * True when a verified speed newer than the floor answer does not fit the state
 * from that answer. The answer is then out of date, and one reload settles it.
 */
export function speedContradicts(
  item: InventoryItem,
  state: MachineState,
  sampledAt: string,
  simulation = false,
) {
  const rpm = verifiedValue(item, "rpm");
  return (
    (state === "running" || state === "standing") &&
    rpm !== null &&
    stateAtSpeed(rpm) !== state &&
    item.sampleAt != null &&
    item.sampleAt > Date.parse(sampledAt) &&
    countsAsEvidence(item, simulation) &&
    freshAt(item, item.sampleAt, simulation)
  );
}

/** An asset that is not in use yet, or no longer, and shows nothing else. */
const notInUse = ({ item, state, lastSpeedAt }: MachineNow) =>
  state === "unknown" &&
  (item.lifecycle === "decommissioned" ||
    (["planned", "engineered"].includes(item.lifecycle ?? "") &&
      lastSpeedAt === null));

/**
 * Every machine on the floor: first those that need attention, then those with a
 * known state. A machine needs attention while an incident on it is open.
 */
export function machinesNow<Incident extends OpenIncident = OpenIncident>(
  floor: FloorAnswer,
  {
    simulation = false,
    holds = true,
    incidents = [],
  }: {
    /** True only inside a demonstration. */
    simulation?: boolean;
    /** False once the answer is overdue: then nothing is known about now. */
    holds?: boolean;
    /** Open incidents, the most important first. */
    incidents?: Incident[];
  } = {},
): MachineNow<Incident>[] {
  const sources = recordedSources(floor),
    at = Date.parse(floor.sampledAt),
    machines = floor.items.filter((item) => item.kind !== "device"),
    refs = new Map(machines.map((item) => [item.identifier, item.ref])),
    incidentOf = new Map<string, Incident>();
  for (const incident of incidents) {
    // One that names only a device belongs to the machines this device reads.
    const affected =
      incident.assetId != null
        ? [refs.get(incident.assetId)]
        : sources.machines.get(`device:${incident.deviceId}`);
    for (const ref of affected ?? [])
      if (ref && !incidentOf.has(ref)) incidentOf.set(ref, incident);
  }
  const rank = ({ incident, state }: MachineNow) =>
    incident ? 0 : state !== "unknown" ? 1 : 2;
  return machines
    .map((item) => ({
      item,
      incident: incidentOf.get(item.ref),
      ...judge(item, sources, at, simulation),
    }))
    .filter((machine) => machine.incident || !notInUse(machine))
    .map((machine) =>
      holds ? machine : { ...machine, state: "unknown" as const, values: {} },
    )
    .sort((a, b) => rank(a) - rank(b));
}
