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

/** Counts for the last complete hours, always ending at a full hour. */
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

function records(end: number): ProductionRecord[] {
  let meter = 18240.4;
  return hours.map((period, index) => {
    const startTime = end - (hours.length - index) * hour,
      from = meter;
    meter = Math.round((meter + period.kwh) * 10) / 10;
    return {
      id: 71 + index,
      startTime,
      endTime: startTime + hour,
      product: "Sample carton, 12 pieces",
      totalCount: period.total,
      goodCount: period.good,
      idealCycleSeconds: 6,
      meterStartKwh: from,
      meterEndKwh: meter,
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
    end = Math.floor(now / hour) * hour,
    first = end - hours.length * hour,
    // Counts belong to full hours, so a chosen window opens to the hours it touches.
    fullHour = (time: number) =>
      Math.min(end, Math.max(first, Math.floor(time / hour) * hour)),
    startTime = Math.min(fullHour(window?.startTime ?? first), end - hour),
    endTime = Math.max(fullHour(window?.endTime ?? end), startTime + hour),
    all = records(end),
    shift = resolveShift(config, now);
  return {
    scope: { id: "demo", label: boundary },
    configured: true,
    configuration: config,
    version: 1,
    demo: true,
    shift,
    analysis: analyseProduction(all, startTime, endTime, boundary),
    records: all.filter(
      (record) => record.endTime > startTime && record.startTime < endTime,
    ),
    notes: [
      {
        id: 61,
        shiftKey: shift.key,
        shiftStartTime: shift.startTime,
        shiftEndTime: shift.endTime,
        shiftName: shift.name,
        timeZone: config.timeZone,
        text: "Palletising runs on cell 1 only while palletiser R-07 is serviced.",
        nextStep: "Watch the vibration on packaging conveyor C-04.",
        assetRefs: ["asset:107", "asset:104"],
        incidentIds: [],
        author: "Shift engineer",
        createdAt: new Date(state.openedAt - 88 * minute).toISOString(),
      },
      {
        id: 60,
        shiftKey: shift.key,
        shiftStartTime: shift.startTime,
        shiftEndTime: shift.endTime,
        shiftName: shift.name,
        timeZone: config.timeZone,
        text: "Mixer M-02 is planned for cleaning after its current batch.",
        nextStep: "Release mixer M-02 once the rinse water runs clear.",
        assetRefs: ["asset:102"],
        incidentIds: [],
        author: "Maintenance technician",
        createdAt: new Date(state.openedAt - 131 * minute).toISOString(),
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
