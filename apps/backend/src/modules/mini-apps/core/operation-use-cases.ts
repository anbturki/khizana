import { ForbiddenError, NotFoundError, ProviderFailureError } from "@anbase/errors";
import type { Logger } from "@anbase/logger";
import { type OperationSpec, toCallable } from "@khizana/host-sdk";
import { ACCESS_MIN_ROLE, type ResourceRef, type WorkspaceRole } from "@khizana/shared/host";
import type { CallContext } from "../../shared/call-context";
import { toValidationIssues } from "../../shared/validation-issues";
import { meetsRole } from "../../workspaces/core/membership-port";
import type { CallerAppsReader } from "./caller-apps";
import { toMiniAppContext } from "./mini-app-context";
import type { HostPortBinder, HostPortBinding } from "./repositories";
import { type AppSurface, toAppSurface } from "./views";

export interface InvokeOperationInput {
  readonly app: string;
  readonly operationId: string;
  /** Already checked against the operation's input schema at the caller's edge (HTTP, MCP, Telegram). */
  readonly input: unknown;
}

export interface OperationResult {
  readonly output: unknown;
  /** Resources the output names, for surfaces that link them (MCP resource links). */
  readonly refs: readonly ResourceRef[];
}

export interface CallerSurfaces {
  readonly role: WorkspaceRole;
  readonly surfaces: readonly AppSurface[];
}

export interface OperationUseCaseDeps {
  readonly callerApps: CallerAppsReader;
  readonly binder: HostPortBinder;
  readonly logger: Logger;
}

const PROVIDER_FAILURE_MESSAGE = "The app answered in an unexpected shape.";

function allowedFor(role: WorkspaceRole) {
  return (spec: OperationSpec) => meetsRole(role, ACCESS_MIN_ROLE[spec.access]);
}

async function releasing<T>(binding: HostPortBinding, work: () => Promise<T>) {
  try {
    return await work();
  } finally {
    binding.release();
  }
}

/** One entry for every surface: HTTP, MCP and Telegram all run an operation through here. */
export function createOperationUseCases(deps: OperationUseCaseDeps) {
  const { callerApps, binder, logger } = deps;

  async function invokeOperation(
    ctx: CallContext,
    input: InvokeOperationInput,
  ): Promise<OperationResult> {
    const { membership, app: callerApp } = await callerApps.loadOne(ctx, input.app);
    if (callerApp === null || !callerApp.accessible) throw new NotFoundError();
    const { miniApp } = callerApp;
    const operation = miniApp.operations.find(
      (candidate) => candidate.spec.id === input.operationId,
    );
    if (operation === undefined) throw new NotFoundError();
    if (!allowedFor(membership.role)(operation.spec)) throw new ForbiddenError();

    const callable = toCallable(operation);
    const binding = binder.bind({
      granted: callerApp.installation.grantedPermissions,
      manifest: miniApp.manifest,
      ctx,
    });
    const context = toMiniAppContext(ctx, membership.role, callerApp, binding);
    const output = await releasing(binding, () => callable.handle(context, input.input));

    // App output is untrusted: a shape the app did not promise is its fault (502), not the caller's.
    const parsedOutput = operation.spec.output.safeParse(output);
    if (!parsedOutput.success) {
      logger.error(
        {
          requestId: ctx.requestId,
          app: input.app,
          operationId: input.operationId,
          issues: toValidationIssues(parsedOutput.error),
        },
        "operation output rejected",
      );
      throw new ProviderFailureError(PROVIDER_FAILURE_MESSAGE);
    }
    return { output: parsedOutput.data, refs: callable.refsOf?.(parsedOutput.data) ?? [] };
  }

  /** Shown apps only, and write operations only for editors and owners. Never an access check. */
  async function resolveCallerSurfaces(ctx: CallContext): Promise<CallerSurfaces> {
    const { membership, apps } = await callerApps.load(ctx);
    const allowed = allowedFor(membership.role);
    const surfaces = apps
      .filter((app) => app.shown)
      .map((app) =>
        toAppSurface(
          app.miniApp,
          app.miniApp.operations.map((operation) => operation.spec).filter(allowed),
        ),
      );
    return { role: membership.role, surfaces };
  }

  async function resolveSurfaces(ctx: CallContext): Promise<readonly AppSurface[]> {
    return (await resolveCallerSurfaces(ctx)).surfaces;
  }

  return { invokeOperation, resolveSurfaces, resolveCallerSurfaces };
}

export type OperationUseCases = ReturnType<typeof createOperationUseCases>;
