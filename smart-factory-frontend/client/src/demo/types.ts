import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";

type In = inferRouterInputs<AppRouter>;
type Out = inferRouterOutputs<AppRouter>;
type At<T, Name extends string> = Name extends `${infer Group}.${infer Key}`
  ? Group extends keyof T
    ? Key extends keyof T[Group]
      ? T[Group][Key]
      : never
    : never
  : never;

export type ProcedureName = {
  [Group in keyof Out & string]: `${Group}.${keyof Out[Group] & string}`;
}[keyof Out & string];
export type InputOf<Name extends ProcedureName> = At<In, Name>;
export type OutputOf<Name extends ProcedureName> = At<Out, Name>;

/** Every answer has exactly the shape the real service returns. */
export type Handlers = {
  [Name in ProcedureName]?: (
    input: InputOf<Name>,
    now: number,
  ) => OutputOf<Name>;
};
