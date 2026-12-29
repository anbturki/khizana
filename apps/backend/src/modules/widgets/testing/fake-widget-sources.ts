import { NotFoundError } from "@anbase/errors";
import { MINI_APP_SCOPE_ALL } from "../../shared/call-context";
import type {
  NamedSource,
  OperationCall,
  ReachableApp,
  WidgetSources,
} from "../application/widget-sources";

export interface FakeWidgetSources extends WidgetSources {
  readonly apps: Map<string, ReachableApp>;
  readonly pages: Map<string, string>;
  /** Opening text by page id, for pages also in `pages`. */
  readonly excerpts: Map<string, string>;
  readonly spaces: Map<string, string>;
  /** Outputs by `app/operation`; a missing entry answers NotFound, as a lost app does. */
  readonly outputs: Map<string, unknown>;
  readonly calls: OperationCall[];
  /** Makes the next operation call throw what this returns. */
  failNext: (() => Error) | null;
  /** The most operation calls that were running at once. */
  readonly peakConcurrency: number;
}

const CALL_DELAY_MS = 2;

function named(entries: Map<string, string>, ids?: readonly string[]): NamedSource[] {
  const wanted = ids ?? [...entries.keys()];
  return wanted.flatMap((id) => {
    const name = entries.get(id);
    return name === undefined ? [] : [{ id, name }];
  });
}

/** The caller's apps, narrowed to the call's app scope as the registry narrows them. */
export function createFakeWidgetSources(): FakeWidgetSources {
  const apps = new Map<string, ReachableApp>();
  const pages = new Map<string, string>();
  const excerpts = new Map<string, string>();
  const spaces = new Map<string, string>();
  const outputs = new Map<string, unknown>();
  const calls: OperationCall[] = [];
  let running = 0;
  let peak = 0;

  const fake: FakeWidgetSources = {
    apps,
    pages,
    excerpts,
    spaces,
    outputs,
    calls,
    failNext: null,
    get peakConcurrency() {
      return peak;
    },
    async reach(ctx) {
      const scope = ctx.miniAppScope;
      const inScope = [...apps.values()].filter(
        (app) => scope === MINI_APP_SCOPE_ALL || scope.includes(app.app),
      );
      return { apps: new Map(inScope.map((app) => [app.app, app])) };
    },
    async livePages(_workspaceId, ids) {
      return named(pages, ids);
    },
    async pageExcerpts(_workspaceId, ids) {
      return new Map(named(pages, ids).map(({ id }) => [id, excerpts.get(id) ?? ""]));
    },
    async liveSpaces() {
      return named(spaces);
    },
    async readOperation(_ctx, call) {
      calls.push(call);
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, CALL_DELAY_MS));
      running -= 1;
      const failure = fake.failNext;
      if (failure !== null) {
        fake.failNext = null;
        throw failure();
      }
      const key = `${call.app}/${call.operation}`;
      if (!outputs.has(key)) throw new NotFoundError();
      return outputs.get(key);
    },
  };
  return fake;
}
