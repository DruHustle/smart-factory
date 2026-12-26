/**
 * One invented hall. Every value is a function of time, so all screens agree,
 * the numbers move while you watch, and nothing has to be stored or fetched.
 */
import type { Metric } from "@shared/measurements";

export const sampleEveryMs = 5000;
export const freshForMs = 60000;
const minute = 60000,
  hour = 60 * minute,
  day = 24 * hour;

export type Machine = {
  id: number;
  code: string;
  assetId: string;
  name: string;
  assetType: string;
  model: string;
  serialNumber: string;
  zone: string;
  location: string;
  /** Normal running values. */
  normal: {
    temperature: number;
    vibration: number;
    power: number;
    rpm: number;
  };
  /** Hours since the machine was put into service, in days. */
  inServiceDays: number;
  /** Set when the machine is not turning now. */
  stopped?: { minutesAgo: number; reason: "cleaning" | "service" };
  service: { daysAgo: number; note: string }[];
};

/** The conveyor shown in the sample product passport on the first page. */
export const attentionMachine = "C-04";

export const machines: Machine[] = [
  {
    id: 101,
    code: "M-01",
    assetId: "sample-mixer-m01",
    name: "Mixer M-01",
    assetType: "Mixer",
    model: "Demo M01",
    serialNumber: "SAMPLE-001",
    zone: "Mixing",
    location: "Hall 1 · Bay A",
    normal: { temperature: 47, vibration: 1.8, power: 5200, rpm: 62 },
    inServiceDays: 812,
    service: [
      {
        daysAgo: 38,
        note: "Quarterly service: shaft seal and oil level checked",
      },
      { daysAgo: 131, note: "Quarterly service: agitator bearing greased" },
    ],
  },
  {
    id: 102,
    code: "M-02",
    assetId: "sample-mixer-m02",
    name: "Mixer M-02",
    assetType: "Mixer",
    model: "Demo M02",
    serialNumber: "SAMPLE-002",
    zone: "Mixing",
    location: "Hall 1 · Bay B",
    normal: { temperature: 45, vibration: 1.7, power: 5100, rpm: 60 },
    inServiceDays: 798,
    stopped: { minutesAgo: 26, reason: "cleaning" },
    service: [
      { daysAgo: 88, note: "Quarterly service: shaft seal shows early wear" },
      { daysAgo: 180, note: "Quarterly service: oil changed" },
    ],
  },
  {
    id: 103,
    code: "C-03",
    assetId: "sample-conveyor-c03",
    name: "Infeed belt C-03",
    assetType: "Conveyor",
    model: "Demo C03",
    serialNumber: "SAMPLE-003",
    zone: "Packaging",
    location: "Hall 1 · Line 1, station 1",
    normal: { temperature: 41, vibration: 2.1, power: 720, rpm: 84 },
    inServiceDays: 640,
    service: [
      {
        daysAgo: 1,
        note: "Cooling air filter cleaned after a temperature warning",
      },
      { daysAgo: 57, note: "Belt tension and tracking adjusted" },
    ],
  },
  {
    id: 104,
    code: "C-04",
    assetId: "sample-conveyor-c04",
    name: "Packaging conveyor C-04",
    assetType: "Conveyor",
    model: "Demo C04",
    serialNumber: "SAMPLE-004",
    zone: "Packaging",
    location: "Hall 1 · Line 1, station 2",
    normal: { temperature: 43, vibration: 2.3, power: 760, rpm: 84 },
    inServiceDays: 640,
    service: [
      { daysAgo: 74, note: "Drive bearing greased, return rollers checked" },
      { daysAgo: 166, note: "Belt replaced, tracking adjusted" },
      { daysAgo: 258, note: "Drive guard refitted after inspection" },
    ],
  },
  {
    id: 105,
    code: "R-05",
    assetId: "sample-robot-r05",
    name: "Case packer R-05",
    assetType: "Robot-arm",
    model: "Demo R05",
    serialNumber: "SAMPLE-005",
    zone: "Packaging",
    location: "Hall 1 · Line 1, station 3",
    normal: { temperature: 38, vibration: 1.2, power: 1850, rpm: 1420 },
    inServiceDays: 455,
    service: [
      { daysAgo: 29, note: "Joint grease renewed, cable loom inspected" },
    ],
  },
  {
    id: 106,
    code: "R-06",
    assetId: "sample-robot-r06",
    name: "Palletiser R-06",
    assetType: "Robot-arm",
    model: "Demo R06",
    serialNumber: "SAMPLE-006",
    zone: "Palletising",
    location: "Hall 1 · Cell 1",
    normal: { temperature: 40, vibration: 1.4, power: 2300, rpm: 1380 },
    inServiceDays: 455,
    service: [
      { daysAgo: 43, note: "Gripper pads replaced, reach checked" },
      { daysAgo: 136, note: "Joint grease renewed" },
    ],
  },
  {
    id: 107,
    code: "R-07",
    assetId: "sample-robot-r07",
    name: "Palletiser R-07",
    assetType: "Robot-arm",
    model: "Demo R07",
    serialNumber: "SAMPLE-007",
    zone: "Palletising",
    location: "Hall 1 · Cell 2",
    normal: { temperature: 40, vibration: 1.4, power: 2250, rpm: 1380 },
    inServiceDays: 455,
    stopped: { minutesAgo: 95, reason: "service" },
    service: [{ daysAgo: 128, note: "Joint grease renewed" }],
  },
  {
    id: 108,
    code: "C-08",
    assetId: "sample-conveyor-c08",
    name: "Outfeed belt C-08",
    assetType: "Conveyor",
    model: "Demo C08",
    serialNumber: "SAMPLE-008",
    zone: "Palletising",
    location: "Hall 1 · Dispatch lane",
    normal: { temperature: 39, vibration: 2.0, power: 640, rpm: 76 },
    inServiceDays: 402,
    service: [
      {
        daysAgo: 16,
        note: "Drive bearing inspected after a vibration warning",
      },
      { daysAgo: 92, note: "Quarterly service: belt and rollers checked" },
    ],
  },
];

export const gateway = {
  id: 200,
  deviceId: "sample-gateway-g01",
  name: "Hall gateway G-01",
  zone: "Mixing",
  location: "Hall 1 · Control room",
};

export const sensorId = (machine: Machine) => machine.id + 100;
export const sensorName = (machine: Machine) =>
  `Condition sensor ${machine.code}`;
export const sensorIdentifier = (machine: Machine) =>
  `sample-sensor-${machine.code.toLowerCase().replace("-", "")}`;
export const machineByCode = (code: string) =>
  machines.find((machine) => machine.code === code)!;

export const limits = {
  temperature: { warningMax: 60, maxValue: 75 },
  vibration: { warningMax: 4.5, maxValue: 7.1 },
} as const;

/** A repeatable value between -1 and 1. */
function noise(seed: number, step: number) {
  const value = Math.sin(seed * 127.1 + step * 311.7) * 43758.5453;
  return (value - Math.floor(value)) * 2 - 1;
}
const wave = (at: number, period: number, seed: number) =>
  Math.sin(((at % period) / period + seed * 0.137) * 2 * Math.PI);
const smooth = (value: number) => {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
};

export type HallMoments = {
  /** When the visitor opened the demo. Recent events are placed before it. */
  openedAt: number;
  /** Set when the visitor closes the vibration incident. */
  repairedAt: number | null;
  /** Set when the visitor records downtime for that incident. */
  downtimeAt?: number | null;
};

const measured = ["temperature", "vibration", "power", "rpm"] as const;
export type MeasuredMetric = (typeof measured)[number];
export const isMeasured = (metric: Metric): metric is MeasuredMetric =>
  (measured as readonly string[]).includes(metric);

export const stoppedSince = (machine: Machine, openedAt: number) =>
  machine.stopped ? openedAt - machine.stopped.minutesAgo * minute : null;

const decimals: Record<MeasuredMetric, number> = {
  temperature: 1,
  vibration: 2,
  power: 0,
  rpm: 0,
};

export function reading(
  machine: Machine,
  metric: MeasuredMetric,
  at: number,
  moments: HallMoments,
): number {
  const step = Math.floor(at / sampleEveryMs),
    seed = machine.id + metric.length * 7,
    base = machine.normal[metric];
  const spread = {
    temperature: 0.035,
    vibration: 0.07,
    power: 0.04,
    rpm: 0.008,
  };
  let value =
    base *
    (1 +
      spread[metric] *
        (0.55 * wave(at, 23 * minute, seed) +
          0.3 * wave(at, 5.5 * minute, seed * 3) +
          0.35 * noise(seed, step)));
  if (metric === "temperature") value += 1.4 * wave(at, day, 0.4);

  if (machine.code === attentionMachine) {
    // A bearing that has been getting rougher for the last hour.
    const rise = smooth(
      (at - (moments.openedAt - 62 * minute)) / (45 * minute),
    );
    const settled = moments.repairedAt
      ? 1 - smooth((at - moments.repairedAt) / (1.5 * minute))
      : 1;
    if (metric === "vibration") value += 3.1 * rise * settled;
    if (metric === "temperature") value += 6 * rise * settled;
  }

  const incidentStop =
    machine.code === attentionMachine &&
    !(moments.repairedAt && at >= moments.repairedAt)
      ? (moments.downtimeAt ?? null)
      : null;
  const stopped = stoppedSince(machine, moments.openedAt) ?? incidentStop;
  if (stopped !== null && at >= stopped) {
    const minutes = (at - stopped) / minute;
    if (metric === "rpm") value = 0;
    if (metric === "vibration")
      value = 0.05 + 0.02 * Math.abs(noise(seed, step));
    if (metric === "power") value = 45 + 3 * noise(seed, step);
    if (metric === "temperature")
      value = 21.5 + (value - 21.5) * Math.exp(-minutes / 35);
  }
  const scale = 10 ** decimals[metric];
  return Math.max(0, Math.round(value * scale) / scale);
}

/** The first sample above the vibration limit: the moment the incident opened. */
export function vibrationWarningAt(openedAt: number): number {
  const machine = machineByCode(attentionMachine);
  let at = Math.floor((openedAt - 62 * minute) / sampleEveryMs) * sampleEveryMs;
  for (; at < openedAt; at += sampleEveryMs)
    if (
      reading(machine, "vibration", at, { openedAt, repairedAt: null }) >
      limits.vibration.warningMax
    )
      return at;
  return openedAt - 20 * minute;
}
