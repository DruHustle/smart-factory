import type { InventoryItem } from "./inventory";
import {
  currentSample,
  measurementValue,
  type SampleValidityInput,
} from "./measurements";

/**
 * What a machine is doing now, from evidence only: a recorded maintenance stage,
 * or a fresh measured speed. A connection that is up or down never decides it,
 * and missing or old evidence stays unknown.
 */
export type MachineState = "running" | "standing" | "maintenance" | "unknown";

type MachineEvidence = Pick<
  InventoryItem,
  "kind" | "status" | "lifecycle" | "freshnessMs" | "measurements" | "values"
> &
  SampleValidityInput;

export function machineState(
  item: MachineEvidence,
  { simulation = false, now = Date.now() } = {},
): MachineState {
  if (item.kind === "device") return "unknown";
  if (item.lifecycle === "maintenance" || item.status === "maintenance")
    return "maintenance";
  const age = item.sampleAt == null ? null : now - item.sampleAt;
  // Simulated samples count only inside a demonstration, and only while fresh.
  const fresh =
    currentSample(item, now) ||
    (simulation &&
      item.mode === "simulated" &&
      age !== null &&
      age >= 0 &&
      !!item.freshnessMs &&
      age <= item.freshnessMs);
  if (!fresh) return "unknown";
  const speed = measurementValue(
    { ...item.values, measurements: item.measurements },
    "rpm",
  );
  if (speed === null) return "unknown";
  return Math.abs(speed) >= 1 ? "running" : "standing";
}

export const machineStateLabels: Record<MachineState, string> = {
  running: "Running",
  standing: "Standing",
  maintenance: "In maintenance",
  unknown: "No current evidence",
};
