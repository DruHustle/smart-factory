import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";
import { ThemeProvider } from "@/contexts/ThemeContext";
import DemoApp from "./DemoApp";
import { demoModelFiles } from "./files";
import { isolateDemo } from "./isolation";
import { demoLink } from "./link";
import { startLiveValues } from "./live";
import { createProcedures } from "./procedures";
import { HallState } from "./state";

/** Starts the open demo. The real sign-in, API client and data never load here. */
export function startDemo(root: HTMLElement) {
  isolateDemo(demoModelFiles);
  document.title = "Demo | Onesa Factory";
  const procedures = createProcedures(new HallState());
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
  const client = trpc.createClient({ links: [demoLink(procedures)] });
  startLiveValues(queryClient, procedures);
  createRoot(root).render(
    <trpc.Provider client={client} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider switchable>
          <DemoApp />
        </ThemeProvider>
      </QueryClientProvider>
    </trpc.Provider>,
  );
}
