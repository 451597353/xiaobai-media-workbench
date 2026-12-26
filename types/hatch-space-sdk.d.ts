// Type-only fallback for the Muse platform package `@hatch/space-sdk`.
//
// Inside a Muse Space the real package is injected by the space builder;
// in a standalone checkout it is absent. This ambient declaration only
// provides the small surface this app uses (defineAction + ctx.db +
// ctx.inference) so `bun run typecheck` works outside Muse. It contains
// no runtime code.
declare module "@hatch/space-sdk" {
  import { z } from "zod";
  export { z };

  export interface DbQuery<T = any> extends PromiseLike<T[]> {
    where(...args: unknown[]): DbQuery<T>;
    orderBy(...args: unknown[]): DbQuery<T>;
    limit(...args: unknown[]): DbQuery<T>;
    returning(...args: unknown[]): Promise<T[]>;
  }
  export interface DbSelectQuery {
    from(table: unknown): DbQuery<any>;
  }
  export interface DbUpdateQuery extends PromiseLike<any> {
    where(...args: unknown[]): DbQuery<any>;
    returning?(...args: unknown[]): Promise<any[]>;
  }
  export interface DbMutationQuery {
    values(...args: unknown[]): DbQuery<any>;
    set(...args: unknown[]): DbUpdateQuery;
    where(...args: unknown[]): DbQuery<any>;
  }
  export interface DbLike {
    select(fields?: unknown): DbSelectQuery;
    insert(table: unknown): DbMutationQuery;
    update(table: unknown): DbMutationQuery;
    delete(table: unknown): DbMutationQuery;
  }

  export interface Ctx {
    db<T = unknown>(): DbLike;
    agent: {
      spawnTask(message: string, options?: Record<string, unknown>): Promise<any>;
    };
    inference: {
      complete<S extends z.ZodTypeAny = z.ZodTypeAny>(
        prompt: string,
        options?: { schema?: S; images?: unknown[]; timeout_secs?: number },
      ): Promise<z.infer<S>>;
    };
  }

  export type ActionDefinition<
    Req extends z.ZodTypeAny = z.ZodTypeAny,
    Res extends z.ZodTypeAny = z.ZodTypeAny,
  > = {
    description: string;
    request: Req;
    response: Res;
    handler: (ctx: Ctx, args: z.infer<Req>) => unknown;
  };

  export function defineAction<Req extends z.ZodTypeAny, Res extends z.ZodTypeAny>(
    definition: ActionDefinition<Req, Res>,
  ): ActionDefinition<Req, Res>;

  export type ActionsModule = Record<string, ActionDefinition<any, any>>;
}
