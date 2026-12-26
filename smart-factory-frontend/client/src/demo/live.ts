import type { QueryClient } from "@tanstack/react-query";
import { sampleEveryMs } from "./hall";
import { liveProcedures, type createProcedures } from "./procedures";

/** Moves the values on screen to the next sample. Nothing is loaded for it. */
export function refreshLiveValues(
  queryClient: QueryClient,
  { queries }: ReturnType<typeof createProcedures>,
  now = Date.now(),
) {
  for (const query of queryClient.getQueryCache().getAll()) {
    const [path, options] = query.queryKey as [
      string[]?,
      { input?: unknown; type?: string }?,
    ];
    const name = Array.isArray(path) ? path.join(".") : "";
    if (
      !liveProcedures.has(name) ||
      options?.type === "infinite" ||
      !query.isActive() ||
      query.state.data === undefined
    )
      continue;
    const handler = queries[name as keyof typeof queries] as unknown as (
      input: unknown,
      now: number,
    ) => unknown;
    queryClient.setQueryData(query.queryKey, handler(options?.input, now));
  }
}

export function startLiveValues(
  queryClient: QueryClient,
  procedures: ReturnType<typeof createProcedures>,
) {
  let timer: ReturnType<typeof setTimeout>;
  const next = () => {
    timer = setTimeout(
      () => {
        if (!document.hidden) refreshLiveValues(queryClient, procedures);
        next();
      },
      sampleEveryMs - (Date.now() % sampleEveryMs) + 40,
    );
  };
  next();
  return () => clearTimeout(timer);
}
