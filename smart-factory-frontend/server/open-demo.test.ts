import { createTRPCClient } from "@trpc/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { demoRequest } from "../client/src/demo/isolation";
import { machines, sensorId } from "../client/src/demo/hall";
import { demoLink } from "../client/src/demo/link";
import { createProcedures } from "../client/src/demo/procedures";
import { HallState } from "../client/src/demo/state";
import {
  accountNeeded,
  demoHref,
  demoRoute,
  isDemoPath,
  visitorDemo,
} from "../client/src/lib/visitor-demo";
import { machineState } from "../shared/machine-state";
import type { AppRouter } from "./routers";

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

  it("shows running, standing and serviced machines with fresh sample values", () => {
    const states = assets().map((item) =>
      machineState(item, { simulation: true, now }),
    );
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
      machineState(queries["inventory.item"]({ ref: "asset:104" }, at), {
        simulation: true,
        now: at,
      });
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

  it("derives production figures from complete sample periods", () => {
    const { queries } = hall();
    for (const hours of [1, 2, 24]) {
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

describe("machine state", () => {
  const now = 1_000_000;
  const item = {
    kind: "asset" as const,
    status: "online",
    lifecycle: "operational" as string | null,
    freshnessMs: 60000,
    measurements: null,
    values: { rpm: 80 },
    sampleAt: now - 1000,
    mode: "simulated",
  };
  const stateOf = (change: object, simulation = true) =>
    machineState({ ...item, ...change } as never, { simulation, now });

  it("never counts simulated samples in a real workspace", () => {
    expect(stateOf({})).toBe("running");
    expect(stateOf({}, false)).toBe("unknown");
  });

  it("needs fresh evidence and never uses the connection alone", () => {
    expect(stateOf({ values: { rpm: 0 } })).toBe("standing");
    expect(stateOf({ values: {} })).toBe("unknown");
    expect(stateOf({ sampleAt: now - 60001 })).toBe("unknown");
    expect(stateOf({ sampleAt: null })).toBe("unknown");
    expect(stateOf({ lifecycle: "maintenance" })).toBe("maintenance");
  });
});
