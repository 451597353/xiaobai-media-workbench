// Typed RPC client for the space's server actions.
//
// Inside a Muse Space, actions are served at `./actions` relative to the
// space page: POST { action, args } and read the JSON response. Types
// come straight from server/src/actions.ts (type-only import, so no
// server runtime is bundled into the client).
import type { Actions } from "../../server/src/actions";

type ActionName = keyof Actions;
type RequestOf<K extends ActionName> = Actions[K]["request"] extends {
  _output: infer T;
}
  ? T
  : never;
type ResponseOf<K extends ActionName> = Actions[K]["response"] extends {
  _output: infer T;
}
  ? T
  : never;

async function call<K extends ActionName>(
  action: K,
  args: RequestOf<K>,
): Promise<ResponseOf<K>> {
  const res = await fetch("./actions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args }),
  });
  if (!res.ok) {
    throw new Error(`请求失败（${res.status}），请稍后再试。`);
  }
  const body = (await res.json()) as
    | { result: ResponseOf<K> }
    | { error: string }
    | ResponseOf<K>;
  if (body && typeof body === "object" && "error" in body) {
    throw new Error(String((body as { error: string }).error));
  }
  if (body && typeof body === "object" && "result" in body) {
    return (body as { result: ResponseOf<K> }).result;
  }
  return body as ResponseOf<K>;
}

export const api = new Proxy(
  {},
  {
    get: (_target, prop: string) => (args: unknown) =>
      call(prop as ActionName, args as never),
  },
) as { [K in ActionName]: (args: RequestOf<K>) => Promise<ResponseOf<K>> };
