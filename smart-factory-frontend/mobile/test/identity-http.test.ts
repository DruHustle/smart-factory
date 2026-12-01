import { test } from "node:test";
import assert from "node:assert/strict";
import { identityRequest } from "../src/identity-http";

test("a stalled network or response body releases the sign-in screen for retry", async (t) => {
  const pending = new Promise<never>(() => {});
  const signals: AbortSignal[] = [];
  const transport = t.mock.method(globalThis, "fetch", async (_url: unknown, init?: RequestInit): Promise<Response> => {
    assert.ok(init?.signal);
    signals.push(init.signal);
    return pending;
  });
  await assert.rejects(identityRequest("https://factory.example/config", {}, 20), /sign-in timed out/);
  transport.mock.mockImplementation(async (_url: unknown, init?: RequestInit) => {
    assert.ok(init?.signal);
    signals.push(init.signal);
    const response = new Response();
    response.json = () => pending;
    return response;
  });
  await assert.rejects(identityRequest("https://factory.example/exchange", { method: "POST" }, 20), /sign-in timed out/);
  assert.equal(signals.length, 2);
  assert.ok(signals.every(signal => signal.aborted));
  transport.mock.mockImplementation(async () => Response.json({ session: "test-session" }));
  assert.deepEqual(await identityRequest("https://factory.example/exchange"), {
    ok: true, payload: { session: "test-session" },
  });
  transport.mock.mockImplementation(async () => new Response(null, { status: 403 }));
  assert.deepEqual(await identityRequest("https://factory.example/exchange"), { ok: false, status: 403 });
});
