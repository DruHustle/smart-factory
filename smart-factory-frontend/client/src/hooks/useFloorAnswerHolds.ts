import { useEffect, useReducer } from "react";
import { floorAnswerHolds, floorAnswerHoldsMs } from "@shared/machine-state";

/**
 * True while the floor answer received at this time still describes "now". One
 * timer ends it, so the page needs neither the network nor a reload to notice.
 */
export function useFloorAnswerHolds(receivedAt: number) {
  const [checked, check] = useReducer((count: number) => count + 1, 0);
  const holds = floorAnswerHolds(receivedAt);
  useEffect(() => {
    if (!holds) return;
    const timer = setTimeout(
      check,
      Math.max(0, receivedAt + floorAnswerHoldsMs - Date.now()) + 50,
    );
    return () => clearTimeout(timer);
  }, [receivedAt, holds, checked]);
  return holds;
}
