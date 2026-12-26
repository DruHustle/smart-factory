/** Sample output of the packaging line, analysed with the product's own calculation. */
import {
  analyseProduction,
  defaultOperationsConfiguration,
  resolveShift,
  type OperationsConfiguration,
  type OperationsSummary,
  type ProductionRecord,
} from "@shared/operations";
import type { HallState } from "./state";

const hour = 3600000,
  minute = 60000;
const boundary = "Packaging line 1";

const configuration = (): OperationsConfiguration => ({
  ...defaultOperationsConfiguration,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  boundaryLabel: boundary,
  countUnit: "carton",
  idealCycleSeconds: 6,
  energyMeterBoundary: boundary,
});

/** Four sample hours. They repeat, so any chosen window has complete counts. */
const hours: {
  total: number;
  good: number;
  kwh: number;
  stop?: { after: number; minutes: number; reason: string };
}[] = [
  { total: 548, good: 541, kwh: 11.8 },
  {
    total: 471,
    good: 462,
    kwh: 10.6,
    stop: { after: 22, minutes: 8, reason: "Carton jam at the infeed" },
  },
  { total: 556, good: 550, kwh: 11.9 },
  {
    total: 512,
    good: 504,
    kwh: 11.2,
    stop: { after: 41, minutes: 4, reason: "Label roll change" },
  },
];

/** The sample meter started here. It runs on evenly from hour to hour. */
const meterStart = Date.UTC(2024, 0, 1);

function records(first: number, end: number): ProductionRecord[] {
  const cycle = hours.reduce((sum, { kwh }) => sum + kwh, 0),
    meterAt = (index: number) => {
      const done = ((index % hours.length) + hours.length) % hours.length,
        kwh = hours.slice(0, done).reduce((sum, period) => sum + period.kwh, 0);
      return (
        Math.round((((index - done) / hours.length) * cycle + kwh) * 10) / 10
      );
    };
  return Array.from({ length: Math.max(0, (end - first) / hour) }, (_, n) => {
    const startTime = first + n * hour,
      index = (startTime - meterStart) / hour,
      period = hours[((index % hours.length) + hours.length) % hours.length];
    return {
      id: index,
      startTime,
      endTime: startTime + hour,
      product: "Sample carton, 12 pieces",
      totalCount: period.total,
      goodCount: period.good,
      idealCycleSeconds: 6,
      meterStartKwh: meterAt(index),
      meterEndKwh: meterAt(index + 1),
      meterBoundary: boundary,
      complete: true,
      evidence: "Invented sample counts for this demo",
      downtime: period.stop
        ? [
            {
              startTime: startTime + period.stop.after * minute,
              endTime:
                startTime + (period.stop.after + period.stop.minutes) * minute,
              reason: period.stop.reason,
              planned: false,
            },
          ]
        : [],
      boundaryLabel: boundary,
      provenance: "simulated",
      recordedAt: new Date(startTime + hour).toISOString(),
      author: "Sample data",
    };
  });
}

export function productionSummary(
  state: HallState,
  now: number,
  window?: { startTime?: number; endTime?: number },
): OperationsSummary {
  const config = configuration(),
    fullHour = (time: number) => Math.floor(time / hour) * hour,
    end = fullHour(now),
    // Counts belong to full hours, so a chosen window opens to the hours it
    // touches. The hour that is still running has no complete count yet.
    startTime = fullHour(window?.startTime ?? end - hours.length * hour),
    chosenEnd = Math.max(fullHour(window?.endTime ?? end), startTime + hour),
    endTime = startTime < end ? Math.min(chosenEnd, end) : chosenEnd,
    counts = records(startTime, Math.min(endTime, end)),
    shift = resolveShift(config, now);
  /** A note belongs to the shift in which it was written. */
  const written = (minutesAgo: number) => {
    const at = state.openedAt - minutesAgo * minute,
      { key, startTime, endTime, name } = resolveShift(config, at);
    return {
      shiftKey: key,
      shiftStartTime: startTime,
      shiftEndTime: endTime,
      shiftName: name,
      timeZone: config.timeZone,
      createdAt: new Date(at).toISOString(),
    };
  };
  return {
    scope: { id: "demo", label: boundary },
    configured: true,
    configuration: config,
    version: 1,
    demo: true,
    shift,
    analysis: analyseProduction(counts, startTime, endTime, boundary),
    records: counts,
    notes: [
      {
        id: 61,
        ...written(88),
        text: "Palletising runs on cell 1 only while palletiser R-07 is serviced.",
        nextStep: "Watch the vibration on packaging conveyor C-04.",
        assetRefs: ["asset:107", "asset:104"],
        incidentIds: [],
        author: "Shift engineer",
      },
      {
        id: 60,
        ...written(131),
        text: "Mixer M-02 is planned for cleaning after its current batch.",
        nextStep: "Release mixer M-02 once the rinse water runs clear.",
        assetRefs: ["asset:102"],
        incidentIds: [],
        author: "Maintenance technician",
      },
    ],
    notesHasMore: false,
    outstanding: state.actions
      .filter((action) => action.status !== "completed")
      .map((action) => ({
        id: action.id,
        incidentId: action.incidentId,
        title: action.title,
        owner: action.ownerName,
        dueDate: action.dueDate,
        status: action.status,
      })),
    evidence: null,
  };
}
