import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  floorAnswerHolds,
  floorReloadMs,
  floorStaleMs,
} from "../shared/machine-state";

// The query library reloads by timer only where it finds a browser window.
vi.hoisted(() => {
  Object.assign(globalThis, { window: new EventTarget() });
});

const second = 1000;

beforeEach(() => void vi.useFakeTimers({ now: Date.UTC(2026, 5, 10, 9, 30) }));
afterEach(() => vi.useRealTimers());

// The reload timer of a page starts when it opens or its tab returns, not when
// the last answer came.
it.each([5, 9, 11, 16, 28, 59])(
  "a floor answer holds on a page opened %i s after it",
  async (seconds) => {
    const queryClient = new QueryClient(),
      queryKey = ["floor"],
      load = vi.fn(
        () =>
          new Promise<string>((done) => setTimeout(done, 3 * second, "answer")),
      );
    queryClient.setQueryData(queryKey, "answer");
    await vi.advanceTimersByTimeAsync(seconds * second);
    const page = new QueryObserver(queryClient, {
        queryKey,
        queryFn: load,
        staleTime: floorStaleMs,
        refetchInterval: floorReloadMs,
      }),
      close = page.subscribe(() => {});
    const overdue: number[] = [];
    for (let waited = 0; waited < 300; waited++) {
      if (!floorAnswerHolds(page.getCurrentResult().dataUpdatedAt))
        overdue.push(waited);
      await vi.advanceTimersByTimeAsync(second);
    }
    expect(overdue).toEqual([]);
    expect(load.mock.calls.length).toBeLessThanOrEqual(6);
    close();
    queryClient.clear();
  },
);
