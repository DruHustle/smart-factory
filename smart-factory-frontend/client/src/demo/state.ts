/** What a visitor may change. It lives in this tab's memory and ends with it. */
import { getAlertErrorCode } from "@shared/alert-codes";
import type { Metric } from "@shared/measurements";
import {
  attentionMachine,
  limits,
  machineByCode,
  reading,
  sensorId,
  stoppedSince,
  vibrationWarningAt,
  type HallMoments,
} from "./hall";
import type { OutputOf } from "./types";

export type Incident = OutputOf<"alerts.list">[number];
export type Activity = OutputOf<"alerts.history">["items"][number];
export type FollowUp = OutputOf<"alerts.actions">["items"][number] & {
  incidentId: number;
};
type Notice = OutputOf<"notifications.page">["items"][number];
/** What an open incident takes from the newest sample. */
export type LatestEvidence = Pick<
  Incident,
  "value" | "occurrences" | "lastObservedAt" | "latestEvidenceSnapshot"
>;

const minute = 60000,
  hour = 60 * minute,
  day = 24 * hour;

const nobodyYet = " Nobody has picked this up yet.";

/** Roles, not people: nobody real appears in the demo. */
export const visitor = {
  id: 1,
  name: "Demo visitor",
  email: "visitor@example.test",
  role: "engineer" as const,
};
export const team = [
  visitor,
  {
    id: 2,
    name: "Maintenance technician",
    email: "maintenance@example.test",
    role: "engineer" as const,
  },
  {
    id: 3,
    name: "Shift engineer",
    email: "shift@example.test",
    role: "engineer" as const,
  },
];
export const personName = (id: number | null) =>
  team.find((person) => person.id === id)?.name ?? null;

/** The visitor's local calendar day, as follow-up dates are shown. */
export function localDay(at: number) {
  const date = new Date(at);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

type Past = {
  id: number;
  code: string;
  type: Incident["type"];
  severity: Incident["severity"];
  metric?: Metric;
  unit?: string;
  value?: number;
  threshold?: number;
  message: string;
  minutesAgo: number;
  acknowledgedAfter: number;
  resolvedAfter: number;
  occurrences?: number;
  notes: { text: string; category: string; after: number; by: number }[];
};

const past: Past[] = [
  {
    id: 1041,
    code: "R-07",
    type: "maintenance_required",
    severity: "info",
    message: "Quarterly gripper service is due on palletiser R-07",
    minutesAgo: 3 * 24 * 60,
    acknowledgedAfter: 41,
    resolvedAfter: 3 * 24 * 60 - 95,
    notes: [
      {
        text: "Cell 1 can carry the load. Service planned for today.",
        category: "finding",
        after: 60,
        by: 3,
      },
      {
        text: "Cell 2 stopped and handed over for the service.",
        category: "note",
        after: 3 * 24 * 60 - 96,
        by: 2,
      },
    ],
  },
  {
    id: 1040,
    code: "C-03",
    type: "threshold_exceeded",
    severity: "warning",
    metric: "temperature",
    unit: "°C",
    value: 61.4,
    threshold: limits.temperature.warningMax,
    message: "Drive temperature on infeed belt C-03 is above 60 °C",
    minutesAgo: 27 * 60,
    acknowledgedAfter: 6,
    resolvedAfter: 84,
    occurrences: 9,
    notes: [
      {
        text: "Cooling air filter was blocked with cardboard dust.",
        category: "finding",
        after: 35,
        by: 2,
      },
      {
        text: "Filter cleaned. Temperature back to 42 °C after 40 minutes.",
        category: "note",
        after: 82,
        by: 2,
      },
    ],
  },
  {
    id: 1039,
    code: "R-05",
    type: "device_offline",
    severity: "info",
    message: "Condition sensor R-05 stopped reporting for four minutes",
    minutesAgo: 4 * 24 * 60 + 190,
    acknowledgedAfter: 9,
    resolvedAfter: 22,
    notes: [
      {
        text: "Loose sensor plug seated again. The robot kept running.",
        category: "finding",
        after: 20,
        by: 2,
      },
    ],
  },
  {
    id: 1038,
    code: "M-02",
    type: "maintenance_required",
    severity: "info",
    message: "Shaft seal on mixer M-02 shows early wear",
    minutesAgo: 6 * 24 * 60 + 75,
    acknowledgedAfter: 18,
    resolvedAfter: 130,
    notes: [
      {
        text: "Seal is dry and safe to run. Replace it at the next planned stop.",
        category: "finding",
        after: 125,
        by: 3,
      },
    ],
  },
  {
    id: 1036,
    code: "C-08",
    type: "threshold_exceeded",
    severity: "warning",
    metric: "vibration",
    unit: "mm/s",
    value: 4.83,
    threshold: limits.vibration.warningMax,
    message: "Vibration on outfeed belt C-08 is above 4.5 mm/s",
    minutesAgo: 16 * 24 * 60 + 40,
    acknowledgedAfter: 4,
    resolvedAfter: 190,
    occurrences: 21,
    notes: [
      {
        text: "Drive bearing is rough on the outer race. Greased, vibration down to 2.1 mm/s.",
        category: "finding",
        after: 150,
        by: 2,
      },
    ],
  },
];

export class HallState {
  readonly openedAt: number;
  repairedAt: number | null = null;
  downtimeAt: number | null = null;
  incidents: Incident[] = [];
  activity = new Map<number, Activity[]>();
  actions: FollowUp[] = [];
  notices: Notice[] = [];
  private lastActivity = 900;

  constructor(openedAt = Date.now()) {
    this.openedAt = openedAt;
    this.incidents = [
      this.vibrationIncident(),
      ...past.map((p) => this.pastIncident(p)),
    ];
    this.actions = this.followUps();
    this.notices = this.inbox();
  }

  get moments(): HallMoments {
    return {
      openedAt: this.openedAt,
      repairedAt: this.repairedAt,
      downtimeAt: this.downtimeAt,
    };
  }

  private base(
    code: string,
  ): Omit<
    Incident,
    "id" | "type" | "severity" | "message" | "createdAt" | "errorCode"
  > {
    const machine = machineByCode(code);
    return {
      deviceId: sensorId(machine),
      assetId: machine.assetId,
      metric: null,
      value: null,
      threshold: null,
      evidenceSnapshot: null,
      latestEvidenceSnapshot: null,
      lastObservedAt: null,
      occurrences: 1,
      status: "active",
      sourceCondition: "unknown",
      conditionObservedAt: null,
      conditionValidUntil: null,
      conditionInvalidReason: null,
      conditionEvidence: null,
      assignedToId: null,
      assignedAt: null,
      downtimeStartedAt: null,
      acknowledgedBy: null,
      acknowledgedAt: null,
      resolvedById: null,
      resolvedAt: null,
      updatedAt: new Date(this.openedAt),
      assignedToName: null,
      deviceName: `Condition sensor ${code}`,
      deviceType: "sensor",
      currentCondition: "unknown",
      conditionReason: "not_verified",
      alarmState: "unknown_unacknowledged",
      acknowledged: false,
    };
  }

  private evidence(
    code: string,
    metric: Metric,
    unit: string,
    value: number,
    threshold: number,
    at: number,
  ): NonNullable<Incident["evidenceSnapshot"]> {
    return {
      readingId: Math.floor(at / 5000) % 1000000,
      occurredAt: at,
      receivedAt: new Date(at + 180).toISOString(),
      sourceDeviceId: `sample-sensor-${code.toLowerCase().replace("-", "")}`,
      gatewayId: "sample-gateway-g01",
      mode: "simulated",
      quality: "good",
      metric,
      value,
      threshold,
      unit,
      measurement: {
        sourceValue: value,
        sourceUnit: unit,
        canonicalValue: value,
        canonicalUnit: unit,
        conversionVersion: "sf-units-v1",
        quality: "good",
      },
    };
  }

  private vibrationIncident(): Incident {
    const at = vibrationWarningAt(this.openedAt),
      machine = machineByCode(attentionMachine),
      value = reading(machine, "vibration", at, this.moments),
      last = Math.floor(this.openedAt / 5000) * 5000,
      latest = reading(machine, "vibration", last, this.moments),
      limit = limits.vibration.warningMax;
    return {
      ...this.base(attentionMachine),
      id: 1042,
      type: "threshold_exceeded",
      severity: "warning",
      metric: "vibration",
      value: latest,
      threshold: limit,
      message: `Vibration on packaging conveyor C-04 is above ${limit} mm/s`,
      errorCode: getAlertErrorCode({
        type: "threshold_exceeded",
        metric: "vibration",
        severity: "warning",
        errorCode: "",
      }),
      evidenceSnapshot: this.evidence(
        attentionMachine,
        "vibration",
        "mm/s",
        value,
        limit,
        at,
      ),
      latestEvidenceSnapshot: this.evidence(
        attentionMachine,
        "vibration",
        "mm/s",
        latest,
        limit,
        last,
      ),
      occurrences: Math.max(1, Math.round((last - at) / 5000)),
      lastObservedAt: new Date(last),
      createdAt: new Date(at),
      updatedAt: new Date(last),
    };
  }

  private pastIncident(p: Past): Incident {
    const at = this.openedAt - p.minutesAgo * minute,
      acknowledgedAt = new Date(at + p.acknowledgedAfter * minute),
      resolvedAt = new Date(at + p.resolvedAfter * minute);
    const evidence =
      p.metric && p.unit && p.value && p.threshold
        ? this.evidence(p.code, p.metric, p.unit, p.value, p.threshold, at)
        : null;
    const activity: Activity[] = [
      this.entry("acknowledged", {}, 3, acknowledgedAt),
      this.entry(
        "assigned",
        { assignedToId: 2 },
        3,
        new Date(+acknowledgedAt + minute),
      ),
      ...p.notes.map((note) =>
        this.entry(
          "note",
          { text: note.text, category: note.category },
          note.by,
          new Date(at + note.after * minute),
        ),
      ),
      this.entry("resolved", {}, 2, resolvedAt),
    ];
    this.activity.set(p.id, activity.reverse());
    return {
      ...this.base(p.code),
      id: p.id,
      type: p.type,
      severity: p.severity,
      metric: p.metric ?? null,
      value: p.value ?? null,
      threshold: p.threshold ?? null,
      message: p.message,
      errorCode: getAlertErrorCode({
        type: p.type,
        metric: p.metric ?? null,
        severity: p.severity,
        errorCode: "",
      }),
      evidenceSnapshot: evidence,
      latestEvidenceSnapshot: evidence,
      occurrences: p.occurrences ?? 1,
      lastObservedAt: new Date(at),
      status: "resolved",
      acknowledged: true,
      alarmState: "unknown_acknowledged",
      acknowledgedBy: 3,
      acknowledgedAt,
      assignedToId: 2,
      assignedToName: personName(2),
      assignedAt: acknowledgedAt,
      resolvedById: 2,
      resolvedAt,
      createdAt: new Date(at),
      updatedAt: resolvedAt,
    };
  }

  private entry(
    kind: Activity["kind"],
    detail: Record<string, unknown>,
    actorId: number,
    createdAt: Date,
  ): Activity {
    return {
      id: ++this.lastActivity,
      alertId: 0,
      kind,
      detail: detail as Activity["detail"],
      actorId,
      actorName: personName(actorId),
      createdAt,
    } as Activity;
  }

  private followUps(): FollowUp[] {
    const make = (
      id: number,
      incidentId: number,
      title: string,
      ownerId: number,
      days: number,
      status: FollowUp["status"],
    ): FollowUp => ({
      id,
      incidentId,
      title,
      ownerId,
      ownerName: personName(ownerId),
      dueDate: localDay(this.openedAt + days * day),
      status,
      outcome: null,
      version: 1,
      createdAt: new Date(this.openedAt - 2 * day),
      updatedAt: new Date(this.openedAt - day),
    });
    return [
      make(
        501,
        1041,
        "Finish the gripper service on palletiser R-07",
        2,
        0,
        "in_progress",
      ),
      make(502, 1038, "Replace the shaft seal on mixer M-02", 2, 3, "open"),
      make(
        503,
        1040,
        "Check the cooling air filter on infeed belt C-03",
        2,
        6,
        "open",
      ),
      make(
        504,
        1036,
        "Fit a new drive bearing on outfeed belt C-08",
        2,
        9,
        "open",
      ),
    ];
  }

  private inbox(): Notice[] {
    const open = this.incidents[0];
    const make = (
      id: number,
      alertId: number,
      title: string,
      body: string,
      kind: string,
      createdAt: Date,
      readAt: Date | null,
    ): Notice => ({
      id,
      alertId,
      securityFindingId: null,
      infrastructureEventId: null,
      title,
      body,
      kind,
      createdAt,
      readAt,
      emailStatus: "demo_only",
      lastError: null,
      attempts: 0,
    });
    const stopped = stoppedSince(machineByCode("R-07"), this.openedAt)!;
    return [
      make(
        32,
        open.id,
        "Packaging conveyor C-04 needs attention",
        `${open.message}.${nobodyYet}`,
        "incident_opened",
        open.createdAt,
        null,
      ),
      make(
        31,
        1041,
        "Service started on palletiser R-07",
        "Cell 2 is stopped for the quarterly gripper service. Cell 1 carries the load.",
        "incident_update",
        new Date(stopped),
        new Date(stopped + 20 * minute),
      ),
    ];
  }

  incident(id: number): Incident {
    const found = this.incidents.find((incident) => incident.id === id);
    if (!found) throw new Error("This incident is not part of the demo.");
    return found;
  }

  private change(id: number, values: Partial<Incident>) {
    this.incidents = this.incidents.map((incident) =>
      incident.id === id
        ? { ...incident, ...values, updatedAt: new Date() }
        : incident,
    );
  }

  private record(
    id: number,
    kind: string,
    detail: Record<string, unknown> = {},
  ) {
    this.activity.set(id, [
      this.entry(kind as Activity["kind"], detail, visitor.id, new Date()),
      ...(this.activity.get(id) ?? []),
    ]);
  }

  /** Somebody handles the incident now, so its updates are read. */
  private pickedUp(id: number) {
    this.notices = this.notices.map((notice) =>
      notice.alertId === id
        ? {
            ...notice,
            readAt: notice.readAt ?? new Date(),
            body: notice.body.replace(nobodyYet, ""),
          }
        : notice,
    );
  }

  acknowledge(id: number) {
    if (this.incident(id).acknowledgedAt)
      throw new Error("This incident is already acknowledged.");
    this.change(id, {
      status: "acknowledged",
      acknowledged: true,
      alarmState: "unknown_acknowledged",
      acknowledgedBy: visitor.id,
      acknowledgedAt: new Date(),
    });
    this.record(id, "acknowledged");
    this.pickedUp(id);
  }

  assign(id: number, assignedToId: number | null) {
    this.incident(id);
    this.change(id, {
      assignedToId,
      assignedToName: personName(assignedToId),
      assignedAt: assignedToId ? new Date() : null,
    });
    this.record(id, "assigned", { assignedToId });
    if (assignedToId) this.pickedUp(id);
  }

  startDowntime(id: number) {
    if (this.incident(id).assignedToId !== visitor.id)
      throw new Error("Assign the incident to yourself first.");
    this.change(id, { downtimeStartedAt: new Date() });
    // The sample machine then stands until the incident is resolved.
    if (this.incident(id).metric === "vibration" && !this.repairedAt)
      this.downtimeAt = Date.now();
    this.record(id, "downtime_confirmed");
  }

  /** The incident keeps the evidence it had when it was resolved. */
  resolve(id: number, latest?: LatestEvidence) {
    if (this.incident(id).assignedToId !== visitor.id)
      throw new Error("Assign the incident to yourself first.");
    this.change(id, {
      ...latest,
      status: "resolved",
      acknowledged: true,
      alarmState: "unknown_acknowledged",
      acknowledgedAt: this.incident(id).acknowledgedAt ?? new Date(),
      acknowledgedBy: this.incident(id).acknowledgedBy ?? visitor.id,
      resolvedById: visitor.id,
      resolvedAt: new Date(),
    });
    // The sample bearing is treated as repaired, so its values settle again.
    if (this.incident(id).metric === "vibration" && !this.repairedAt)
      this.repairedAt = Date.now();
    this.record(id, "resolved");
    this.pickedUp(id);
  }

  addNote(id: number, text: string, category: string) {
    this.incident(id);
    this.record(id, "note", { text: text.trim(), category });
    return this.lastActivity;
  }

  createAction(
    incidentId: number,
    title: string,
    ownerId: number,
    dueDate: string | null,
  ) {
    this.incident(incidentId);
    const id = Math.max(...this.actions.map((action) => action.id)) + 1;
    const now = new Date();
    this.actions = [
      {
        id,
        incidentId,
        title: title.trim(),
        ownerId,
        ownerName: personName(ownerId),
        dueDate,
        status: "open",
        outcome: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      },
      ...this.actions,
    ];
    this.record(incidentId, "note", {
      text: title.trim(),
      action: { id, ownerId, dueDate, status: "open", outcome: null },
    });
    return id;
  }

  updateAction(
    id: number,
    values: Pick<FollowUp, "ownerId" | "dueDate" | "status" | "outcome">,
  ) {
    const action = this.actions.find((item) => item.id === id);
    if (!action) throw new Error("This action is not part of the demo.");
    const next: FollowUp = {
      ...action,
      ...values,
      ownerName: personName(values.ownerId),
      version: action.version + 1,
      updatedAt: new Date(),
    };
    this.actions = this.actions.map((item) => (item.id === id ? next : item));
    this.record(action.incidentId, "note", {
      text: action.title,
      action: { id, ...values },
    });
    return next.version;
  }
}
