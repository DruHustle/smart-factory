import { TRPCClientError, type TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import type { AppRouter } from "../../../server/routers";
import { accountNeeded } from "@/lib/visitor-demo";
import type { createProcedures } from "./procedures";

type Handler = (input: unknown, now: number) => unknown;

/**
 * Takes the place of the network link. A request is answered by a function in
 * this bundle or not at all: the demo client is built without an address.
 */
export function demoLink({
  queries,
  mutations,
}: ReturnType<typeof createProcedures>): TRPCLink<AppRouter> {
  return () =>
    ({ op }) =>
      observable((observer) => {
        const handlers = op.type === "mutation" ? mutations : queries;
        const handler = Object.prototype.hasOwnProperty.call(handlers, op.path)
          ? (handlers[op.path as keyof typeof handlers] as unknown as Handler)
          : undefined;
        let open = true;
        queueMicrotask(() => {
          if (!open) return;
          try {
            if (!handler) {
              if (op.type === "mutation") accountNeeded("This step");
              throw new Error("This part of Onesa Factory needs an account.");
            }
            observer.next({
              result: { type: "data", data: handler(op.input, Date.now()) },
            });
            observer.complete();
          } catch (error) {
            observer.error(TRPCClientError.from(error as Error));
          }
        });
        return () => {
          open = false;
        };
      });
}
