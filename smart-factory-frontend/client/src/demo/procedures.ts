/**
 * Answers the product's own data requests from the sample hall, in the browser.
 * There is no server behind these functions and no way to reach one from here.
 */
import type { InventoryItem } from "@shared/inventory";
import {
  canonicalUnits,
  metrics,
  type Measurements,
  type Metric,
} from "@shared/measurements";
import { authoredDemoAas } from "@shared/demo-asset-projection";
import {
  freshForMs,
  gateway,
  isMeasured,
  limits,
  machines,
  reading,
  sampleEveryMs,
  sensorId,
  sensorIdentifier,
  sensorName,
  stoppedSince,
  type Machine,
  type MeasuredMetric,
} from "./hall";
import { productionSummary } from "./production";
import { team, type HallState, type Incident } from "./state";
import type { Handlers, OutputOf } from "./types";

const day = 86400000;
const manufacturer = "Training example";
const measuredMetrics: MeasuredMetric[] = [
  "temperature",
  "vibration",
  "power",
  "rpm",
];
const lastSample = (now: number) =>
  Math.floor(now / sampleEveryMs) * sampleEveryMs;
const evidence = {
  eligible: false,
  reason: "simulated_source",
  validForMs: freshForMs,
};
const integration = {
  mode: "simulated",
  sourceQuality: "good",
  evidence,
} as const;

const byId = (list: Machine[], id: number) =>
  list.find((machine) => machine.id === id);
const bySensor = (id?: number) =>
  machines.find((machine) => sensorId(machine) === id);
const includes = (values: (string | null | undefined)[], search?: string) =>
  !search ||
  values.some((value) => value?.toLowerCase().includes(search.toLowerCase()));

export function createProcedures(state: HallState) {
  const values = (machine: Machine, at: number) =>
    Object.fromEntries(
      measuredMetrics.map((metric) => [
        metric,
        reading(machine, metric, at, state.moments),
      ]),
    ) as Record<MeasuredMetric, number>;
  const measurements = (machine: Machine, at: number): Measurements =>
    Object.fromEntries(
      measuredMetrics.map((metric) => {
        const value = reading(machine, metric, at, state.moments);
        return [
          metric,
          {
            sourceValue: value,
            sourceUnit: canonicalUnits[metric],
            canonicalValue: value,
            canonicalUnit: canonicalUnits[metric],
            conversionVersion: "sf-units-v1",
            quality: "good",
          },
        ];
      }),
    );
  const inService = (machine: Machine) =>
    machine.stopped?.reason === "service" ? "maintenance" : "operational";

  type Item = OutputOf<"inventory.item">;
  const machineItem = (machine: Machine, now: number): Item => {
    const at = lastSample(now);
    return {
      ref: `asset:${machine.id}`,
      kind: "asset",
      id: String(machine.id),
      name: machine.name,
      identifier: machine.assetId,
      itemType: machine.assetType,
      location: machine.location,
      zone: machine.zone,
      configured: true,
      isDemo: true,
      route: "Linked devices",
      gatewayId: null,
      status: inService(machine) === "maintenance" ? "maintenance" : "live",
      lastObserved: new Date(at).toISOString(),
      sampleAt: at,
      mode: "simulated",
      quality: "good",
      freshnessMs: freshForMs,
      lifecycle: inService(machine),
      aas: true,
      equipmentId: null,
      firmware: null,
      measurements: measurements(machine, at),
      values: values(machine, at),
      evidence,
      sourceContinuity: null,
    };
  };
  const sensorItem = (machine: Machine, now: number): Item => ({
    ...machineItem(machine, now),
    ref: `device:${sensorId(machine)}`,
    kind: "device",
    id: String(sensorId(machine)),
    name: sensorName(machine),
    identifier: sensorIdentifier(machine),
    itemType: "sensor",
    route: "Gateway",
    gatewayId: gateway.deviceId,
    lifecycle: null,
    aas: false,
    firmware: "Demo 2.4.1",
  });
  const gatewayItem = (now: number): Item => ({
    ref: `device:${gateway.id}`,
    kind: "device",
    id: String(gateway.id),
    name: gateway.name,
    identifier: gateway.deviceId,
    itemType: "gateway",
    location: gateway.location,
    zone: gateway.zone,
    configured: true,
    isDemo: true,
    route: "Gateway",
    gatewayId: null,
    status: "live",
    lastObserved: new Date(lastSample(now)).toISOString(),
    sampleAt: null,
    mode: "simulated",
    quality: "good",
    freshnessMs: freshForMs,
    lifecycle: null,
    aas: false,
    equipmentId: null,
    firmware: "Demo 5.1.0",
    measurements: {},
    values: {},
    evidence,
    sourceContinuity: null,
  });
  const items = (now: number) => [
    ...machines.map((machine) => machineItem(machine, now)),
    ...machines.map((machine) => sensorItem(machine, now)),
    gatewayItem(now),
  ];

  type Device = Omit<
    NonNullable<OutputOf<"devices.getById">>,
    "observedStatus" | "freshnessMs"
  >;
  const deviceRow = (
    id: number,
    row: Pick<Device, "deviceId" | "name" | "type" | "zone" | "location">,
    now: number,
    status: Device["status"] = "online",
  ): Device => ({
    id,
    ...row,
    status,
    firmwareVersion: row.type === "gateway" ? "Demo 5.1.0" : "Demo 2.4.1",
    lastSeen: new Date(lastSample(now)),
    isDemo: true,
    metadata: {
      freshnessMs: freshForMs,
      ...(row.type === "sensor" ? { gatewayId: gateway.deviceId } : {}),
    },
    createdAt: new Date(state.openedAt - 640 * day),
    updatedAt: new Date(state.openedAt - 40 * day),
  });
  const sensorRow = (machine: Machine, now: number) =>
    deviceRow(
      sensorId(machine),
      {
        deviceId: sensorIdentifier(machine),
        name: sensorName(machine),
        type: "sensor",
        zone: machine.zone,
        location: machine.location,
      },
      now,
      inService(machine) === "maintenance" ? "maintenance" : "online",
    );
  const gatewayRow = (now: number) =>
    deviceRow(gateway.id, { ...gateway, type: "gateway" }, now);
  const deviceRows = (now: number) => [
    ...machines.map((machine) => sensorRow(machine, now)),
    gatewayRow(now),
  ];
  const withStatus = (device: Device) => ({
    ...device,
    observedStatus:
      device.status === "maintenance"
        ? ("maintenance" as const)
        : ("live" as const),
    freshnessMs: freshForMs,
  });
  const observed = (now: number) => deviceRows(now).map(withStatus);

  type Reading = OutputOf<"readings.getLatestBatch">[number];
  const readingRow = (machine: Machine, at: number): Reading => ({
    id: Math.floor(at / sampleEveryMs) % 1000000,
    deviceId: sensorId(machine),
    assetId: machine.assetId,
    assetSignals: null,
    ingestionId: null,
    integration,
    measurements: measurements(machine, at),
    humidity: null,
    pressure: null,
    ...values(machine, at),
    timestamp: at,
    createdAt: new Date(at + 180),
    sourceContinuity: null,
  });

  type AssetRow = NonNullable<OutputOf<"assets.getById">>;
  const assetRow = (machine: Machine): AssetRow => ({
    id: machine.id,
    assetId: machine.assetId,
    name: machine.name,
    assetType: machine.assetType,
    manufacturer,
    model: machine.model,
    manufacturerStreet: null,
    manufacturerZipcode: null,
    manufacturerCityTown: null,
    manufacturerNationalCode: null,
    manufacturerArticleNumber: null,
    orderCodeOfManufacturer: null,
    ratedValue: null,
    ratedUnit: null,
    serialNumber: machine.serialNumber,
    location: machine.location,
    zone: machine.zone,
    lifecycleStage: inService(machine),
    aasxImported: false,
    aasxPackageId: null,
    aasVersion: 1,
    isDemo: true,
    createdAt: new Date(state.openedAt - machine.inServiceDays * day),
    updatedAt: new Date(state.openedAt - machine.service[0].daysAgo * day),
  });

  const openIncidents = () =>
    state.incidents.filter((incident) => incident.status !== "resolved");
  const severityRank = { critical: 0, warning: 1, info: 2 };
  type IncidentFilter = {
    search?: string;
    status?: Incident["status"];
    severity?: Incident["severity"];
    openOnly?: boolean;
    deviceId?: number;
    startTime?: number;
    endTime?: number;
    acknowledged?: boolean;
  };
  const matching = (filter: IncidentFilter) =>
    state.incidents.filter(
      (incident) =>
        (!filter.status || incident.status === filter.status) &&
        (!filter.openOnly || incident.status !== "resolved") &&
        (!filter.severity || incident.severity === filter.severity) &&
        (!filter.deviceId || incident.deviceId === filter.deviceId) &&
        (filter.startTime === undefined ||
          +incident.createdAt >= filter.startTime) &&
        (filter.endTime === undefined ||
          +incident.createdAt <= filter.endTime) &&
        (filter.acknowledged === undefined ||
          !!incident.acknowledgedAt === filter.acknowledged) &&
        includes(
          [incident.message, incident.deviceName, incident.errorCode],
          filter.search,
        ),
    );
  /** The open vibration incident keeps following the live sample. */
  const current = (incident: Incident, now: number): Incident => {
    const machine = bySensor(incident.deviceId);
    if (
      incident.status === "resolved" ||
      incident.metric !== "vibration" ||
      !machine ||
      !incident.latestEvidenceSnapshot
    )
      return incident;
    const at = lastSample(Math.min(now, state.downtimeAt ?? now)),
      value = reading(machine, "vibration", at, state.moments);
    if (value <= limits.vibration.warningMax) return incident;
    return {
      ...incident,
      value,
      lastObservedAt: new Date(at),
      occurrences: Math.max(
        1,
        Math.round((at - +incident.createdAt) / sampleEveryMs),
      ),
      latestEvidenceSnapshot: {
        ...incident.latestEvidenceSnapshot,
        readingId: Math.floor(at / sampleEveryMs) % 1000000,
        occurredAt: at,
        receivedAt: new Date(at + 180).toISOString(),
        value,
        measurement: {
          ...incident.latestEvidenceSnapshot.measurement,
          sourceValue: value,
          canonicalValue: value,
        },
      },
    };
  };
  const alertStats = (now: number) => {
    const open = openIncidents(),
      count = (test: (incident: Incident) => boolean) =>
        open.filter(test).length,
      down = open.flatMap((incident) => incident.downtimeStartedAt ?? []);
    return {
      total: state.incidents.length,
      active: count((incident) => incident.status === "active"),
      open: open.length,
      acknowledged: count((incident) => incident.status === "acknowledged"),
      resolved: state.incidents.length - open.length,
      critical: count((incident) => incident.severity === "critical"),
      warning: count((incident) => incident.severity === "warning"),
      info: count((incident) => incident.severity === "info"),
      activeDowntime: down.length,
      longestActiveDowntimeSeconds: down.length
        ? Math.round((now - Math.min(...down.map(Number))) / 1000)
        : 0,
      averageDowntimeToResolutionSeconds: 0,
      resolvedDowntimeCount: 0,
    };
  };
  /** A machine in service has its sensor in maintenance, as in a real factory. */
  const serviced = machines.filter(
    (machine) => inService(machine) === "maintenance",
  ).length;
  const deviceStats = {
    total: machines.length + 1,
    online: machines.length + 1 - serviced,
    offline: 0,
    stale: 0,
    unknown: 0,
    maintenance: serviced,
    error: 0,
    byType: { sensor: machines.length, gateway: 1 },
  };
  const page = <T>(list: T[], number = 0, size = 25) => ({
    items: list.slice(number * size, (number + 1) * size),
    total: list.length,
    page: number,
    pageSize: size,
    returned: list.slice(number * size, (number + 1) * size).length,
    hasMore: (number + 1) * size < list.length,
  });

  /** Every value here is simulated, so any other evidence scope is empty. */
  const inScope = (scope?: string) =>
    !scope || scope === "simulated" || scope === "all";
  type Bucket = { timestamp: number; value: number | null; count: number };

  /** One value per interval, taken from the same functions as the live values. */
  const series = (
    machine: Machine | null,
    metric: Metric,
    startTime: number,
    endTime: number,
    intervalMs: number,
    now: number,
  ) => {
    const buckets: Bucket[] = [];
    for (
      let at = Math.floor(startTime / intervalMs) * intervalMs;
      at <= endTime && buckets.length < 601;
      at += intervalMs
    ) {
      const from = Math.max(at, startTime),
        until = Math.min(at + intervalMs, endTime, now),
        count = Math.max(0, Math.floor((until - from) / sampleEveryMs));
      buckets.push({
        timestamp: at,
        value:
          machine && count && isMeasured(metric)
            ? reading(
                machine,
                metric,
                lastSample(from + (until - from) / 2),
                state.moments,
              )
            : null,
        count: machine && isMeasured(metric) ? count : 0,
      });
    }
    return buckets;
  };
  /** One curve for several machines: their mean value and all their samples. */
  const combined = (perMachine: Bucket[][]): Bucket[] =>
    (perMachine[0] ?? []).map(({ timestamp }, index) => {
      const known = perMachine.flatMap((buckets) => buckets[index].value ?? []);
      return {
        timestamp,
        value: known.length
          ? known.reduce((sum, value) => sum + value, 0) / known.length
          : null,
        count: perMachine.reduce(
          (sum, buckets) => sum + buckets[index].count,
          0,
        ),
      };
    });
  const summarise = (buckets: Bucket[]) => {
    const known = buckets.filter(
      (bucket): bucket is typeof bucket & { value: number } =>
        bucket.value !== null,
    );
    const count = known.reduce((sum, bucket) => sum + bucket.count, 0);
    return {
      count,
      min: known.length ? Math.min(...known.map((b) => b.value)) : null,
      max: known.length ? Math.max(...known.map((b) => b.value)) : null,
      average: count
        ? known.reduce((sum, b) => sum + b.value * b.count, 0) / count
        : null,
    };
  };
  const title = (metric: string) => metric[0].toUpperCase() + metric.slice(1);
  type Telemetry = OutputOf<"analytics.getAssetTelemetry">;
  type Summary = Omit<Telemetry["overall"], "alerts" | "assetSignals">;
  const change = (list: (number | null)[]) => {
    const known = list.filter((value): value is number => value !== null);
    if (known.length < 2) return null;
    const half = Math.floor(known.length / 2),
      mean = (part: number[]) =>
        part.reduce((sum, value) => sum + value, 0) / part.length,
      firstHalfMean = mean(known.slice(0, half)),
      recentHalfMean = mean(known.slice(half));
    return {
      firstHalfMean,
      recentHalfMean,
      changePercent: firstHalfMean
        ? ((recentHalfMean - firstHalfMean) / Math.abs(firstHalfMean)) * 100
        : null,
    };
  };
  const telemetrySummary = (
    list: Machine[],
    startTime: number,
    endTime: number,
    intervalMs: number,
    now: number,
  ): Summary => {
    const result: Record<string, unknown> = {
        metricCounts: {},
        trends: { temperature: null, vibration: null, pressure: null },
        latestReadingAt: list.length
          ? lastSample(Math.min(endTime, now))
          : null,
        longestGapMs: list.length ? sampleEveryMs : null,
      },
      counts = result.metricCounts as Record<string, number>;
    for (const metric of metrics) {
      const perMachine = list.map((machine) =>
          series(machine, metric, startTime, endTime, intervalMs, now),
        ),
        total = summarise(perMachine.flat());
      result[`avg${title(metric)}`] = total.average;
      result[`peak${title(metric)}`] = total.max;
      counts[metric] = total.count;
      if (metric === "temperature" || metric === "vibration")
        (result.trends as Record<string, unknown>)[metric] = change(
          combined(perMachine).map(({ value }) => value),
        );
    }
    result.sampleCount = counts.temperature;
    return result as Summary;
  };
  const incidentCounts = (list: Machine[], startTime: number) => {
    const mine = state.incidents.filter((incident) =>
        list.some((machine) => machine.assetId === incident.assetId),
      ),
      open = mine.filter((incident) => incident.status !== "resolved");
    return {
      activeCritical: open.filter((i) => i.severity === "critical").length,
      activeWarning: open.filter((i) => i.severity === "warning").length,
      eventsInPeriod: mine.filter((i) => +i.createdAt >= startTime).length,
    };
  };

  const incidentOrThrow = (id: number, now: number) =>
    current(state.incident(id), now);

  const queries = {
    "factory.floor": (input, now) => {
      const zone = input?.zone,
        list = items(now).filter((item) => !zone || item.zone === zone),
        shown = new Set(list.map((item) => item.ref));
      const groups = new Map<
        string,
        OutputOf<"factory.floor">["groups"][number]
      >();
      for (const item of list) {
        const key = `${item.kind}:${item.itemType}`,
          group = groups.get(key) ?? {
            kind: item.kind,
            itemType: item.itemType,
            equipment: !!item.equipmentId,
            count: 0,
          };
        groups.set(key, { ...group, count: group.count + 1 });
      }
      return {
        items: list,
        total: list.length,
        groups: [...groups.values()],
        links: machines
          .flatMap((machine) => [
            {
              from: `device:${sensorId(machine)}`,
              to: `asset:${machine.id}`,
              kind: "acquisition" as const,
              label: "Condition readings",
            },
            {
              from: `device:${gateway.id}`,
              to: `device:${sensorId(machine)}`,
              kind: "gateway" as const,
              label: "Gateway uplink",
            },
          ])
          .filter((link) => shown.has(link.from) && shown.has(link.to)),
        complete: true,
        sampledAt: new Date(lastSample(now)).toISOString(),
      };
    },
    "inventory.list": (input, now) => {
      const views = {
        all: () => true,
        assets: (item: InventoryItem) => item.kind === "asset",
        devices: (item: InventoryItem) =>
          item.kind === "device" && item.itemType !== "gateway",
        gateways: (item: InventoryItem) => item.itemType === "gateway",
        equipment: (item: InventoryItem) => item.kind === "equipment",
      };
      const list = items(now)
        .filter(views[input.view ?? "all"])
        .filter(
          (item) =>
            (!input.zone || item.zone === input.zone) &&
            (!input.status ||
              input.status === "all" ||
              item.status === input.status) &&
            (!input.mode || input.mode === "all" || item.mode === input.mode) &&
            (!input.capability ||
              input.capability === "all" ||
              (input.capability === "aas" ? item.aas : !!item.equipmentId)) &&
            includes(
              [
                item.name,
                item.identifier,
                item.itemType,
                item.location,
                item.zone,
              ],
              input.search,
            ),
        )
        .sort((a, b) => a.name.localeCompare(b.name));
      const groups = new Map<
        string,
        OutputOf<"inventory.list">["groups"][number]
      >();
      for (const item of list) {
        const key = `${item.kind}:${item.itemType}`,
          group = groups.get(key) ?? {
            kind: item.kind,
            itemType: item.itemType,
            equipment: !!item.equipmentId,
            count: 0,
          };
        groups.set(key, { ...group, count: group.count + 1 });
      }
      return {
        ...page(list, input.page, input.pageSize),
        groups: [...groups.values()],
      };
    },
    "inventory.item": (input, now) => {
      const item = items(now).find(({ ref }) => ref === input.ref);
      if (!item) throw new Error("This item is not part of the demo.");
      return item;
    },
    "devices.monitor": (input, now) => {
      const list = observed(now).filter(
        (device) =>
          (!input?.type ||
            input.type === "all" ||
            device.type === input.type) &&
          (!input?.status ||
            input.status === "all" ||
            device.observedStatus === input.status) &&
          includes(
            [device.name, device.deviceId, device.location, device.zone],
            input?.search,
          ),
      );
      return {
        ...page(list, input?.page, input?.pageSize),
        truncated: false,
      };
    },
    "devices.list": (_input, now) => observed(now),
    "devices.getStats": () => deviceStats,
    "devices.getById": (input, now) =>
      observed(now).find((device) => device.id === input.id),
    "devices.getConnectedDevices": (input, now) =>
      input.id === gateway.id
        ? machines.map((machine) => ({
            ...withStatus(sensorRow(machine, now)),
            latestReading: readingRow(machine, lastSample(now)),
          }))
        : [],
    "devices.getConnectedAssets": (input, now) =>
      input.id === gateway.id
        ? machines.map((machine) => ({
            id: machine.id,
            assetId: machine.assetId,
            name: machine.name,
            assetType: machine.assetType,
            manufacturer,
            model: machine.model,
            location: machine.location,
            zone: machine.zone,
            protocol: "mqtt_direct",
            endpoint: null,
            lastSeen: new Date(lastSample(now)),
          }))
        : [],
    "devices.heartbeatHistory": () => ({
      items: [],
      returned: 0,
      hasMore: false,
      detailLimit: 100,
    }),
    "readings.getLatestBatch": (input, now) =>
      !inScope(input.scope)
        ? []
        : input.deviceIds.flatMap((id) => {
            const machine = bySensor(id);
            return machine ? [readingRow(machine, lastSample(now))] : [];
          }),
    "readings.getLatest": (input, now) => {
      const machine = inScope(input.scope)
        ? bySensor(input.deviceId)
        : undefined;
      return machine ? readingRow(machine, lastSample(now)) : undefined;
    },
    "readings.getForDevice": (input, now) => {
      const machine = bySensor(input.deviceId);
      if (!machine || !inScope(input.scope)) return [];
      const end = Math.min(input.endTime ?? now, now),
        start = input.startTime ?? end - 3600000,
        step = Math.max(
          sampleEveryMs,
          Math.ceil((end - start) / 240 / sampleEveryMs) * sampleEveryMs,
        );
      return Array.from(
        { length: Math.max(0, Math.floor((end - start) / step)) },
        (_, index) => readingRow(machine, lastSample(end) - index * step),
      );
    },
    "readings.trend": (input, now) => {
      const chosen = !inScope(input.scope)
          ? []
          : machines.filter((machine) =>
              input.deviceId
                ? sensorId(machine) === input.deviceId
                : input.assetIds?.includes(machine.assetId),
            ),
        metric = input.metric,
        intervalMs = Math.max(
          input.intervalMs ?? 60000,
          Math.ceil((input.endTime - input.startTime) / 600),
        ),
        // Without a machine the time axis stays and every interval is a gap.
        perMachine = (chosen.length ? chosen : [null]).map((machine) =>
          series(
            machine,
            metric,
            input.startTime,
            input.endTime,
            intervalMs,
            now,
          ),
        ),
        total = summarise(perMachine.flat()),
        at = lastSample(Math.min(now, input.endTime));
      return {
        scope: input.scope ?? "simulated",
        metric,
        unit: canonicalUnits[metric],
        startTime: input.startTime,
        endTime: input.endTime,
        intervalMs,
        total: total.count,
        verified: total.count,
        unverified: 0,
        statisticsComplete: true,
        truncated: false,
        summary: {
          min: total.min,
          max: total.max,
          average: total.average,
          latest:
            total.count && isMeasured(metric)
              ? chosen.reduce(
                  (sum, machine) =>
                    sum + reading(machine, metric, at, state.moments),
                  0,
                ) / chosen.length
              : null,
          latestAt: total.count ? at : null,
        },
        buckets: combined(perMachine),
      };
    },
    "analytics.getOverview": (_input, now) =>
      ({
        devices: deviceStats,
        alerts: alertStats(now),
      }) as OutputOf<"analytics.getOverview">,
    "analytics.getLatestAssetTelemetry": (input, now) => {
      const machine = machines.find(({ assetId }) => assetId === input.assetId);
      if (!machine) throw new Error("This machine is not part of the demo.");
      return readingRow(machine, lastSample(now));
    },
    "analytics.getAssetTelemetry": (input, now) => {
      const chosen = machines.filter(({ assetId }) =>
          input.assetIds.includes(assetId),
        ),
        measured = inScope(input.scope) ? chosen : [],
        requested = input.intervalMs ?? 3600000,
        intervalMs = Math.max(
          requested,
          Math.ceil((input.endTime - input.startTime) / 600),
        ),
        range = [input.startTime, input.endTime, intervalMs, now] as const,
        perMachine = new Map(
          measuredMetrics.map((metric) => [
            metric,
            measured.map((machine) => series(machine, metric, ...range)),
          ]),
        ),
        frame = perMachine.get("temperature")?.[0] ?? [];
      const mean = (metric: Metric, index: number) => {
        const list = (
          isMeasured(metric) ? (perMachine.get(metric) ?? []) : []
        ).flatMap((buckets) => buckets[index]?.value ?? []);
        return list.length
          ? list.reduce((sum, value) => sum + value, 0) / list.length
          : null;
      };
      return {
        overall: {
          ...telemetrySummary(measured, ...range),
          alerts: incidentCounts(chosen, input.startTime),
          assetSignals: {},
        },
        timeline: frame.map((bucket, index) => ({
          timestamp: bucket.timestamp,
          count: bucket.count * measured.length,
          assetSignals: {},
          avgTemperature: mean("temperature", index),
          avgHumidity: null,
          avgVibration: mean("vibration", index),
          avgPower: mean("power", index),
          avgPressure: null,
          avgRpm: mean("rpm", index),
        })),
        assets: chosen.map((machine) => ({
          id: machine.id,
          assetId: machine.assetId,
          name: machine.name,
          assetType: machine.assetType,
          manufacturer,
          location: machine.location,
          zone: machine.zone,
          lifecycleStage: inService(machine) as "operational" | "maintenance",
          isDemo: true,
          ...telemetrySummary(measured.length ? [machine] : [], ...range),
          alerts: incidentCounts([machine], input.startTime),
          assetSignals: [],
        })),
        metadata: {
          scope: input.scope ?? "simulated",
          intervalMs,
          requestedIntervalMs: requested,
          total: chosen.length,
          returned: chosen.length,
          hasMore: false,
          truncated: false,
          detailLimit: 0,
          unitPolicy: "Every sample value uses the unit shown next to it.",
          unclassifiedPolicy:
            "All values in this demo are simulated in your browser.",
        },
      };
    },
    "alerts.list": (input, now) =>
      matching(input ?? {})
        .sort((a, b) =>
          input?.order === "severity"
            ? severityRank[a.severity] - severityRank[b.severity] ||
              +b.createdAt - +a.createdAt
            : +b.createdAt - +a.createdAt,
        )
        .slice(0, input?.limit ?? 100)
        .map((incident) => current(incident, now)),
    "alerts.page": (input, now) => {
      const list = matching(input ?? {})
        .sort((a, b) => +b.createdAt - +a.createdAt)
        .map((incident) => current(incident, now));
      const count = (test: (incident: Incident) => boolean) =>
        list.filter(test).length;
      return {
        ...page(list, input?.page, input?.pageSize),
        summary: {
          total: list.length,
          critical: count((i) => i.severity === "critical"),
          warning: count((i) => i.severity === "warning"),
          info: count((i) => i.severity === "info"),
          resolved: count((i) => i.status === "resolved"),
        },
        truncated: false,
        scope: {
          startTime: input?.startTime ?? null,
          endTime: input?.endTime ?? null,
        },
      };
    },
    "alerts.getById": (input, now) => incidentOrThrow(input.id, now),
    "alerts.history": (input) => ({
      items: input.after ? [] : (state.activity.get(input.id) ?? []),
      returned: input.after ? 0 : (state.activity.get(input.id)?.length ?? 0),
      hasMore: false,
      nextCursor: null,
    }),
    "alerts.assignees": () => team,
    "alerts.actions": (input) => ({
      items: state.actions.filter((action) => action.incidentId === input.id),
      hasMore: false,
      nextCursor: null,
    }),
    "alerts.actionQueue": (input) => {
      const { items: shown, hasMore } = page(
        state.actions
          .flatMap(({ status, ...action }) =>
            status === "completed"
              ? []
              : [
                  {
                    id: action.id,
                    incidentId: action.incidentId,
                    title: action.title,
                    ownerId: action.ownerId,
                    ownerName: action.ownerName,
                    dueDate: action.dueDate,
                    status,
                    deviceName:
                      state.incidents.find(({ id }) => id === action.incidentId)
                        ?.deviceName ?? null,
                  },
                ],
          )
          .sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9")),
        input.page,
        input.pageSize,
      );
      return { items: shown, hasMore };
    },
    "assets.list": () =>
      machines.map((machine) => ({
        ...assetRow(machine),
        connectionCount: 1,
        connectionConfigured: true,
        isConnected: true,
      })),
    "assets.getById": (input) => {
      const machine = byId(machines, input.id);
      return machine && assetRow(machine);
    },
    "assets.getShell": (input) => {
      const machine = byId(machines, input.id);
      const demo = machine && authoredDemoAas(assetRow(machine));
      return demo && { ...demo, isDemo: true, missingRequiredFields: [] };
    },
    "assets.exportAas": (input) => {
      const machine = byId(machines, input.id);
      const demo = machine && authoredDemoAas(assetRow(machine));
      return (
        demo && {
          assetAdministrationShells: [demo.shell],
          submodels: demo.submodels,
          conceptDescriptions: demo.conceptDescriptions,
        }
      );
    },
    "assets.getConnections": (input, now) => {
      const machine = byId(machines, input.id);
      return machine
        ? [
            {
              id: machine.id + 300,
              assetId: machine.id,
              deviceId: sensorId(machine),
              gatewayDeviceId: gateway.deviceId,
              gatewayName: gateway.name,
              connectionDeviceType: "sensor",
              protocol: "mqtt_direct",
              endpoint: null,
              tagMappings: [],
              lastSeen: new Date(lastSample(now)),
            },
          ]
        : [];
    },
    "assets.getLifecycle": (input) => {
      const machine = byId(machines, input.id);
      if (!machine) return [];
      type Event = NonNullable<OutputOf<"assets.getLifecycle">>[number];
      let id = machine.id * 100;
      const event = (
        from: Event["fromStage"],
        to: Event["toStage"],
        at: number,
        note: string,
      ): Event => ({
        id: ++id,
        assetId: machine.id,
        fromStage: from,
        toStage: to,
        changedBy: 2,
        note,
        createdAt: new Date(at),
      });
      const events = [
        event(
          "commissioned",
          "operational",
          state.openedAt - machine.inServiceDays * day,
          "Commissioned and handed over to production",
        ),
        ...machine.service
          .slice()
          .reverse()
          .flatMap((service) => {
            const end = state.openedAt - service.daysAgo * day - 3 * 3600000;
            return [
              event(
                "operational",
                "maintenance",
                end - 75 * 60000,
                "Taken out of production for service",
              ),
              event("maintenance", "operational", end, service.note),
            ];
          }),
      ];
      const stopped = stoppedSince(machine, state.openedAt);
      if (stopped !== null && machine.stopped?.reason === "service")
        events.push(
          event(
            "operational",
            "maintenance",
            stopped,
            "Quarterly gripper service started",
          ),
        );
      return events.reverse();
    },
    "assets.getVersions": (input) => {
      const machine = byId(machines, input.id);
      return machine
        ? [
            {
              id: machine.id * 10,
              assetId: machine.id,
              version: 1,
              changeType: "created",
              changeNote: "Recorded at commissioning",
              changedBy: 3,
              sha256: null,
              createdAt: new Date(state.openedAt - machine.inServiceDays * day),
            },
          ]
        : [];
    },
    "assets.getAllForDevice": (input) => {
      const machine = bySensor(input.devicePk);
      return machine
        ? [
            {
              id: machine.id,
              assetId: machine.assetId,
              name: machine.name,
              isDemo: true,
            },
          ]
        : [];
    },
    "connectivity.assetTags": () => [],
    "thresholds.getForDevice": (input) => {
      const machine = bySensor(input.deviceId);
      return machine
        ? (Object.keys(limits) as (keyof typeof limits)[]).map(
            (metric, index) => ({
              id: machine.id * 10 + index,
              deviceId: input.deviceId,
              metric,
              unit: canonicalUnits[metric],
              minValue: null,
              maxValue: limits[metric].maxValue,
              warningMin: null,
              warningMax: limits[metric].warningMax,
              enabled: true,
              createdAt: new Date(state.openedAt - 300 * day),
              updatedAt: new Date(state.openedAt - 300 * day),
            }),
          )
        : [];
    },
    "notifications.summary": () => ({
      available: state.notices.length,
      unread: state.notices.filter((notice) => !notice.readAt).length,
      attention: 0,
      accepted: 0,
    }),
    "notifications.page": (input) => {
      const list = state.notices.filter(
        (notice) =>
          (!input?.view ||
            input.view === "all" ||
            (input.view === "unread" && !notice.readAt)) &&
          includes([notice.title, notice.body], input?.search),
      );
      return {
        items: list,
        total: list.length,
        page: 0,
        returned: list.length,
        hasMore: false,
        truncated: false,
        summary: {
          unread: state.notices.filter((notice) => !notice.readAt).length,
          attention: 0,
          accepted: 0,
          available: state.notices.length,
        },
      };
    },
    "operations.summary": (input, now) => productionSummary(state, now, input),
    "security.availability": () =>
      ({ enabled: false }) as OutputOf<"security.availability">,
    "system.showcase": () => null as unknown as OutputOf<"system.showcase">,
  } satisfies Handlers;

  const mutations = {
    "alerts.updateStatus": (input) => {
      state.acknowledge(input.id);
      return state.incident(input.id);
    },
    "alerts.assign": (input) => {
      state.assign(input.id, input.assignedToId);
      return state.incident(input.id);
    },
    "alerts.startDowntime": (input) => {
      state.startDowntime(input.id);
      return state.incident(input.id);
    },
    "alerts.resolve": (input, now) => {
      const { value, occurrences, lastObservedAt, latestEvidenceSnapshot } =
        incidentOrThrow(input.id, now);
      state.resolve(input.id, {
        value,
        occurrences,
        lastObservedAt,
        latestEvidenceSnapshot,
      });
      return state.incident(input.id);
    },
    "alerts.addNote": (input) => ({
      id: state.addNote(input.id, input.text, input.category ?? "note"),
    }),
    "alerts.createAction": (input) => ({
      id: state.createAction(
        input.id,
        input.title,
        input.ownerId,
        input.dueDate ?? null,
      ),
    }),
    "alerts.updateAction": (input) => ({
      id: input.actionId,
      version: state.updateAction(input.actionId, {
        ownerId: input.ownerId,
        dueDate: input.dueDate ?? null,
        status: input.status,
        outcome: input.outcome ?? null,
      }),
    }),
  } satisfies Handlers;

  return {
    queries: queries as Handlers,
    mutations: mutations as Handlers,
  };
}

/** Values that keep moving. The rest changes only when a visitor changes it. */
export const liveProcedures = new Set([
  "factory.floor",
  "inventory.list",
  "inventory.item",
  "devices.monitor",
  "devices.getById",
  "devices.getConnectedDevices",
  "readings.getLatestBatch",
  "readings.getLatest",
  "analytics.getLatestAssetTelemetry",
  "alerts.list",
  "alerts.getById",
  "notifications.summary",
  "notifications.page",
]);
