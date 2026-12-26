import { afterEach, describe, expect, it, vi } from "vitest";
import type { FloorLink } from "../shared/factory-floor";
import type { InventoryItem } from "../shared/inventory";
import {
  floorAnswerHolds,
  floorReloadMs,
  machinesNow,
  speedContradicts,
} from "../shared/machine-state";
import { canonicalUnits, type Metric } from "../shared/measurements";

const at = Date.UTC(2026, 5, 10, 9, 30),
  second = 1000;

type Sample = Partial<Record<Metric, number>>;
type Options = {
  age?: number;
  validForMs?: number;
  mode?: string;
  unit?: false;
} & Partial<InventoryItem>;

function item(
  ref: string,
  sample: Sample | null,
  { age = 2 * second, validForMs = 60000, mode, unit, ...rest }: Options = {},
): InventoryItem {
  const [kind, id] = ref.split(":") as ["asset" | "device", string];
  return {
    ref,
    kind,
    id,
    name: ref,
    identifier: `id-${ref}`,
    itemType: kind === "device" ? "sensor" : "pump",
    location: null,
    zone: "Hall",
    configured: true,
    route: "Direct MQTT",
    status: "live",
    lastObserved: null,
    sampleAt: sample && at - age,
    mode: mode ?? "live",
    quality: "good",
    freshnessMs: validForMs,
    lifecycle: kind === "asset" ? "operational" : null,
    aas: kind === "asset",
    equipmentId: null,
    firmware: null,
    values: sample ?? {},
    measurements: Object.fromEntries(
      Object.entries(sample ?? {}).map(([metric, value]) => [
        metric,
        {
          sourceValue: value,
          sourceUnit: unit === false ? null : canonicalUnits[metric as Metric],
          canonicalValue: unit === false ? null : value,
          canonicalUnit:
            unit === false ? null : canonicalUnits[metric as Metric],
          conversionVersion: unit === false ? null : "sf-units-v1",
          quality: "good",
        },
      ]),
    ),
    evidence: { eligible: true, validForMs },
    ...rest,
  };
}
const reads = (device: string, machine: string): FloorLink => ({
  from: device,
  to: machine,
  kind: "acquisition",
  label: "mqtt",
});
const floor = (items: InventoryItem[], links: FloorLink[] = []) => ({
  items,
  links,
  sampledAt: new Date(at).toISOString(),
});
type Floor = ReturnType<typeof floor>;
const only = (answer: Floor, options = {}) => machinesNow(answer, options)[0];
const states = (answer: Floor, options = {}) =>
  Object.fromEntries(
    machinesNow(answer, options).map(({ item, state }) => [item.ref, state]),
  );

afterEach(() => vi.useRealTimers());

describe("machine state", () => {
  it("comes from a fresh measured speed or a recorded maintenance stage", () => {
    expect(only(floor([item("asset:1", { rpm: 80 })])).state).toBe("running");
    expect(only(floor([item("asset:1", { rpm: -80 })])).state).toBe("running");
    expect(only(floor([item("asset:1", { rpm: 0 })])).state).toBe("standing");
    expect(
      only(floor([item("asset:1", null, { lifecycle: "maintenance" })])).state,
    ).toBe("maintenance");
    expect(only(floor([item("asset:1", null)])).state).toBe("unknown");
    expect(only(floor([item("asset:1", { temperature: 40 })])).state).toBe(
      "unknown",
    );
  });

  it("counts simulated samples only inside a demonstration, and replays never", () => {
    const simulated = floor([
      item("asset:1", { rpm: 80 }, { mode: "simulated", evidence: {} }),
    ]);
    expect(only(simulated)).toMatchObject({
      state: "unknown",
      values: {},
      lastSpeedAt: null,
    });
    expect(only(simulated, { simulation: true }).state).toBe("running");
    const replay = floor([item("asset:1", { rpm: 80 }, { mode: "replay" })]);
    for (const simulation of [true, false])
      expect(only(replay, { simulation })).toMatchObject({
        state: "unknown",
        lastSpeedAt: null,
      });
  });

  it("keeps an old speed as the time of the last reading only", () => {
    const old = only(floor([item("asset:1", { rpm: 80 }, { age: 61000 })]));
    expect(old).toMatchObject({ state: "unknown", values: {} });
    expect(old.lastSpeedAt).toBe(at - 61000);
  });
});

describe("freshness of the floor answer", () => {
  it.each([30, 60])(
    "keeps a machine with %i s freshness running while the next answer loads",
    (seconds) => {
      const answer = floor([
        item("asset:1", { rpm: 80 }, { validForMs: seconds * second }),
      ]);
      for (const waited of [0, 59, 61, 70]) {
        const holds = floorAnswerHolds(at, at + waited * second);
        expect(only(answer, { holds })).toMatchObject({
          state: "running",
          values: { rpm: 80 },
        });
      }
    },
  );

  it("ends without the network, however long a value may be held", () => {
    const answer = floor([
      item("asset:1", { rpm: 80 }, { validForMs: 86400000 }),
      item("asset:2", null, { lifecycle: "maintenance" }),
    ]);
    const holds = floorAnswerHolds(at, at + 2 * floorReloadMs);
    expect(holds).toBe(false);
    expect(states(answer, { holds })).toEqual({
      "asset:1": "unknown",
      "asset:2": "unknown",
    });
    expect(only(answer, { holds })).toMatchObject({
      values: {},
      lastSpeedAt: at - 2 * second,
    });
  });

  it("does not depend on the clock of the computer", () => {
    const answer = floor([
      item("asset:1", { rpm: 80 }, { age: 1 * second }),
      item("asset:2", { rpm: 80 }, { age: 61 * second }),
    ]);
    for (const offset of [-3 * second, -600 * second, 600 * second]) {
      vi.useFakeTimers({ now: at + offset });
      const holds = floorAnswerHolds(Date.now());
      expect(holds).toBe(true);
      expect(states(answer, { holds })).toEqual({
        "asset:1": "running",
        "asset:2": "unknown",
      });
    }
  });

  it("starts with no answer at all", () => {
    expect(floorAnswerHolds(0, at)).toBe(false);
  });
});

describe("sources of a machine", () => {
  it("reads each value from the newest fresh device that sends it", () => {
    const speed = item("device:11", { rpm: 80 }, { age: 9 * second }),
      temperature = item("device:12", { temperature: 44 }, { age: 1 * second });
    const machine = item("asset:1", { temperature: 44 }, { age: 1 * second }),
      links = [reads("device:11", "asset:1"), reads("device:12", "asset:1")];
    expect(only(floor([machine, speed, temperature], links))).toMatchObject({
      state: "running",
      values: { rpm: 80, temperature: 44 },
      lastSpeedAt: at - 9 * second,
    });
    const silent = item("device:11", { rpm: 80 }, { age: 61 * second });
    expect(only(floor([machine, silent, temperature], links))).toMatchObject({
      state: "unknown",
      values: { temperature: 44 },
    });
    const newer = item("device:12", { rpm: 0 }, { age: 1 * second });
    expect(only(floor([machine, speed, newer], links)).state).toBe("standing");
  });

  it("leaves out a device that reads several machines", () => {
    const answer = floor(
      [
        item("asset:1", null),
        item("asset:2", { rpm: 80 }),
        item("device:11", { rpm: 80 }),
      ],
      [reads("device:11", "asset:1"), reads("device:11", "asset:2")],
    );
    expect(states(answer)).toEqual({
      "asset:2": "running",
      "asset:1": "unknown",
    });
  });

  it("does not follow the way through a gateway", () => {
    const answer = floor(
      [item("asset:1", null), item("device:11", { rpm: 80 })],
      [{ from: "device:11", to: "asset:1", kind: "gateway", label: "" }],
    );
    expect(only(answer).state).toBe("unknown");
  });

  it("uses no value whose unit is unknown", () => {
    const machine = only(
      floor([item("asset:1", { rpm: 80, temperature: 140 }, { unit: false })]),
    );
    expect(machine).toMatchObject({ state: "unknown", values: {} });
    expect(machine.lastSpeedAt).toBe(at - 2 * second);
  });
});

describe("a newer speed of the item itself", () => {
  const answeredAt = new Date(at - 20 * second).toISOString(),
    stopped = item("asset:1", { rpm: 0 });

  it("contradicts a state it does not fit", () => {
    expect(speedContradicts(stopped, "running", answeredAt)).toBe(true);
    expect(speedContradicts(stopped, "standing", answeredAt)).toBe(false);
    const running = item("asset:1", { rpm: 1480 });
    expect(speedContradicts(running, "standing", answeredAt)).toBe(true);
    expect(speedContradicts(running, "running", answeredAt)).toBe(false);
  });

  it("leaves alone what no speed decides", () => {
    for (const state of ["unknown", "maintenance"] as const)
      expect(speedContradicts(stopped, state, answeredAt)).toBe(false);
  });

  it("does not count when it is older than the answer or no evidence", () => {
    const contradicts = (options: Options, simulation = false) =>
      speedContradicts(
        item("asset:1", { rpm: 0 }, options),
        "running",
        answeredAt,
        simulation,
      );
    expect(contradicts({ age: 20 * second })).toBe(false);
    expect(contradicts({ age: 40 * second })).toBe(false);
    expect(contradicts({ unit: false })).toBe(false);
    expect(contradicts({ evidence: { eligible: false } })).toBe(false);
    expect(contradicts({ mode: "replay" })).toBe(false);
    const simulated = { mode: "simulated", evidence: {} };
    expect(contradicts(simulated)).toBe(false);
    expect(contradicts(simulated, true)).toBe(true);
    expect(
      speedContradicts(
        item("asset:1", { temperature: 40 }),
        "running",
        answeredAt,
      ),
    ).toBe(false);
  });
});

describe("list of machines", () => {
  it("leaves out assets that are not in use and show nothing", () => {
    const answer = floor([
      item("asset:1", { rpm: 80 }, { lifecycle: "planned" }),
      item("asset:2", null, { lifecycle: "planned" }),
      item("asset:3", null, { lifecycle: "engineered" }),
      item("asset:4", { rpm: 80 }, { lifecycle: "decommissioned", age: 1e9 }),
      // It has sent speeds, so it is in use although nobody changed its stage.
      item("asset:5", { rpm: 80 }, { lifecycle: "planned", age: 1e9 }),
      item("asset:6", null),
      item("device:11", { rpm: 80 }),
    ]);
    expect(states(answer)).toEqual({
      "asset:1": "running",
      "asset:5": "unknown",
      "asset:6": "unknown",
    });
    // The same machines stay on the list when the answer is overdue.
    expect(Object.keys(states(answer, { holds: false })).sort()).toEqual([
      "asset:1",
      "asset:5",
      "asset:6",
    ]);
  });

  it("marks incidents by machine, and by device when that is all they name", () => {
    const answer = floor(
      [
        item("asset:1", { rpm: 80 }),
        item("asset:2", null),
        item("asset:3", null),
        item("asset:4", null, { lifecycle: "decommissioned" }),
        item("device:11", null),
      ],
      [reads("device:11", "asset:2")],
    );
    const incidents = [
      { id: 1, assetId: null, deviceId: 11, status: "active" },
      { id: 2, assetId: "id-asset:2", deviceId: 11, status: "active" },
      // Reviewed as resolved, but its source is still active: it is open.
      { id: 3, assetId: "id-asset:4", deviceId: 12, status: "resolved" },
      { id: 4, assetId: "id-asset:9", deviceId: 11, status: "active" },
    ];
    expect(
      machinesNow(answer, { incidents }).map(({ item, incident }) => [
        item.ref,
        incident?.id,
      ]),
    ).toEqual([
      ["asset:2", 1],
      ["asset:4", 3],
      ["asset:1", undefined],
      ["asset:3", undefined],
    ]);
  });
});
