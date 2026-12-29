import { ApiError } from "@anbase/query";
import type { HttpMethod } from "@khizana/shared/host";
import type { z } from "zod";

/** Eden Treaty's response shape, so one unwrap port serves typed and contract calls alike. */
export interface ContractResponse<T> {
  readonly data: T | null;
  readonly error: { readonly status: number; readonly value: unknown } | null;
}

/** The success payload of an Eden-shaped call, e.g. `DataOf<typeof api.list>`. */
export type DataOf<F extends (...args: never[]) => Promise<{ data: unknown }>> = NonNullable<
  Awaited<ReturnType<F>>["data"]
>;

export interface ContractRequestInit {
  readonly method?: HttpMethod;
  readonly body?: unknown;
  readonly query?: Readonly<Record<string, string | number | undefined>>;
}

const JSON_HEADERS = { "content-type": "application/json" } as const;
const UNEXPECTED_RESPONSE = "The server sent a response this page cannot read.";

function withQuery(path: string, query: ContractRequestInit["query"]): string {
  if (query === undefined) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const search = params.toString();
  if (search === "") return path;
  return `${path}?${search}`;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === "") return null;
  return JSON.parse(text);
}

/**
 * A same-origin call to a host route that is not in the api's exported type
 * yet, validated against its agreed contract. Swap for `hostApi` once it is.
 */
export async function contractRequest<S extends z.ZodType>(
  schema: S,
  path: string,
  init: ContractRequestInit = {},
): Promise<ContractResponse<z.output<S>>> {
  const hasBody = init.body !== undefined;
  const response = await fetch(withQuery(path, init.query), {
    method: init.method ?? "GET",
    headers: hasBody ? JSON_HEADERS : undefined,
    body: hasBody ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
  });
  const payload = await readJson(response);
  if (!response.ok) return { data: null, error: { status: response.status, value: payload } };
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw new ApiError(UNEXPECTED_RESPONSE, { status: response.status });
  return { data: parsed.data, error: null };
}
