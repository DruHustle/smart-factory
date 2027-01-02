import { readFileSync } from "node:fs";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { demoRequest } from "../client/src/demo/isolation";
import { machines, sensorId } from "../client/src/demo/hall";
import { demoLink } from "../client/src/demo/link";
import { startLiveValues } from "../client/src/demo/live";
import { createProcedures } from "../client/src/demo/procedures";
import { HallState } from "../client/src/demo/state";
import {
  accountNeeded,
  demoHref,
  demoRoute,
  isDemoPath,
  pauseSampleValues,
  visitorDemo,
} from "../client/src/lib/visitor-demo";
import { machinesNow } from "../shared/machine-state";
import { demoOperations } from "./operations/demo";
import type { AppRouter } from "./routers";

// Factory keeps what people write down; it plans and repeats no service by itself.
const promisedService =
  /quarterly|(service|inspection) (is )?due|(next|calendar|planned|scheduled) ?(service|inspection|tasks|activity)/i;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function openDemo() {
  const network = vi.fn(() => {
    throw new Error("The demo contacted the network.");
  });
  vi.stubGlobal("fetch", network);
  const events: Event[] = [];
  vi.stubGlobal("window", {
    dispatchEvent: (event: Event) => events.push(event),
  });
  const client = createTRPCClient<AppRouter>({
    links: [demoLink(createProcedures(new HallState()))],
  });
  return { client, network };
}

describe("open demo address", () => {
  it("is decided by the page address alone", () => {
    for (const path of ["/demo", "/demo/"]) expect(isDemoPath(path)).toBe(true);
    for (const path of ["/", "/demos", "/demo/x", "/api/demo", "/DEMO"])
      expect(isDemoPath(path)).toBe(false);
    expect(demoHref()).toBe("/demo");
    expect(demoHref("/alerts")).toBe("/demo#/alerts");
  });

  it("leaves every action of a real workspace unguarded", () => {
    expect(visitorDemo).toBe(false);
    expect(accountNeeded("Adding equipment")).toBe(false);
  });

  it("keeps account, administration and device setup outside the demo", () => {
    for (const path of ["/", "/inventory/asset:104/activity", "/alerts/1042"])
      expect(demoRoute(path)).toBe("screen");
    for (const path of ["/login", "/register?returnTo=x", "/account/password"])
      expect(demoRoute(path)).toBe("account");
    for (const path of [
      "/administration",
      "/users",
      "/connectivity",
      "/cybersecurity",
      "/assistant",
      "/network",
      "/passport/104",
    ])
      expect(demoRoute(path)).toBe("needs-account");
  });
});

describe("open demo isolation", () => {
  const origin = "https://factory.example.test";

  it.each([
    "/api/trpc/inventory.list",
    "/api/auth/session",
    "/api",
    "/trpc/auth.me",
    "/health/ready",
    `${origin}/api/trpc/auth.me?batch=1`,
  ])("refuses the API address %s", (address) => {
    for (const method of ["GET", "POST"])
      expect(demoRequest(address, method, origin).kind).toBe("refused");
  });

  it("reads files of this site only and sends nothing", () => {
    expect(demoRequest("/assets/floor.glb", "GET", origin)).toEqual({
      kind: "file",
      url: `${origin}/assets/floor.glb`,
    });
    expect(demoRequest("/assets/floor.glb", "POST", origin).kind).toBe(
      "refused",
    );
    expect(
      demoRequest("https://other.example.test/a.glb", "GET", origin).kind,
    ).toBe("refused");
  });

  it("answers a reference model from the bundled file, never from the API", () => {
    expect(
      demoRequest("/api/equipment/reference/conveyor/model", "GET", origin, {
        "/api/equipment/reference/conveyor/model": "/assets/conveyor.glb",
      }),
    ).toEqual({ kind: "file", url: `${origin}/assets/conveyor.glb` });
  });

  it("answers queries and changes without the network", async () => {
    const { client, network } = openDemo();
    const { items } = await client.inventory.list.query({
      page: 0,
      pageSize: 50,
    });
    expect(items.length).toBeGreaterThan(machines.length);
    expect(items.every((item) => item.isDemo)).toBe(true);

    const [alert] = await client.alerts.list.query({ status: "active" });
    await client.alerts.updateStatus.mutate({
      id: alert.id,
      status: "acknowledged",
    });
    expect((await client.alerts.getById.query({ id: alert.id })).status).toBe(
      "acknowledged",
    );
    expect(network).not.toHaveBeenCalled();
  });

  it("explains a step that needs an account and never reports it as done", async () => {
    const { client, network } = openDemo();
    await expect(client.devices.delete.mutate({ id: 201 })).rejects.toThrow(
      "This part of Onesa Factory needs an account.",
    );
    await expect(client.auth.me.query()).rejects.toThrow("needs an account");
    expect(network).not.toHaveBeenCalled();
  });
});

describe("open demo values", () => {
  it("stand still while paused and are current when the visitor returns", async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 5, 10, 9, 30, 2) });
    const page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal("document", page);
    const procedures = createProcedures(new HallState()),
      queryClient = new QueryClient(),
      queryKey = [["factory", "floor"], { input: { zone: "" }, type: "query" }];
    const stopReading = new QueryObserver(queryClient, {
      queryKey,
      queryFn: () =>
        procedures.queries["factory.floor"]({ zone: "" }, Date.now()),
      staleTime: Infinity,
    }).subscribe(() => {});
    const stopValues = startLiveValues(queryClient, procedures);
    const age = () =>
      Date.now() -
      Date.parse(
        queryClient.getQueryData<{ sampledAt: string }>(queryKey)!.sampledAt,
      );
    await vi.advanceTimersByTimeAsync(20000);
    expect(age()).toBeLessThan(5000);

    pauseSampleValues(true);
    await vi.advanceTimersByTimeAsync(20000);
    expect(age()).toBeGreaterThanOrEqual(20000);
    pauseSampleValues(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(age()).toBeLessThan(5000);

    page.hidden = true;
    await vi.advanceTimersByTimeAsync(600000);
    expect(age()).toBeGreaterThanOrEqual(600000);
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    expect(age()).toBeLessThan(5000);
    stopValues();
    stopReading();
  });
});

describe("open demo hall", () => {
  const now = Date.UTC(2026, 5, 10, 9, 30);
  const hall = () => {
    const state = new HallState(now);
    return { state, ...createProcedures(state) };
  };
  const assets = (at = now) =>
    hall()
      .queries["inventory.list"]({ page: 0, pageSize: 50 }, at)
      .items.filter((item) => item.kind === "asset");
  type Queries = ReturnType<typeof hall>["queries"];
  const machinesAt = (queries: Queries, at = now) =>
    machinesNow(queries["factory.floor"]({ zone: "" }, at), {
      simulation: true,
      incidents: queries["alerts.list"]({ openOnly: true }, at),
    });

  it("shows running, standing and serviced machines with fresh sample values", () => {
    const states = machinesAt(hall().queries).map(({ state }) => state);
    expect(states).toHaveLength(machines.length);
    expect(states.filter((state) => state === "running")).toHaveLength(6);
    expect(states.filter((state) => state === "standing")).toHaveLength(1);
    expect(states.filter((state) => state === "maintenance")).toHaveLength(1);
  });

  it("moves the values with time and repeats them for the same moment", () => {
    const speeds = (at: number) =>
      JSON.stringify(assets(at).map((i) => i.values));
    expect(speeds(now)).toBe(speeds(now));
    expect(speeds(now + 5000)).not.toBe(speeds(now));
  });

  it("starts with one open, unacknowledged alert that every screen agrees on", () => {
    const { queries } = hall();
    const [alert, ...others] = queries["alerts.list"](
      { status: "active" },
      now,
    );
    expect(others).toEqual([]);
    expect(alert.assignedToId).toBeNull();
    const machine = machines.find(
      (entry) => sensorId(entry) === alert.deviceId,
    );
    expect(machine?.code).toBe("C-04");
    expect(queries["notifications.summary"](undefined, now).unread).toBe(1);
    expect(alert.createdAt.getTime()).toBeLessThan(now);
  });

  it("stands the machine while downtime is recorded and runs it again after", () => {
    vi.useFakeTimers({ now });
    const { queries, mutations } = hall();
    const stateAt = (at: number) =>
      machinesAt(queries, at).find(({ item }) => item.ref === "asset:104")
        ?.state;
    expect(stateAt(now)).toBe("running");
    mutations["alerts.updateStatus"]({ id: 1042, status: "acknowledged" }, now);
    mutations["alerts.assign"]({ id: 1042, assignedToId: 1 }, now);
    mutations["alerts.startDowntime"]({ id: 1042 }, now);
    expect(stateAt(now + 10000)).toBe("standing");
    expect(
      queries["alerts.getById"]({ id: 1042 }, now + 10000).value,
    ).toBeGreaterThan(4.5);
    vi.setSystemTime(now + 60000);
    mutations["alerts.resolve"]({ id: 1042 }, now + 60000);
    expect(stateAt(now + 65000)).toBe("running");
    expect(queries["alerts.list"]({ openOnly: true }, now + 65000)).toEqual([]);
  });

  it("forgets every change with a new page", () => {
    const first = hall();
    const [alert] = first.queries["alerts.list"]({ status: "active" }, now);
    first.mutations["alerts.updateStatus"](
      { id: alert.id, status: "acknowledged" },
      now,
    );
    expect(hall().queries["alerts.getById"]({ id: alert.id }, now).status).toBe(
      "active",
    );
  });

  it("names the same machines wherever attention or service is counted", () => {
    const { queries } = hall();
    const machinesNeedingAttention = machinesAt(queries)
      .filter(({ incident }) => incident)
      .map(({ item }) => item.name);
    expect(machinesNeedingAttention).toEqual(["Packaging conveyor C-04"]);
    const outOfService = queries["factory.floor"]({ zone: "" }, now)
      .items.filter((item) => item.status !== "live")
      .map((item) => item.name);
    expect(outOfService).toEqual(["Palletiser R-07", "Condition sensor R-07"]);
    const { devices } = queries["analytics.getOverview"](undefined, now);
    expect(devices).toMatchObject({ total: 9, online: 8, maintenance: 1 });
    expect(
      queries["devices.monitor"]({ status: "maintenance" }, now).items.map(
        ({ name }) => name,
      ),
    ).toEqual(["Condition sensor R-07"]);
  });

  it("promises no service that plans or repeats itself", () => {
    const { queries } = hall();
    const incidents = queries["alerts.list"]({}, now);
    const shown = JSON.stringify([
      incidents,
      incidents.map(({ id }) => queries["alerts.history"]({ id })),
      queries["notifications.page"]({}, now),
      machines.map(({ id }) => [
        queries["assets.getLifecycle"]({ id }),
        queries["assets.getShell"]({ id }),
      ]),
    ]);
    // The service of R-07 is there as a person's note, a follow-up action and a stop.
    expect(shown).toContain("Seen on my round.");
    expect(shown).toContain("Gripper service started");
    expect(shown).toContain("Example note; nothing is scheduled");
    // The technical names are shown too, and they have no spaces.
    expect(shown).toContain("ExampleServiceTasks");
    expect(shown).not.toMatch(promisedService);
  });

  it("promises none in the sample records of a signed-in workspace either", () => {
    expect(readFileSync("server/db.ts", "utf8")).not.toMatch(promisedService);
    const [stop] = demoOperations("maintenance", null).records[0].downtime;
    expect(stop).toMatchObject({ reason: "Inspection", planned: true });
  });

  it("charts a group from all its machines", () => {
    const { queries } = hall();
    const range = { startTime: now - 3600000, endTime: now };
    const trend = (codes: string[], scope?: "live" | "simulated") =>
      queries["readings.trend"](
        {
          assetIds: machines
            .filter(({ code }) => codes.includes(code))
            .map(({ assetId }) => assetId),
          metric: "vibration",
          scope,
          ...range,
        },
        now,
      );
    const [infeed, attention, outfeed] = ["C-03", "C-04", "C-08"].map((code) =>
      trend([code]),
    );
    const group = trend(["C-03", "C-04", "C-08"]);
    expect(group.verified).toBe(3 * infeed.verified);
    expect(group.summary.max).toBe(attention.summary.max);
    expect(group.summary.max).toBeGreaterThan(5);
    const last = group.buckets.filter(({ value }) => value !== null).length - 1;
    expect(group.buckets[last].value).toBeCloseTo(
      (infeed.buckets[last].value! +
        attention.buckets[last].value! +
        outfeed.buckets[last].value!) /
        3,
    );
    const all = trend(machines.map(({ code }) => code));
    expect(all.verified).toBe(
      queries["analytics.getAssetTelemetry"](
        { assetIds: machines.map(({ assetId }) => assetId), ...range },
        now,
      ).overall.metricCounts.vibration,
    );
  });

  it("has no evidence outside the simulated scope", () => {
    const { queries } = hall();
    const input = {
      assetIds: machines.map(({ assetId }) => assetId),
      startTime: now - 3600000,
      endTime: now,
    };
    for (const scope of ["live", "operational", "replay"] as const) {
      const trend = queries["readings.trend"](
        { ...input, metric: "vibration", scope },
        now,
      );
      expect(trend).toMatchObject({ total: 0, verified: 0 });
      expect(trend.summary).toMatchObject({ max: null, latest: null });
      expect(trend.buckets.every(({ value }) => value === null)).toBe(true);
      const analytics = queries["analytics.getAssetTelemetry"](
        { ...input, scope },
        now,
      );
      expect(analytics.overall).toMatchObject({
        sampleCount: 0,
        avgVibration: null,
      });
      expect(analytics.timeline).toEqual([]);
      expect(analytics.assets).toHaveLength(machines.length);
      expect(
        analytics.assets.every(({ sampleCount }) => sampleCount === 0),
      ).toBe(true);
      expect(
        queries["readings.getLatest"]({ deviceId: 204, scope }, now),
      ).toBeUndefined();
    }
  });

  it("keeps the newest evidence of an incident when it is resolved", () => {
    const later = now + 600000;
    vi.useFakeTimers({ now });
    const { queries, mutations } = hall();
    vi.setSystemTime(later);
    mutations["alerts.assign"]({ id: 1042, assignedToId: 1 }, later);
    const before = queries["alerts.getById"]({ id: 1042 }, later);
    mutations["alerts.resolve"]({ id: 1042 }, later);
    const after = queries["alerts.getById"]({ id: 1042 }, later + 60000);
    expect(after.status).toBe("resolved");
    for (const field of [
      "value",
      "occurrences",
      "lastObservedAt",
      "latestEvidenceSnapshot",
    ] as const)
      expect(after[field]).toEqual(before[field]);
    expect(+after.lastObservedAt!).toBe(later);
  });

  it("reads the update of an incident once somebody handles it", () => {
    for (const handle of [
      ["alerts.updateStatus", { id: 1042, status: "acknowledged" }],
      ["alerts.assign", { id: 1042, assignedToId: 2 }],
    ] as const) {
      const { queries, mutations } = hall();
      const text = () =>
        queries["notifications.page"]({}, now).items.find(
          ({ alertId }) => alertId === 1042,
        )?.body;
      expect(text()).toMatch(/Nobody has picked this up yet\.$/);
      (mutations[handle[0]] as (input: unknown, now: number) => unknown)(
        handle[1],
        now,
      );
      expect(queries["notifications.summary"](undefined, now).unread).toBe(0);
      expect(text()).toMatch(/above 4\.5 mm\/s\.$/);
    }
  });

  it("files every handover note under the shift it was written in", () => {
    for (let hour = 0; hour < 24; hour++) {
      const opened = Date.UTC(2026, 5, 10, hour, 20),
        { queries } = createProcedures(new HallState(opened));
      for (const note of queries["operations.summary"]({}, opened).notes) {
        const written = Date.parse(note.createdAt);
        expect(written).toBeGreaterThanOrEqual(note.shiftStartTime);
        expect(written).toBeLessThan(note.shiftEndTime);
      }
    }
  });

  it("derives production figures for exactly the chosen window", () => {
    const { queries } = hall();
    const hour = 3600000,
      lastFullHour = Math.floor(now / hour) * hour;
    const analysis = (startTime: number, endTime: number) =>
      queries["operations.summary"]({ startTime, endTime }, now);
    const yesterday = analysis(now - 48 * hour, now - 24 * hour);
    expect(yesterday.analysis).toMatchObject({
      startTime: lastFullHour - 48 * hour,
      endTime: lastFullHour - 24 * hour,
      coveragePercent: 100,
    });
    expect(yesterday.records).toHaveLength(24);
    const week = analysis(now - 168 * hour, now);
    expect(week.records).toHaveLength(168);
    expect(week.analysis.totalCount).toBe(
      42 * analysis(now - 4 * hour, now).analysis.totalCount!,
    );
    for (const [index, record] of week.records.entries())
      if (index)
        expect(record.meterStartKwh).toBe(week.records[index - 1].meterEndKwh);
    // Nothing is counted yet in the running hour or in the future.
    expect(analysis(now + hour, now + 2 * hour).analysis).toMatchObject({
      coveragePercent: 0,
      oee: null,
    });
  });

  it("derives production figures from complete sample periods", () => {
    const { queries } = hall();
    for (const hours of [1, 2, 24, 168]) {
      const summary = queries["operations.summary"](
        { startTime: now - hours * 3600000, endTime: now },
        now,
      );
      expect(summary.demo).toBe(true);
      expect(summary.analysis.coveragePercent).toBe(100);
      expect(summary.analysis.oee).toBeGreaterThan(0.7);
      expect(summary.analysis.oee).toBeLessThan(1);
      expect(summary.analysis.provenance).toEqual(["simulated"]);
    }
  });

  it("names no reachable person or address", () => {
    const { queries } = hall();
    const everything = JSON.stringify([
      queries["inventory.list"]({ page: 0, pageSize: 50 }, now),
      queries["alerts.assignees"](undefined, now),
      queries["notifications.page"]({}, now),
      queries["operations.summary"]({}, now),
    ]);
    expect(everything).not.toMatch(/@(?!example\.test)|\+\d{6,}/);
  });
});
